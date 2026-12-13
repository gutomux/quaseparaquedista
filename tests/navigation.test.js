import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  patternPoints, planOptions, newRun, PLAN_STEPS, PATTERN, START, HOLDING_WOBBLE, holdingShape, unit, distance, headingTo, outsideLanding, HOLDING_OPTION_ANGLES,
  METHODS, methodFor, reachM, inUnit, FT, OPTION_GAP_M,
} from '../js/navigation/pattern.js';
import { createFlight, step, setTurn, setFlare, setFast, inPattern, timeScale, calloutFor } from '../js/navigation/flight.js';
import { buildReport, landingGrade, flareGrade, patternRightTurns, lowTurns } from '../js/navigation/report.js';
import { buildDropzone } from '../js/navigation/dropzone.js';

const dot = (a, b) => a.x * b.x + a.y * b.y;
/** A seeded random source, so runs are repeatable. */
function seeded(seed = 1) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/**
 * Fly the pattern like a perfect student: start over A at its altitude (1000 ft for the CBPq,
 * 900 ft for the USPA) heading downwind, hold a left turn for 90° when reaching 600 ft (B) and
 * 300 ft (C), flare in the middle of the method's window (6.5 ft for the CBPq, 11 ft for the USPA).
 */
function flyPerfectPattern(setaHeading, leadFt = 0, method = METHODS.cbpq) {
  const points = patternPoints(setaHeading, { method });
  const run = { setaHeading, method, start: { ...points.A, altFt: method.altitudesFt.A, heading: (setaHeading + 180) % 360 } };
  const flight = createFlight(run, points);
  const flareFt = (method.flare.lowFt + method.flare.highFt) / 2;
  const turnsAt = [600 + leadFt, 300 + leadFt];
  let turned = 0; // degrees turned in the current held turn
  while (!flight.landed) {
    const before = flight.heading;
    step(flight, 0.02);
    if (flight.turning) {
      turned += Math.abs(((flight.heading - before + 540) % 360) - 180);
      if (turned >= 90) setTurn(flight, 0);
    } else if (turnsAt.length && flight.altFt <= turnsAt[0]) {
      turnsAt.shift();
      turned = 0;
      setTurn(flight, -1);
    }
    if (flight.altFt <= flareFt) setFlare(flight, true);
  }
  return { flight, points };
}

test('pattern: with the seta pointing east, it is the shape CBPq teaches', () => {
  const p = patternPoints(90);
  // X at the target; C west of it (final flown east, into the wind); B north of C; A east of B.
  assert.ok(p.C.x < -100 && Math.abs(p.C.y) < 1, 'C is downwind of the target, on the landing line');
  assert.ok(p.B.y > 200, 'B is on the left of the landing line (north, for a lander heading east)');
  assert.ok(p.A.x > p.B.x + 300 && Math.abs(p.A.y - p.B.y) < 1, 'A is upwind of B, on the same side');
  assert.ok(p.H.x > p.A.x, 'the holding area is further upwind, where the seta points');
});

test('pattern: the legs run downwind, across, then into the wind, with left turns', () => {
  const seta = 37; // any direction
  const p = patternPoints(seta);
  const s = unit(seta);
  const downwind = headingTo(p.A, p.B);
  const final = headingTo(p.C, p.X);
  assert.ok(Math.abs(((downwind - (seta + 180)) % 360 + 360) % 360) < 1, 'A to B flies with the wind');
  assert.ok(Math.abs(((final - seta) % 360 + 360) % 360) < 1, 'C to X flies into the wind');
  assert.ok(dot(p.H, s) > dot(p.A, s), 'holding area upwind of A');
});

test('pattern: A, B, C and X always meet at 90°', () => {
  for (const seta of [0, 37, 90, 213, 301]) {
    const p = patternPoints(seta);
    const s = unit(seta);
    const dir = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y); return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };
    const ab = dir(p.A, p.B);
    const bc = dir(p.B, p.C);
    const cx = dir(p.C, p.X);
    assert.ok(Math.abs(Math.abs(dot(ab, s)) - 1) < 1e-9, `seta ${seta}: A–B along the landing line`);
    assert.ok(Math.abs(dot(ab, bc)) < 1e-9, `seta ${seta}: 90° at B`);
    assert.ok(Math.abs(dot(bc, cx)) < 1e-9, `seta ${seta}: 90° at C`);
  }
});

test('flare: it only works while held, and the one held at touchdown counts', () => {
  const points = patternPoints(0);
  const fly = (actions) => {
    const flight = createFlight({ setaHeading: 0, start: { x: 0, y: -100, altFt: 30, heading: 0 } }, points);
    while (!flight.landed) { step(flight, 0.02); actions(flight); }
    return buildReport(flight);
  };
  assert.equal(fly((f) => { if (f.altFt <= 7) setFlare(f, true); }).flare, 'good', 'pressed at 7 ft and held');
  assert.equal(fly((f) => { if (f.altFt <= 7) setFlare(f, true); if (f.altFt <= 3) setFlare(f, false); }).flare, 'released', 'let go before touchdown');
  assert.equal(fly((f) => { if (f.altFt <= 20) setFlare(f, true); }).flare, 'high', 'held from 20 ft');
  assert.equal(fly(() => {}).flare, 'none');
  // Letting go restores the normal sink rate.
  const flight = createFlight({ setaHeading: 0, start: { x: 0, y: 0, altFt: 50, heading: 0 } }, points);
  setFlare(flight, true); step(flight, 1); const held = 50 - flight.altFt;
  setFlare(flight, false); const before = flight.altFt; step(flight, 1);
  assert.ok(before - flight.altFt > held * 2, 'without the flare the canopy sinks faster again');
});

test('flight: at the faster speed the clock runs faster but turns feel the same on screen', () => {
  const flight = setFast(createFlight({ setaHeading: 0, start: { x: 0, y: 0, altFt: 2500, heading: 0 } }, patternPoints(0)), true);
  setTurn(flight, 1);
  step(flight, 1 * timeScale(flight)); // one real second, at 4× clock
  assert.equal(Math.round(flight.heading), 60);
});

test('flight: across the wind the canopy holds its track (drift corrected)', () => {
  const points = patternPoints(0); // seta north: wind blows south
  const flight = createFlight({ setaHeading: 0, start: { x: 0, y: 0, altFt: 2000, heading: 90 } }, points);
  for (let i = 0; i < 100; i += 1) step(flight, 0.05);
  assert.ok(Math.abs(flight.y) < 1e-6, 'flying east across a north–south wind stays on its line');
  assert.ok(flight.x > 0);
});

test('flight: a perfectly flown pattern reaches every point and lands on target', () => {
  for (const seta of [0, 90, 213]) {
    const { flight } = flyPerfectPattern(seta);
    const report = buildReport(flight);
    for (const p of report.points) assert.ok(p.reached, `seta ${seta}: point ${p.name} reached (${p.distM} m at ${p.altFt} ft)`);
    assert.equal(report.rightTurns, 0);
    assert.equal(report.flare, 'good');
    assert.ok(report.landing.distM <= 20, `seta ${seta}: landed ${report.landing.distM} m from X`);
  }
});

test('flight: a right turn after point A is counted, one in the holding area is not', () => {
  const points = patternPoints(0);
  const flight = createFlight({ setaHeading: 0, start: { x: 0, y: 900, altFt: 1300, heading: 0 } }, points);
  setTurn(flight, 1); // holding area: fine
  step(flight, 0.5);
  setTurn(flight, 0);
  while (!inPattern(flight)) step(flight, 0.05);
  setTurn(flight, 1); // in the pattern, a full 90°: a mistake
  for (let i = 0; i < 30; i += 1) step(flight, 0.05);
  setTurn(flight, -1);
  step(flight, 0.5);
  setTurn(flight, 0);
  while (!flight.landed) step(flight, 0.05);
  assert.equal(buildReport(flight).rightTurns, 1);
});

test('flight: a right turn held from the holding area into the pattern counts', () => {
  const flight = createFlight({ setaHeading: 0, start: { x: 0, y: 900, altFt: 1005, heading: 0 } }, patternPoints(0));
  setTurn(flight, 1);
  while (flight.altFt > 960) step(flight, 0.05);
  setTurn(flight, 0);
  while (!flight.landed) step(flight, 0.05);
  assert.equal(buildReport(flight).rightTurns, 1);
});

test('flight: small right corrections in the pattern are not mistakes, a 90° turn in taps is', () => {
  const run = { setaHeading: 0, start: { x: 0, y: 900, altFt: 900, heading: 0 } };
  const tap = (flight, seconds) => {
    setTurn(flight, 1);
    for (let i = 0; i < Math.round(seconds / 0.05); i += 1) step(flight, 0.05);
    setTurn(flight, 0);
  };
  const straight = (flight, seconds) => { for (let i = 0; i < Math.round(seconds / 0.05); i += 1) step(flight, 0.05); };
  // Three 15° corrections, well apart.
  const fine = createFlight(run, patternPoints(0));
  for (let i = 0; i < 3; i += 1) { tap(fine, 0.25); straight(fine, 4); }
  assert.deepEqual(patternRightTurns(fine.turns), []);
  // Three 30° taps in a row: a 90° turn to the right.
  const turn = createFlight(run, patternPoints(0));
  for (let i = 0; i < 3; i += 1) { tap(turn, 0.5); straight(turn, 0.5); }
  const found = patternRightTurns(turn.turns);
  assert.equal(found.length, 1);
  assert.ok(Math.abs(found[0].deg - 90) < 4);
});

test('flight: holding a turn turns at 60° per second, letting go flies straight; the flare slows it', () => {
  const points = patternPoints(0); // seta north: wind blows south
  const flight = createFlight({ setaHeading: 0, start: { x: 0, y: 0, altFt: 1000, heading: 90 } }, points);
  setTurn(flight, -1);
  for (let i = 0; i < 30; i += 1) step(flight, 0.05); // 1.5 s held
  setTurn(flight, 0);
  for (let i = 0; i < 70; i += 1) step(flight, 0.05);
  assert.equal(Math.round(flight.heading), 0, 'a 1.5 s left hold from east is north, and it stays there');
  const before = { ...flight };
  for (let i = 0; i < 20; i += 1) step(flight, 0.05);
  const climb = flight.y - before.y;
  const sinkNormal = before.altFt - flight.altFt;
  setFlare(flight, true);
  const afterFlare = { ...flight };
  for (let i = 0; i < 20; i += 1) step(flight, 0.05);
  assert.ok(climb > 0 && climb < 1 * 8.9, 'flying north into a south-blowing wind: slower over the ground');
  assert.ok(afterFlare.altFt - flight.altFt < sinkNormal / 2, 'the flare cuts the sink rate');
});

test('flight: real time unless the student picks the faster speed, at any altitude', () => {
  const flight = createFlight({ setaHeading: 0, start: { x: 0, y: 0, altFt: 3000, heading: 0 } }, patternPoints(0));
  assert.equal(timeScale(flight), 1, 'regular speed by default, even high up');
  setFast(flight, true);
  assert.equal(timeScale(flight), 4);
  flight.altFt = 300;
  assert.equal(timeScale(flight), 4, 'still faster near the ground, until switched back');
  setFast(flight, false);
  assert.equal(timeScale(flight), 1);
});

test('report: landing and flare grades follow the agreed scale', () => {
  assert.equal(landingGrade(4), 'legendary');
  assert.equal(landingGrade(9), 'great');
  assert.equal(landingGrade(18), 'goal');
  assert.equal(landingGrade(40), 'missed');
  assert.equal(flareGrade(null), 'none');
  assert.equal(flareGrade(12), 'high');
  assert.equal(flareGrade(6.5), 'good');
  assert.equal(flareGrade(2), 'low');
  assert.equal(flareGrade(null, true), 'released');
});

test('planning: one right option per step among 3-4, each wrong one naming its mistake', () => {
  const random = seeded(7);
  for (let i = 0; i < 40; i += 1) {
    const method = i % 2 ? METHODS.uspa : METHODS.cbpq;
    const run = newRun(random, method);
    const points = patternPoints(run.setaHeading, { method });
    for (const stepName of PLAN_STEPS) {
      const options = planOptions(points, stepName, run.setaHeading, random);
      assert.ok(options.length >= 3 && options.length <= 4);
      assert.equal(options.filter((o) => o.correct).length, 1);
      assert.ok(options.filter((o) => !o.correct).every((o) => o.mistake));
      const minGap = Math.min(...options.flatMap((a, ai) => options.slice(ai + 1).map((b) => distance(a.pos, b.pos))));
      assert.ok(minGap > 60, `${stepName}: options are clearly apart (${Math.round(minGap)} m)`);
      if (stepName === 'H') assert.ok(minGap > PATTERN.holdingSize.across * (1 + HOLDING_WOBBLE) + 20, `holding area options don't overlap (${Math.round(minGap)} m apart)`);
    }
  }
});

test('holding areas: wide, rounded and each a little different', () => {
  const a = holdingShape({ x: 0, y: 600 }, 0);
  const b = holdingShape({ x: 600, y: 0 }, 90);
  const radii = (shape, c) => shape.map((p) => Math.hypot(p.x - c.x, p.y - c.y));
  const ra = radii(a, { x: 0, y: 600 });
  assert.ok(a.length >= 24, 'a smooth, rounded outline');
  assert.ok(Math.max(...ra) <= (PATTERN.holdingSize.across / 2) * (1 + HOLDING_WOBBLE), 'stays within its size');
  assert.ok(Math.min(...ra) >= (PATTERN.holdingSize.along / 2) * (1 - HOLDING_WOBBLE), 'no deep dents');
  const shapeOf = (r) => r.map((v) => Math.round(v));
  assert.notDeepEqual(shapeOf(ra), shapeOf(radii(b, { x: 600, y: 0 })), 'two areas have different outlines');
  assert.deepEqual(holdingShape({ x: 0, y: 600 }, 0), a, 'the same area keeps its shape');
});

test('runs: open close to the holding area, with it ahead or to a side, never behind', () => {
  const random = seeded(3);
  const runs = Array.from({ length: 30 }, () => newRun(random));
  const setas = new Set(runs.map((r) => r.setaHeading));
  assert.ok([...setas].every((h) => h % 45 === 0 && h >= 0 && h < 360), 'the seta points N, NE, E, SE, S, SW, W or NW');
  assert.ok(setas.size >= 6, `the seta points different ways (${[...setas].sort((a, b) => a - b).join(', ')})`);
  const sides = new Set();
  for (const run of runs) {
    const { H } = patternPoints(run.setaHeading);
    const away = distance(run.start, H);
    assert.equal(run.start.altFt, 3000);
    assert.ok(away >= START.minM - 1e-6 && away <= START.maxM + 1e-6, `${Math.round(away)} m from the holding area`);
    const relative = ((headingTo(run.start, H) - run.start.heading + 540) % 360) - 180;
    assert.ok(Math.abs(relative) <= 90 + 1e-6, `holding area at ${Math.round(relative)}° from the nose`);
    sides.add(Math.round(relative));
    assert.equal(((run.start.heading - run.setaHeading) % 90 + 90) % 90, 0, 'taps of 90° can line up with every leg');
  }
  assert.ok(sides.size >= 4, 'the holding area shows up in different places: ahead, to the sides');
});

test('pattern: the holding area is on the seta\'s line, beyond the target where the seta points', () => {
  for (const seta of [0, 90, 213, 301]) {
    const { H } = patternPoints(seta);
    const s = unit(seta);
    const along = dot(H, s);
    assert.ok(along > 550, `seta ${seta}: well upwind of the target (${Math.round(along)} m)`);
    assert.ok(Math.abs(H.x * s.y - H.y * s.x) < 1e-6, `seta ${seta}: on the seta's line`);
  }
});

test('planning: the four holding areas are ahead of the seta, to its right, to its left and behind it', () => {
  const run = { setaHeading: 270 }; // seta pointing west
  const points = patternPoints(run.setaHeading);
  const options = planOptions(points, 'H', run.setaHeading, seeded(5));
  const where = Object.fromEntries(options.map((o) => [o.correct ? 'right' : o.mistake + Math.sign(o.pos.y), o.pos]));
  assert.ok(where.right.x < -300 && Math.abs(where.right.y) < 1e-6, 'the right answer is straight west, on the seta');
  assert.ok(options.some((o) => !o.correct && o.pos.y > 300), 'one to the north (the seta\'s right)');
  assert.ok(options.some((o) => !o.correct && o.pos.y < -300), 'one to the south (its left)');
  assert.ok(options.some((o) => o.mistake === 'downwind' && o.pos.x > 300), 'one behind it, to the east');
});

test('planning: only one holding area option lies in the direction the seta points', () => {
  const random = seeded(11);
  for (let i = 0; i < 40; i += 1) {
    const run = newRun(random);
    const points = patternPoints(run.setaHeading);
    const s = unit(run.setaHeading);
    const options = planOptions(points, 'H', run.setaHeading, random);
    // "In the seta's direction": within 45° of the seta, seen from the target.
    const upwind = options.filter((o) => dot(o.pos, s) / Math.hypot(o.pos.x, o.pos.y) > Math.cos(Math.PI / 4));
    assert.equal(upwind.length, 1, `seta ${run.setaHeading}: one upwind option`);
    assert.ok(upwind[0].correct);
    // Every wrong area is at least 60° away from the seta's direction, so none looks upwind.
    for (const o of options.filter((x) => !x.correct)) {
      assert.ok(dot(o.pos, s) / Math.hypot(o.pos.x, o.pos.y) < Math.cos(Math.PI / 3) + 1e-9, 'wrong area clearly off the seta');
    }
  }
});

test('every navigation text exists in every locale', () => {
  for (const locale of ['en_US', 'pt_BR']) {
    const { navigation } = JSON.parse(readFileSync(new URL(`../i18n/${locale}.json`, import.meta.url), 'utf8'));
    for (const stepName of PLAN_STEPS) assert.ok(navigation.plan.ask[stepName], `${locale}: plan.ask.${stepName}`);
    for (const m of ['downwind', 'rightSide', 'both', 'pastTarget', 'cRight', 'holdingSide']) assert.ok(navigation.plan.hints[m], `${locale}: plan.hints.${m}`);
    for (const g of ['legendary', 'great', 'goal', 'missed']) assert.ok(navigation.report.landing[g], `${locale}: report.landing.${g}`);
    for (const f of ['good', 'high', 'low', 'none', 'released']) assert.ok(navigation.report.flare[f], `${locale}: report.flare.${f}`);
  }
});

test('drop zone: points A, B and C (and X) lie over the landing area for every seta, in both methods', () => {
  const { landing } = buildDropzone();
  for (const method of Object.values(METHODS)) {
    const margin = reachM(method); // even a point missed by the full reach stays inside
    for (let seta = 0; seta < 360; seta += 45) {
      const p = patternPoints(seta, { method });
      for (const name of ['X', 'A', 'B', 'C']) {
        const q = p[name];
        assert.ok(q.x > landing.x0 + margin && q.x < landing.x1 - margin && q.y > landing.y0 + margin && q.y < landing.y1 - margin,
          `${method.id}, seta ${seta}°: ${name} (${Math.round(q.x)}, ${Math.round(q.y)}) is outside the landing area`);
      }
    }
  }
});

test('planning: no holding area offered covers the landing area (or the seta in it), for every seta', () => {
  for (const method of Object.values(METHODS)) for (let seta = 0; seta < 360; seta += 45) {
    const p = patternPoints(seta, { method });
    const radius = Math.hypot(p.H.x, p.H.y);
    for (const deg of HOLDING_OPTION_ANGLES) {
      const d = unit(seta + deg);
      const shape = holdingShape({ x: d.x * radius, y: d.y * radius }, seta + deg);
      const closest = Math.min(...shape.map(outsideLanding));
      assert.ok(closest >= PATTERN.holdingClearanceM, `seta ${seta}°, option at ${deg}°: only ${Math.round(closest)} m from the landing area`);
    }
    // And never needlessly far: at most about 300 m more than the usual offset beyond the CBPq's
    // A. The USPA's A (900 ft) is closer in, but its holding area needs the same room, so it sits
    // in the same place.
    const cbpqA = patternPoints(seta, { method: METHODS.cbpq }).A;
    const usual = cbpqA.x * unit(seta).x + cbpqA.y * unit(seta).y + PATTERN.holdingOffsetM;
    assert.ok(radius - usual <= 320, `${method.id}, seta ${seta}°: holding area ${Math.round(radius - usual)} m further than usual`);
  }
});

test('report: a sharp turn started below 300 ft is a serious mistake, small corrections there are not', () => {
  const run = { setaHeading: 0, start: { x: 0, y: -400, altFt: 280, heading: 0 } };
  const hold = (flight, dir, seconds) => {
    setTurn(flight, dir);
    for (let i = 0; i < Math.round(seconds / 0.05); i += 1) step(flight, 0.05);
    setTurn(flight, 0);
  };
  const straight = (flight, seconds) => { for (let i = 0; i < Math.round(seconds / 0.05); i += 1) step(flight, 0.05); };
  const land = (flight) => { while (!flight.landed) step(flight, 0.05); return buildReport(flight); };

  // A 90° left turn at 280 ft: even to the left, it counts, and the pattern is not clean.
  const sharp = createFlight(run, patternPoints(0));
  hold(sharp, -1, 1.5);
  const report = land(sharp);
  assert.equal(report.lowTurns, 1);
  assert.equal(report.clean, false);

  // Two 15° corrections, well apart: fine.
  const gentle = createFlight(run, patternPoints(0));
  hold(gentle, 1, 0.25); straight(gentle, 3); hold(gentle, -1, 0.25);
  assert.equal(land(gentle).lowTurns, 0);

  // Three quick 20° taps the same way add up to a 60° turn.
  const taps = createFlight(run, patternPoints(0));
  for (let i = 0; i < 3; i += 1) { hold(taps, 1, 1 / 3); straight(taps, 0.4); }
  assert.equal(lowTurns(taps.turns).length, 1);

  // A sharp turn above 300 ft is not this mistake...
  const high = createFlight({ setaHeading: 0, start: { x: 0, y: -400, altFt: 400, heading: 0 } }, patternPoints(0));
  hold(high, -1, 1.5);
  assert.equal(land(high).lowTurns, 0);

  // ...nor the turn onto final, started at point C (300 ft) and ending a little lower.
  const final = createFlight({ setaHeading: 0, start: { x: 0, y: -400, altFt: 302, heading: 0 } }, patternPoints(0));
  hold(final, -1, 1.5);
  assert.ok(final.altFt < 300);
  assert.equal(land(final).lowTurns, 0);

  // Over point C, the turn onto final may start down to 250 ft; lower, it counts.
  const points = patternPoints(0);
  const overC = (altFt) => createFlight({ setaHeading: 0, start: { x: points.C.x + 20, y: points.C.y, altFt, heading: 0 } }, points);
  const late = overC(255);
  hold(late, -1, 1.5);
  assert.equal(land(late).lowTurns, 0, '255 ft over C: a little late, allowed');
  const tooLate = overC(240);
  hold(tooLate, -1, 1.5);
  assert.equal(land(tooLate).lowTurns, 1, '240 ft over C: too low');
  // Away from point C, 255 ft is still too low.
  const away = createFlight({ setaHeading: 0, start: { x: points.C.x + 200, y: points.C.y, altFt: 255, heading: 0 } }, points);
  hold(away, -1, 1.5);
  assert.equal(land(away).lowTurns, 1, '255 ft away from C: too low');
});

test('landing callouts: from 150 ft down to the flare, with a countdown', () => {
  const at = (ft) => { const c = calloutFor(ft); return c ? c.key ?? c.text : null; };
  assert.equal(at(151), null, 'nothing before 150 ft');
  assert.equal(at(150), 'prepare');
  assert.equal(at(120), 'prepare');
  assert.equal(at(100), 'armsUp');
  assert.equal(at(71), 'armsUp');
  assert.equal(at(70), 'wait');
  assert.equal(at(50), 'wait');
  assert.equal(at(49), '3');
  assert.equal(at(35), '2');
  assert.equal(at(21), '1');
  assert.equal(at(11), '1');
  assert.equal(at(10), 'flare', 'a little early, to leave time to react');
  assert.equal(at(7), 'flare');
  assert.equal(at(0), 'flare');
});

test('methods: the Portuguese page follows the CBPq, the English page the USPA', () => {
  assert.equal(methodFor('pt_BR'), METHODS.cbpq);
  assert.equal(methodFor('en_US'), METHODS.uspa);
  assert.deepEqual({ ...METHODS.cbpq.altitudesFt }, { A: 1000, B: 600, C: 300 });
  assert.deepEqual({ ...METHODS.uspa.altitudesFt }, { A: 900, B: 600, C: 300 }, 'the USPA pattern-entry point is at 900 ft');
  assert.equal(METHODS.cbpq.distance.unit, 'm');
  assert.equal(METHODS.uspa.distance.unit, 'ft');
  // The same distances, in each unit: 30 m is about 100 ft, 20 m is the USPA's 65 ft.
  assert.ok(Math.abs(reachM(METHODS.uspa) - reachM(METHODS.cbpq)) < 1);
  assert.ok(Math.abs(METHODS.uspa.distance.goal * FT - METHODS.cbpq.distance.goal) < 0.5);
  assert.equal(inUnit(20, METHODS.uspa), 66);
  assert.equal(inUnit(20, METHODS.cbpq), 20);
});

test('pattern: from 900 ft the USPA downwind leg is shorter; base and final are the same', () => {
  const cbpq = patternPoints(90, { method: METHODS.cbpq });
  const uspa = patternPoints(90, { method: METHODS.uspa });
  assert.ok(uspa.legs.downwind < cbpq.legs.downwind * 0.8);
  assert.equal(uspa.legs.base, cbpq.legs.base);
  assert.equal(uspa.legs.final, cbpq.legs.final);
  assert.deepEqual(uspa.C, cbpq.C);
  assert.deepEqual(uspa.B, cbpq.B);
  const run = newRun(seeded(2), METHODS.uspa);
  assert.equal(run.method, METHODS.uspa, 'a run keeps its method');
  assert.equal(newRun(seeded(2)).method, METHODS.cbpq, 'the CBPq by default');
});

test('flight: a perfectly flown USPA pattern (from 900 ft, flaring at about twice your height) is clean', () => {
  for (const seta of [0, 90, 213]) {
    const { flight } = flyPerfectPattern(seta, 0, METHODS.uspa);
    const report = buildReport(flight);
    assert.equal(report.unit, 'ft');
    assert.deepEqual(report.points.map((p) => p.targetFt), [900, 600, 300]);
    for (const p of report.points) assert.ok(p.reached, `seta ${seta}: point ${p.name} reached (${p.dist} ft at ${p.altFt} ft)`);
    assert.equal(report.flare, 'good');
    assert.ok(report.landing.dist <= 65, `seta ${seta}: landed ${report.landing.dist} ft from X`);
    assert.equal(report.landing.dist, inUnit(flight.landing.distM, METHODS.uspa), 'the distance in feet');
    assert.equal(report.clean, true);
  }
});

test('flight: in the USPA pattern, a right turn counts from 900 ft, not from 1000 ft', () => {
  const points = patternPoints(0, { method: METHODS.uspa });
  const flight = createFlight({ setaHeading: 0, method: METHODS.uspa, start: { x: 0, y: 900, altFt: 960, heading: 0 } }, points);
  setTurn(flight, 1);
  for (let i = 0; i < 30; i += 1) step(flight, 0.05); // 90° right, still above 900 ft
  setTurn(flight, 0);
  assert.ok(flight.altFt > 900);
  assert.equal(inPattern(flight), false, 'above 900 ft: still the holding area');
  while (!flight.landed) step(flight, 0.05);
  assert.equal(buildReport(flight).rightTurns, 0);
});

test('report: the USPA grades distances in feet and the flare at about twice your height', () => {
  const uspa = METHODS.uspa;
  assert.equal(landingGrade(16, uspa), 'legendary');
  assert.equal(landingGrade(17, uspa), 'great');
  assert.equal(landingGrade(33, uspa), 'great');
  assert.equal(landingGrade(65, uspa), 'goal');
  assert.equal(landingGrade(66, uspa), 'missed');
  assert.equal(flareGrade(11, false, uspa), 'good', 'twice the height of most people');
  assert.equal(flareGrade(13, false, uspa), 'good');
  assert.equal(flareGrade(14, false, uspa), 'high');
  assert.equal(flareGrade(7, false, uspa), 'low', 'a person\'s height is late for the USPA');
  assert.equal(flareGrade(7, false, METHODS.cbpq), 'good', 'and on time for the CBPq');
});

test('landing callouts: the USPA countdown runs into FLARE!!! at 15 ft', () => {
  const at = (ft) => { const c = calloutFor(ft, METHODS.uspa); return c ? c.key ?? c.text : null; };
  assert.equal(at(151), null);
  assert.equal(at(150), 'prepare');
  assert.equal(at(100), 'armsUp');
  assert.equal(at(70), 'wait');
  assert.equal(at(54), '3');
  assert.equal(at(40), '2');
  assert.equal(at(26), '1');
  assert.equal(at(16), '1');
  assert.equal(at(15), 'flare', 'two feet above the on-time window, to leave time to react');
  assert.equal(15, METHODS.uspa.flare.highFt + 2);
  assert.equal(METHODS.cbpq.flare.calloutFt, METHODS.cbpq.flare.highFt + 2);
});

test('texts: each language gives its own method\'s numbers', () => {
  const nav = (locale) => JSON.parse(readFileSync(new URL(`../i18n/${locale}.json`, import.meta.url), 'utf8')).navigation;
  const en = nav('en_US');
  const pt = nav('pt_BR');
  assert.match(en.plan.ask.A, /900 ft/);
  assert.match(en.plan.why.A, /900 ft/);
  assert.match(pt.plan.ask.A, /1\.000 pés/);
  assert.match(en.report.far, /100 ft/);
  assert.match(pt.report.far, /30 m/);
  for (const key of ['goal', 'missed']) {
    assert.match(en.report.landing[key], /65 ft/);
    assert.match(pt.report.landing[key], /20 m/);
  }
  for (const text of [en.report.landing.great, en.report.reached, en.story.landed]) assert.match(text, /\{dist\} ft/);
  for (const key of ['high', 'low', 'none']) {
    assert.match(en.report.flare[key], new RegExp(`twice your height.*\\(${METHODS.uspa.flare.flagFt} ft\\)`));
    assert.match(pt.report.flare[key], /6 a 7 pés/);
  }
  assert.match(en.flight.holdHint, new RegExp(`\\(${METHODS.uspa.flare.flagFt} ft\\)`));
  assert.match(pt.flight.holdHint, new RegExp(`\\(${METHODS.cbpq.flare.flagFt} pés\\)`));
  for (const n of [en, pt]) assert.ok(n.plan.info && n.plan.legend.windsock, 'the windsock has its texts');
  // English students check the windsock (US drop zones rarely use a landing arrow), so the English
  // plan leads with it; the Portuguese leads with the seta, as the CBPq teaches.
  assert.match(en.plan.info, /^The wind blows into the windsock/);
  for (const key of ['downwind', 'both', 'holdingSide']) assert.match(en.plan.hints[key], /windsock/, `en hint ${key}`);
  assert.match(pt.plan.info, /^A seta no chão/);
});

test('windsock: outside the landing area, and on the planning map never over the seta, whatever the wind', async () => {
  const { WINDSOCK, windsockShape, windsockIcon, planScale } = await import('../js/navigation/view.js');
  const { landing } = buildDropzone();
  assert.ok(WINDSOCK.at.y < landing.y0, 'its pole stands south of the landing area, not in it');
  for (const { method, seta, run, points } of worstZooms()) {
    const { marks } = planScale(run, points);
    const icon = windsockIcon(WINDSOCK.at, (seta + 180) % 360, WINDSOCK.mapLength * marks);
    const shapes = await setaOnPlanMap(seta, marks);
    const closest = Math.min(...icon.outline.map((q) => toShapes(q, shapes)));
    assert.ok(closest > 10, `${method.id} ${seta}°: the windsock comes ${Math.round(closest)} m from the seta`);
  }
  // It streams downwind: the opposite way from the seta.
  const { bands } = windsockShape(WINDSOCK.at, 180, 50); // wind blowing south, seta pointing north
  assert.ok(bands[bands.length - 1][1].y < WINDSOCK.at.y - 40, 'its tail is downwind of the pole');
});

test('intro: each language names its method and links to it', async () => {
  const { parseRich } = await import('../js/view.js');
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const intro = (locale) => JSON.parse(read(`i18n/${locale}.json`)).navigation.intro;
  const links = (text) => parseRich(text).filter((p) => p.type === 'link').map((p) => p.href);
  // English: the USPA SIM 2026 at its page 28, the Example Landing Pattern (opened on uspa.org,
  // which doesn't let other sites show it), at the same address the guides cite.
  const SIM = 'https://www.uspa.org/LinkClick.aspx?fileticket=KMkbZSbEhtQ%3d&portalid=0';
  assert.deepEqual(links(intro('en_US')), [`${SIM}#page=28`]);
  assert.ok(read('i18n/en_US.json').includes(`(${SIM})`), 'the guides cite the SIM at this address too');
  // Portuguese: the CBPq AFF handbook, at its page 37 (the pattern with points A, B and C).
  assert.deepEqual(links(intro('pt_BR')), ['apostila-aff#page=37']);
  assert.match(read('apostila-aff.html'), /data-pdf="https:\/\/old\.cbpq\.org\.br\/[^"]+\.pdf"/);
  for (const locale of ['en_US', 'pt_BR']) assert.doesNotMatch(intro(locale), /clique no mapa|click the map/, `${locale}: nothing to click on the map`);
  const html = readFileSync(new URL('../navigation.html', import.meta.url), 'utf8');
  assert.match(html, /class="intro" data-i18n-rich="navigation.intro"/, 'the intro is rich text, so its link works');
});

test('windsock: in flight it can always be seen, and is its real size up close', async () => {
  const { WINDSOCK, windsockScale } = await import('../js/navigation/view.js');
  for (const width of [358, 832]) { // a phone's view and a computer's
    const focal = width / (2 * Math.tan((70 * Math.PI) / 360));
    const onScreen = (depth) => (focal * WINDSOCK.lengthM * windsockScale(depth, focal, width)) / depth;
    for (const depth of [80, 300, 600, 1200, 2500]) {
      assert.ok(onScreen(depth) >= Math.min(WINDSOCK.maxPx, Math.max(WINDSOCK.minPx, width * WINDSOCK.minScreen)) - 1e-9, `${width} px view, ${depth} m away: the sock is ${onScreen(depth).toFixed(1)} px`);
      assert.ok(onScreen(depth) >= 24, 'at least 24 px long');
    }
    assert.equal(windsockScale(20, focal, width), 1, 'close up: its real size (a 3.6 m sock)');
  }
});

test('planning: no option covers a point already placed, nor another option, for every seta', () => {
  const random = seeded(23);
  for (const method of Object.values(METHODS)) {
    for (let seta = 0; seta < 360; seta += 45) {
      const points = patternPoints(seta, { method });
      const placed = {};
      for (const stepName of PLAN_STEPS) {
        const options = planOptions(points, stepName, seta, random, placed);
        assert.equal(options.filter((o) => o.correct).length, 1, `${method.id} ${seta}° ${stepName}: one right option`);
        assert.ok(options.length >= 3, `${method.id} ${seta}° ${stepName}: at least two wrong options`);
        for (const o of options) {
          for (const [name, q] of Object.entries(placed)) {
            assert.ok(distance(o.pos, q) >= OPTION_GAP_M, `${method.id} ${seta}° ${stepName}: option ${o.mistake || 'right'} ${Math.round(distance(o.pos, q))} m from ${name}`);
          }
        }
        placed[stepName] = points[stepName];
      }
    }
  }
  // B's "wrong end" would land on A, so B offers the right one, the right-hand side and both wrong.
  const points = patternPoints(90, { method: METHODS.uspa });
  const b = planOptions(points, 'B', 90, seeded(1), { H: points.H, A: points.A });
  assert.deepEqual(b.map((o) => o.mistake).sort(), [null, 'both', 'rightSide'].sort());
});

test('planning map: no option badge, placed pin or holding area covers the seta or the windsock', async () => {
  const { SETA, WINDSOCK, windsockIcon, planScale, PLAN_SYMBOLS } = await import('../js/navigation/view.js');
  const AREA_GAP_M = 25; // a holding area's dashed edge keeps a visible gap from both
  for (const { method, seta, run, points } of worstZooms()) {
    const { k, marks } = planScale(run, points);
    const shapes = await setaOnPlanMap(seta, marks);
    const sockPts = windsockIcon(WINDSOCK.at, (seta + 180) % 360, WINDSOCK.mapLength * marks).outline;
    const clear = (pos, radius, what) => {
      assert.ok(toShapes(pos, shapes) - radius > 0, `${method.id} ${seta}°: ${what} covers the seta`);
      assert.ok(Math.min(...sockPts.map((q) => distance(pos, q))) - radius > 0, `${method.id} ${seta}°: ${what} covers the windsock`);
    };
    const placed = {};
    for (const stepName of PLAN_STEPS) {
      for (const o of planOptions(points, stepName, seta, seeded(3), placed)) {
        if (stepName === 'H') {
          for (const q of holdingShape(o.pos, headingTo(points.X, o.pos))) clear(q, AREA_GAP_M, 'a holding area');
        } else clear(o.pos, PLAN_SYMBOLS.badge * k, `option ${o.mistake || 'right'} for ${stepName}`);
      }
      for (const name of Object.keys(placed)) {
        if (name === 'H') for (const q of holdingShape(placed.H, seta)) clear(q, AREA_GAP_M, 'the holding area');
        else clear(placed[name], PLAN_SYMBOLS.pin * k, `pin ${name}`);
      }
      placed[stepName] = points[stepName];
    }
  }
});

/**
 * Every seta of both methods at the planning map's largest zoom for it (the canopy opening as far
 * out as a run allows), where its symbols are biggest and most likely to touch.
 */
function worstZooms() {
  const cases = [];
  for (const method of Object.values(METHODS)) {
    for (let seta = 0; seta < 360; seta += 45) {
      const points = patternPoints(seta, { method });
      const far = Math.hypot(points.H.x, points.H.y) + START.maxM;
      const out = far / Math.hypot(points.H.x, points.H.y);
      cases.push({ method, seta, points, run: { setaHeading: seta, method, start: { x: points.H.x * out, y: points.H.y * out, altFt: 3000, heading: 0 } } });
    }
  }
  return cases;
}

test('windsock: on the maps it stands on its spot, its pole up the map and the sock at the top, streaming downwind', async () => {
  const { WINDSOCK, windsockIcon } = await import('../js/navigation/view.js');
  const across = windsockIcon(WINDSOCK.at, 270, 70); // wind blowing west, across the map
  assert.deepEqual(across.base, WINDSOCK.at);
  assert.ok(Math.abs(across.top.x - WINDSOCK.at.x) < 1e-9, 'a wind across the map: the pole stands straight up');
  assert.ok(Math.abs(across.top.y - (WINDSOCK.at.y + 70 * WINDSOCK.mapPole)) < 1e-9);
  const tail = across.bands[across.bands.length - 1];
  assert.ok(tail[1].x < across.top.x - 60, 'the sock streams from the top of the pole, downwind (west)');
  // A wind up or down the map: the pole leans, so the sock (straight up or down from its top)
  // never covers it.
  const inside = (q, poly) => poly.reduce((hit, a, i) => {
    const b = poly[(i + 1) % poly.length];
    return (a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x ? !hit : hit;
  }, false);
  for (const wind of [0, 180]) {
    const icon = windsockIcon(WINDSOCK.at, wind, 70);
    assert.ok(icon.top.x > WINDSOCK.at.x + 20, `wind ${wind}°: the pole leans`);
    // (its very top is under the sock's mouth, which hangs from it)
    for (const f of [0.15, 0.3, 0.45, 0.6]) {
      const q = { x: WINDSOCK.at.x + (icon.top.x - WINDSOCK.at.x) * f, y: WINDSOCK.at.y + (icon.top.y - WINDSOCK.at.y) * f };
      assert.ok(!icon.bands.some((band) => inside(q, band)), `wind ${wind}°: the pole shows at ${f * 100}% of its height`);
    }
  }
});

test("seta: like Boituva's, a white arrow with an orange fin on its tail end, and no circle around it", async () => {
  const { SETA, setaShape, setaFin, setaTop } = await import('../js/navigation/view.js');
  assert.equal(SETA.head, '#FFFFFF');
  assert.equal(SETA.tail, '#FF6A13');
  assert.equal(SETA.ring, undefined, 'no circle around it');
  assert.ok(SETA.bodyHeight > 0, 'in flight, a low box');
  // Pointing north, its middle at (0, 0), 100 m long: the fin is a panel on the tail end, from 30 m
  // behind the middle to the tail, about as tall as it is long, not a triangle: a flat top, a
  // vertical back edge and its front top corner cut off.
  const { front, tail, height } = setaFin({ x: 0, y: 0 }, 0, 100);
  assert.ok(Math.abs(front.y + 30) < 1e-9 && Math.abs(tail.y + 50) < 1e-9, 'from 30 m behind the middle to the tail end');
  assert.ok(Math.abs(height - 22) < 1e-9 && height / (front.y - tail.y) > 0.9 && height / (front.y - tail.y) < 1.3, 'about as tall as it is long');
  assert.equal(SETA.finShape.length, 5, 'five corners, not three');
  assert.ok(SETA.finShape.some(([u, v]) => u === 1 && v === 1) && SETA.finShape.some(([u, v]) => u === 1 && v === 0), 'a vertical back edge, the full height');
  assert.ok(SETA.finShape.filter(([, v]) => v === 1).length === 2, 'a flat top');
  assert.equal(Math.min(...setaShape({ x: 0, y: 0 }, 0, 100).map((q) => q.y)), tail.y, "the fin's tail is the arrow's end");
  // Seen from above (the maps): white, orange from where the fin starts to the tail.
  const { white, orange } = setaTop({ x: 0, y: 0 }, 0, 100);
  assert.ok(white.every((q) => q.y >= front.y - 1e-9), 'white ahead of the fin');
  assert.ok(orange.every((q) => q.y <= front.y + 1e-9) && Math.min(...orange.map((q) => q.y)) === tail.y, 'orange from the fin to the tail');
});

/** The seta as the planning map draws it, at its zoom (the orange tail end lies inside it). */
async function setaOnPlanMap(seta, marks) {
  const { SETA, setaShape } = await import('../js/navigation/view.js');
  return [setaShape(SETA.at, seta, SETA.length * SETA.mapScale * marks)];
}

/** How far a point is from the nearest of some polygons' edges (0 inside one). */
function toShapes(p, shapes) {
  const inside = (poly) => poly.reduce((hit, a, i) => {
    const b = poly[(i + 1) % poly.length];
    return (a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !hit : hit;
  }, false);
  const toSegment = (a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
  };
  return Math.min(...shapes.map((poly) => (inside(poly) ? 0 : Math.min(...poly.map((a, i) => toSegment(a, poly[(i + 1) % poly.length]))))));
}
