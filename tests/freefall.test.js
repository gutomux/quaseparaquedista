import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CONTROLS, GROUPS, COMBOS, NEUTRAL, SPEED, FRAME, FOLLOW, airSpeed, toggle, isOn, activeControls, comboNote, latestChange, effects, describe, createState, resetState, step, frameSeconds, follow, advance,
} from '../js/freefall/sim.js';
import { LENGTH, TOES, TURN_ARM_DEGREES, buildModel, projectModel, bodyCapsules, figureMarkup } from '../js/freefall/figure.js';
import { COMPASS, FreefallView, sceneMarkup } from '../js/freefall/view.js';
import { createTranslator } from '../js/i18n.js';

const on = (...ids) => ids.reduce(toggle, { ...NEUTRAL });
/** Fly a pose for a few seconds and return the final state. */
const fly = (pose, seconds = 3) => {
  let state = createState();
  for (let t = 0; t < seconds; t += 0.02) state = step(state, pose, 0.02);
  return state;
};

test('neutral box position holds still at the normal fall rate', () => {
  assert.deepEqual(describe(NEUTRAL), { move: 'still', fall: null, turn: null });
  assert.equal(effects(NEUTRAL).fallRate, 1);
  assert.equal(Math.round(fly(NEUTRAL).x * 1000), 0);
});

test('stretched legs or swept-back arms move the jumper forward', () => {
  assert.equal(describe(on('legsStretch')).move, 'forward');
  assert.equal(describe(on('armsBack')).move, 'forward');
  assert.ok(fly(on('legsStretch')).x > 0);
});

test('tucked legs or arms forward move the jumper backward', () => {
  assert.equal(describe(on('legsTuck')).move, 'backward');
  assert.equal(describe(on('armsForward')).move, 'backward');
  assert.ok(fly(on('armsForward')).x < 0);
});

test('effects add up, and opposing limbs cancel', () => {
  assert.ok(effects(on('legsStretch', 'armsBack')).drift > effects(on('legsStretch')).drift);
  assert.equal(effects(on('legsStretch', 'armsForward')).drift, 0, 'opposing limbs cancel the drift');
});

test('arch changes the fall rate, and only flat wobbles', () => {
  assert.equal(effects(on('archMore')).fallRate, 1.3);
  assert.ok(effects(on('archFlat')).fallRate < 1);
  assert.equal(effects(on('archFlat')).wobble, 1);
  assert.equal(effects(on('archMore')).wobble, 0);
});

test('a turn button turns the jumper that way', () => {
  assert.equal(describe(on('dipRight')).turn, 'right');
  assert.equal(describe(on('dipLeft')).turn, 'left');
  const heading = fly(on('dipRight'), 1).heading;
  assert.ok(heading > 0 && heading < 180);
});

test('a control toggles off, and turns its opposite off', () => {
  assert.deepEqual(on('legsStretch', 'legsStretch'), NEUTRAL);
  const pose = on('legsStretch', 'legsTuck');
  assert.ok(isOn(pose, 'legsTuck') && !isOn(pose, 'legsStretch'));
  assert.deepEqual(activeControls(on('archMore', 'dipLeft')), ['archMore', 'dipLeft']);
  assert.throws(() => toggle(NEUTRAL, 'nope'));
});

test('forward drift shows as backward on screen once the jumper faces the other way', () => {
  let state = { ...createState(), heading: 180 };
  for (let i = 0; i < 100; i += 1) state = step(state, on('legsStretch'), 0.02);
  assert.ok(state.x < 0);
});

/** Screen points of the jumper for a pose and view. */
const RAD = Math.PI / 180;
const project = (pose, view) => projectModel(buildModel({ ...NEUTRAL, ...pose }), { heading: 0, ...view });

test('figure: the box knee bends 45 degrees, tucking only bends the knee, and stretched legs are fully straight', () => {
  const leg = (legs) => buildModel({ ...NEUTRAL, legs });
  const dir = ([a, b]) => { const d = b.map((x, i) => x - a[i]); const n = Math.hypot(...d); return d.map((x) => x / n); };
  const bend = (model) => Math.acos(Math.min(1, dir(model.thighR.points).reduce((s, x, i) => s + x * dir(model.shinR.points)[i], 0))) / RAD;
  assert.equal(Math.round(bend(leg(0))), 45);
  assert.ok(bend(leg(1)) < 0.01, 'the handbook: "esticar totalmente ambas as pernas"');
  assert.deepEqual(leg(-1).thighR.points, leg(0).thighR.points, 'the hips and thighs stay put');
  const ankle = (legs) => leg(legs).shinR.points[1];
  assert.ok(ankle(-1)[1] > ankle(0)[1], 'tucked ankles come up');
  assert.ok(ankle(-1)[0] > ankle(0)[0], 'and closer to the body');
  assert.ok(project({ legs: 1 }).footR.points[1].x < project({}).footR.points[1].x, 'stretched feet reach further back');
  const { shinR, footR } = project({});
  assert.deepEqual(footR.points[0], shinR.points[1], 'the foot starts at the ankle');
});

test('figure: the box legs open 45 degrees, and the toes are pointed in every leg position', () => {
  const dir = ([a, b]) => { const d = b.map((x, i) => x - a[i]); const n = Math.hypot(...d); return d.map((x) => x / n); };
  const between = (a, b) => Math.acos(Math.min(1, a.reduce((s, x, i) => s + x * b[i], 0))) / RAD;
  // Seen from above (forward and right only), as the handbook's top view marks the angle.
  const flat = ([f, , r]) => { const n = Math.hypot(f, r); return [f / n, 0, r / n]; };
  const opening = (pose) => { const m = buildModel({ ...NEUTRAL, ...pose }); return between(flat(dir(m.thighR.points)), flat(dir(m.thighL.points))); };
  assert.ok(Math.abs(opening({}) - 45) < 1e-9, 'the owner\'s choice of 2026-12-23 (56 degrees before)');
  assert.ok(Math.abs(opening({ legs: -1 }) - 45) < 1e-9, 'tucking only bends the knees');
  for (const arch of [-1, 1]) assert.ok(Math.abs(opening({ arch }) - 45) < 1e-9, `arch ${arch}`);
  assert.ok(opening({ legs: 1 }) < 45, 'stretched legs come closer together');
  // The knees end up about 1.4 times as far apart as the shoulders.
  const box = buildModel(NEUTRAL);
  const wide = (a, b) => Math.abs(a[2] - b[2]);
  const ratio = wide(box.thighR.points[1], box.thighL.points[1]) / wide(box.upperArmR.points[0], box.upperArmL.points[0]);
  assert.ok(ratio > 1.3 && ratio < 1.5, `knees ${ratio.toFixed(2)} times the shoulders`);
  // Toes pointed: the foot goes on almost in the shin's line, on both sides, whatever the legs do.
  // An angle in the leg's own plane (the forward/up plane, turned by the leg's spread): 0 forward, 90 up, 180 backward.
  const angleOf = ([f, u, r]) => Math.atan2(u, Math.sign(f) * Math.hypot(f, r)) / RAD;
  const turned = (from, to) => ((angleOf(to) - angleOf(from) + 540) % 360) - 180;
  for (const legs of [-1, -0.5, 0, 0.5, 1]) for (const arch of [-1, 0, 1]) for (const side of ['R', 'L']) {
    const m = buildModel({ ...NEUTRAL, legs, arch });
    assert.ok(Math.abs(between(dir(m[`shin${side}`].points), dir(m[`foot${side}`].points)) - TOES) < 1e-9, `legs ${legs} arch ${arch} ${side}`);
    // Pointed away, never hooked toward the body: the knee folds the shin one way, the ankle lets the
    // foot go the other way (a foot at rest would be 90 degrees that way; pointed, it is TOES).
    assert.ok(Math.abs(turned(dir(m[`shin${side}`].points), dir(m[`foot${side}`].points)) - TOES) < 1e-9, `legs ${legs} arch ${arch} ${side}: the toes are hooked`);
    assert.ok(turned(dir(m[`thigh${side}`].points), dir(m[`shin${side}`].points)) < 1e-9, `legs ${legs} arch ${arch} ${side}: the knee`);
    // And the foot stays in the leg's own plane: from above the leg is still one line.
    const [hip, knee] = m[`thigh${side}`].points;
    const toe = m[`foot${side}`].points[1];
    assert.ok(Math.abs((knee[0] - hip[0]) * (toe[2] - hip[2]) - (knee[2] - hip[2]) * (toe[0] - hip[0])) < 1e-9);
  }
  assert.ok(TOES > 0 && TOES <= 30, 'pointed, not hooked (78 degrees before)');
});

test('figure: facing the viewer, the arms spread to both sides and the right one is on screen left', () => {
  const { handR, handL } = project({}, { heading: 90 });
  assert.ok(handR.points[0].x < -10 && handL.points[0].x > 10);
});

test('figure: from the side, the right side is nearer, and the far side is behind', () => {
  const parts = project({});
  assert.ok(parts.thighR.depth > 0 && parts.thighL.depth < 0);
});

/** Every position the buttons can make: each group off, or one of its two buttons on. */
const everyPose = () => [-1, 0, 1].flatMap((legs) => [-1, 0, 1].flatMap((arms) => [-1, 0, 1].flatMap((arch) => [-1, 0, 1].map((turn) => ({ legs, arms, arch, turn })))));
const distance = ([a, b]) => Math.hypot(...b.map((x, i) => x - a[i]));

test('figure: in a turn the head looks that way and the arms tilt as one line; the torso and the legs stay as they are', () => {
  const box = buildModel(NEUTRAL);
  const right = buildModel({ ...NEUTRAL, turn: 1 });
  const up = (model, part) => model[part].points.at(-1)[1];
  assert.ok(up(right, 'handR') < up(box, 'handR') - 4, 'the arm on the turn\'s side goes down');
  assert.ok(up(right, 'handL') > up(box, 'handL') + 4, 'and the other comes up');
  // Seen from the front, each upper arm's angle above its own side.
  const fromFront = (model, side) => {
    const [shoulder, elbow] = model[`upperArm${side}`].points;
    return Math.atan2(elbow[1] - shoulder[1], (elbow[2] - shoulder[2]) * (side === 'R' ? 1 : -1)) / RAD;
  };
  assert.ok(Math.abs(fromFront(box, 'R') - fromFront(right, 'R') - TURN_ARM_DEGREES) < 1e-9, 'the right arm tilts down');
  assert.ok(Math.abs(fromFront(right, 'L') - fromFront(box, 'L') - TURN_ARM_DEGREES) < 1e-9, 'the left arm tilts up by the same angle: they stay on one line');
  for (const part of ['spine', 'hips', 'shoulders', 'container', 'head', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL']) {
    assert.deepEqual(right[part], box[part], `${part}: no twist of the torso, no change in the legs`);
  }
  assert.equal(box.visor.points[0][2], 0, 'flying straight, the head looks ahead');
  assert.ok(right.visor.points[0][2] > 3, 'in a right turn it looks to the right');
  const looking = buildModel({ ...NEUTRAL, look: 1 });
  assert.deepEqual(looking.visor, right.visor, 'the head can look before the arms move (sim.follow)');
  assert.deepEqual(looking.handR, box.handR);
  const left = project({ turn: -1 }, { heading: 90 });
  assert.ok(left.handL.points[0].y > left.handR.points[0].y, 'left turn, facing the viewer: the left hand is the lower one (screen y grows downward)');
});

test('figure: the body has an adult\'s proportions, and no arm or leg changes length in any position', () => {
  // Drillis and Contini's body-segment lengths, as shares of the height.
  const height = LENGTH.torso / 0.288;
  for (const [part, share] of [['thigh', 0.245], ['shin', 0.246], ['upperArm', 0.186], ['forearm', 0.146]]) {
    assert.ok(Math.abs(LENGTH[part] / height - share) < 0.01, `${part}: ${(LENGTH[part] / height).toFixed(3)} of the height, an adult's is ${share}`);
  }
  const model = buildModel(NEUTRAL);
  const reach = LENGTH.upperArm + LENGTH.forearm + LENGTH.hand + model.handR.r; // shoulder to fingertips
  assert.ok(Math.abs(reach / height - 0.44) < 0.04, `arm ${(reach / height).toFixed(3)} of the height, an adult's is 0.44`);
  for (const pose of everyPose()) {
    const m = buildModel(pose);
    for (const side of ['R', 'L']) {
      for (const part of ['thigh', 'shin', 'foot', 'upperArm', 'forearm']) {
        assert.ok(Math.abs(distance(m[`${part}${side}`].points) - LENGTH[part]) < 1e-9, `${part}${side} in ${JSON.stringify(pose)}`);
      }
    }
  }
});

test('figure: the hips are the lowest point of the body, in the box and with more arch', () => {
  for (const arch of [0, 1]) {
    const m = buildModel({ ...NEUTRAL, arch });
    const [hips, belly, chest] = m.spine.points;
    // Along the back's curve, the lowest point is at the hips' end.
    const lowest = Array.from({ length: 21 }, (_, i) => i / 20)
      .map((k) => ({ k, up: (1 - k) ** 2 * hips[1] + 2 * (1 - k) * k * belly[1] + k ** 2 * chest[1] }))
      .reduce((a, b) => (b.up < a.up ? b : a));
    assert.ok(lowest.k <= 0.1, `arch ${arch}: lowest at ${lowest.k} of the way from the hips`);
    for (const part of ['shoulders', 'head', 'handR', 'shinR', 'footR', 'container']) {
      assert.ok(Math.min(...m[part].points.map((p) => p[1])) > hips[1] + 2, `arch ${arch}: ${part} is above the hips`);
    }
    assert.ok(m.thighR.points[1][1] > hips[1], `arch ${arch}: the knees are above the hips`);
  }
  const up = (arch, part) => buildModel({ ...NEUTRAL, arch })[part].points[0][1];
  assert.ok(up(1, 'hips') < up(0, 'hips') && up(0, 'hips') < up(-1, 'hips'), 'arching more pushes the hips down');
  assert.ok(up(1, 'shoulders') > up(0, 'shoulders') && up(0, 'shoulders') > up(-1, 'shoulders'), 'and lifts the chest');
});

test('figure: the head is held up, with the eyes on the horizon', () => {
  for (const arch of [-1, 0, 1]) {
    const m = buildModel({ ...NEUTRAL, arch });
    const [head] = m.head.points;
    const [visor] = m.visor.points;
    assert.ok(head[1] > m.shoulders.points[0][1] + 1, `arch ${arch}: the head is above the shoulders`);
    assert.equal(visor[1], head[1], `arch ${arch}: the visor is level with the middle of the helmet`);
    assert.ok(visor[0] > head[0] + 3, `arch ${arch}: and on its front`);
  }
  // From above the helmet covers the visor, all but its rim; from the side it is on the helmet.
  assert.ok(project({}, { camera: 'top' }).visor.depth < project({}, { camera: 'top' }).head.depth - 1);
  assert.equal(project({}).visor.depth, project({}).head.depth);
});

test('figure: seen from above, the helmet covers the visor in every position, however the body pitches and rocks', () => {
  for (const pose of everyPose()) {
    for (const tilt of [-6, -3, 0, 3, 6]) {
      for (const rock of [-9, -4.5, 0, 4.5, 9]) {
        const drawn = figureMarkup('top', 1, { ...pose, look: pose.turn }, { heading: 0, tilt, rock });
        assert.ok(drawn.indexOf('ff-visor') < drawn.indexOf('ff-helmet'), `${JSON.stringify(pose)}, tilt ${tilt}, rock ${rock}: the visor is drawn before the helmet`);
      }
    }
  }
});

test('figure: the container lies on the back, between the hips and the shoulders', () => {
  for (const arch of [-1, 0, 1]) {
    const m = buildModel({ ...NEUTRAL, arch });
    const [hips, , chest] = m.spine.points;
    for (const [forward, up, right] of m.container.points) {
      const share = (forward - hips[0]) / (chest[0] - hips[0]);
      const backLine = hips[1] + (chest[1] - hips[1]) * share;
      assert.ok(forward > hips[0] - 3 && forward < chest[0], `arch ${arch}: along the torso`);
      assert.ok(up - backLine > 5 && up - backLine < 8, `arch ${arch}: just above the back's line`);
      assert.ok(Math.abs(right) < 8, `arch ${arch}: no wider than the shoulders`);
    }
  }
});

test('figure: seen from above, the jumper stays inside the compass ring in every position', () => {
  let widest = 0;
  for (const pose of everyPose()) {
    // With the most the scene ever pitches (both limb groups pushing) and rocks (flat).
    for (const [tilt, roll] of [[0, 0], [6, 0], [-6, 0], [0, 9], [0, -9]]) {
      const parts = projectModel(buildModel(pose), { heading: 0, tilt, roll, camera: 'top' });
      for (const c of bodyCapsules(parts, { x: 0, size: COMPASS.size })) widest = Math.max(widest, Math.hypot(c.ax, c.ay) + c.r, Math.hypot(c.bx, c.by) + c.r);
    }
  }
  // The ring's line is 1.5 wide (css/freefall.css), so its inner edge is 0.75 inside the radius.
  const air = COMPASS.radius - 0.75 - widest;
  assert.ok(air >= 2, `the jumper reaches ${widest.toFixed(1)}: ${air.toFixed(1)} of air to the ring's line (radius ${COMPASS.radius})`);
  assert.ok(widest > COMPASS.radius * 0.9, 'and is not drawn smaller than the ring allows');
});

test('figure: turning all the way round, the visor changes sides of the helmet only twice', () => {
  const stack = (pose, view) => {
    const drawn = figureMarkup('side', 1, { ...NEUTRAL, ...pose }, view);
    // Whichever is on top, the two are always neighbours in the stack.
    assert.match(drawn, /class="ff-(helmet|visor)( is-far)?"[^>]*\/><circle class="ff-(helmet|visor)( is-far)?"/, JSON.stringify(view));
    return drawn.indexOf('ff-visor') > drawn.indexOf('ff-helmet') ? 'over' : 'under';
  };
  for (const pose of [{ look: 0 }, { turn: 1, look: 1 }, { turn: -1, look: -1 }, { legs: 1, arch: -1, look: 0 }]) {
    for (const lean of [{}, { tilt: 6, rock: 9 }, { tilt: -6, rock: -9 }]) {
      let changes = 0;
      let last = null;
      for (let heading = 0; heading <= 360; heading += 0.5) {
        const now = stack(pose, { heading, ...lean });
        if (last && now !== last) changes += 1;
        last = now;
      }
      assert.equal(changes, 2, `${JSON.stringify(pose)} ${JSON.stringify(lean)}`);
    }
  }
  assert.equal(stack({ look: 0 }, { heading: 0 }), 'over', 'side-on, the visor is on the helmet');
  for (const tilt of [-6, 6]) for (const rock of [-9, -4, 4, 9]) assert.equal(stack({ look: 0 }, { heading: 0, tilt, rock }), 'over', `and no pitch (${tilt}) or rock (${rock}) of the body sends it under`);
  assert.equal(stack({ look: 0 }, { heading: 90 }), 'over', 'and facing the camera');
  assert.equal(stack({ look: 0 }, { heading: 270 }), 'under', 'facing away, the helmet hides it');
  assert.equal(stack({ turn: 1, look: 1 }, { heading: 0 }), 'over', 'a look toward the camera shows it');
  assert.equal(stack({ turn: -1, look: -1 }, { heading: 0 }), 'under', 'a look away hides it');
});

test('a turn starts with the head: it looks first, and only then do the arms move and the turn begin', () => {
  const frame = 1 / 60;
  let shown = { ...NEUTRAL, look: 0 };
  let flown = null;
  const run = (seconds, pose) => { for (let i = 0; i < Math.round(seconds / frame); i += 1) ({ shown, flown } = follow(shown, pose, frame, 0.3)); };
  run(0.2, on('dipRight'));
  assert.ok(shown.look > 0.5 && shown.look < 1 - FOLLOW.lookDone, 'the head is turning');
  assert.equal(shown.turn, 0, 'the arms have not moved');
  assert.equal(flown.turn, 0, 'and the jumper still flies straight');
  run(0.6, on('dipRight'));
  assert.equal(shown.look, 1, 'the head looks into the turn');
  assert.ok(shown.turn > 0.99, 'the arms have tilted');
  assert.equal(flown.turn, 1, 'and the turn is on');
  // Straight to the other side: the arms level while the head crosses, then tilt the other way.
  run(0.3, on('dipLeft'));
  assert.equal(flown.turn, 0);
  assert.ok(shown.turn < 0.2 && shown.turn >= 0, 'the arms are levelling');
  run(1, on('dipLeft'));
  assert.equal(shown.look, -1);
  assert.equal(flown.turn, -1);
  // Ending a turn needs no look first: the arms level at once.
  run(frame, NEUTRAL);
  assert.equal(flown.turn, 0);
  assert.ok(shown.turn > -1);
  run(1, NEUTRAL);
  assert.equal(shown.look, 0);
  assert.ok(Math.abs(shown.turn) < 1e-3);
});

test('the drawn body follows the buttons: legs, arms and arch ease without waiting, and one long frame settles everything', () => {
  const pose = on('legsStretch', 'armsBack', 'archFlat', 'dipLeft');
  const { shown, flown } = follow({ ...NEUTRAL, look: 0 }, pose, 1 / 60, 0.3);
  for (const key of ['legs', 'arms', 'arch']) assert.ok(Math.abs(shown[key]) > 0.1 && Math.abs(shown[key]) < 1, `${key} has started to move`);
  assert.deepEqual({ ...flown, turn: pose.turn }, pose, 'what is flown is what the buttons ask, but for the turn, which waits for the head');
  // Paused, or with reduced motion, a change is drawn in one step (main.js: a settle frame of 1 second).
  const settled = follow({ ...NEUTRAL, look: 0 }, pose, 1, 0.3);
  assert.equal(settled.shown.look, -1);
  for (const key of Object.keys(NEUTRAL)) assert.ok(Math.abs(settled.shown[key] - pose[key]) < 1e-3, key);
  assert.deepEqual(settled.flown, pose);
  // A pose drawn by the script before this update has no look: the head starts from where the arms are.
  assert.equal(follow({ ...NEUTRAL, turn: 1 }, on('dipRight'), 1 / 60, 0.3).shown.look, 1);
});

test('time never runs backward: a frame timed before the last one moves nothing', () => {
  const shown = { ...NEUTRAL, look: 0 };
  for (const pose of [NEUTRAL, on('dipRight'), on('dipLeft', 'legsStretch', 'archMore')]) {
    for (const dt of [-0.017, -0.008, 0]) assert.deepEqual(follow(shown, pose, dt).shown, shown, `dt ${dt}`);
  }
  const turning = { ...on('dipRight'), look: 1 };
  assert.deepEqual(follow(turning, NEUTRAL, -0.008).shown, turning, 'nor on the way back');
  // A whole frame of the page: the body, the jumper and the clock all stay.
  const now = { shown, state: fly(on('dipRight', 'legsStretch'), 1) };
  const next = advance(now, on('dipLeft'), -0.017);
  assert.deepEqual(next.shown, shown);
  assert.equal(next.state.time, now.state.time, 'the clock does not run backward');
  assert.deepEqual([next.state.x, next.state.y], [now.state.x, now.state.y]);
  assert.ok(Math.abs(next.state.heading - now.state.heading) < 1e-9);
});

test('a frame covers the time since the last one, never less than none and never a long gap', () => {
  assert.equal(frameSeconds(null, 5000), 0, 'the first frame has no last one');
  assert.ok(Math.abs(frameSeconds(1000, 1016) - 0.016) < 1e-12);
  assert.equal(frameSeconds(1000, 983), 0, 'a frame timed before the last one');
  assert.equal(frameSeconds(1000, 4000), FRAME.longest, 'a tab that was hidden for 3 seconds');
  assert.equal(FRAME.longest, 0.05);
  assert.equal(frameSeconds(1000, 1016, true), FRAME.settle, 'a settle frame is one long step');
  assert.equal(frameSeconds(null, 0, true), FRAME.settle);
  // Long enough to put the body all the way into any pose, head included.
  const settled = follow({ ...NEUTRAL, look: 0 }, on('dipLeft', 'legsTuck'), FRAME.settle).shown;
  assert.equal(settled.look, -1);
  assert.ok(Math.abs(settled.turn + 1) < 1e-3 && Math.abs(settled.legs + 1) < 1e-3);
});

test('the page script runs each frame through the tested steps', () => {
  // main.js needs a page, so no test runs it: these are the three calls the tests above stand for.
  const main = readFileSync(new URL('../js/freefall/main.js', import.meta.url), 'utf8');
  for (const call of ['const dt = frameSeconds(last, now, settle);', '({ shown, state } = advance({ shown, state }, pose, dt, moving));', 'state = resetState(state);']) {
    assert.ok(main.includes(call), `js/freefall/main.js: ${call}`);
  }
});

test('on the page, a turn waits for the head: the jumper flies straight until the arms move', () => {
  const frame = 1 / 60;
  let now = { shown: { ...NEUTRAL, look: 0 }, state: createState() };
  const run = (seconds, pose) => { for (let i = 0; i < Math.round(seconds / frame); i += 1) now = advance(now, pose, frame); };
  run(0.15, on('dipRight'));
  assert.ok(now.shown.look > 0.4 && now.shown.look < 1 - FOLLOW.lookDone, 'the head is turning');
  assert.equal(now.shown.turn, 0, 'the arms are level');
  assert.equal(now.state.heading, 0, 'and the jumper has not turned');
  assert.ok(Math.abs(now.state.time - 0.15) < 1e-9, 'while time passes');
  run(0.85, on('dipRight'));
  assert.ok(now.shown.turn > 0.9, 'then the arms tilt');
  assert.ok(now.state.heading > 20 && now.state.heading < 90, 'and the jumper turns');
  // The limbs settle in FOLLOW.poseSeconds, and the jumper moves at the scene's speeds.
  const one = advance({ shown: { ...NEUTRAL, look: 0 }, state: createState() }, on('legsStretch'), frame);
  assert.deepEqual(one.shown, follow({ ...NEUTRAL, look: 0 }, on('legsStretch'), frame, FOLLOW.poseSeconds).shown);
  assert.deepEqual(one.state, step(createState(), on('legsStretch'), frame, SPEED.drift, SPEED.fall));
  // Paused, a change is drawn in one long frame, and the jumper stays where it is.
  const held = advance(now, on('dipLeft'), 1, false);
  assert.equal(held.state, now.state, 'paused: the jumper does not move');
  assert.equal(held.shown.look, -1);
  assert.ok(held.shown.turn < -0.99, 'but the body takes the new position');
});

test('the neutral-position button puts the jumper back at the start: a turn in progress does not carry on', () => {
  const turning = { ...fly(on('dipRight', 'legsStretch', 'archFlat'), 2), y: -40 };
  assert.ok(turning.flight.turnRate > 80 && turning.heading > 90 && turning.flight.wobble > 0.9 && turning.x !== 0);
  let state = resetState(turning);
  assert.deepEqual({ ...state, time: 0 }, createState(), 'centered, heading screen-right, flying neutral');
  assert.equal(state.time, turning.time, 'the clock keeps running, so the air does not jump');
  for (let t = 0; t < 1; t += 0.02) state = step(state, NEUTRAL, 0.02, SPEED.drift, SPEED.fall);
  assert.deepEqual([state.x, state.y, state.heading], [0, 0, 0], 'and it stays there');
});

/** Just enough of a page to build the scene without a browser: elements that keep their attributes and children. */
function fakePage() {
  const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  class Element {
    constructor(tag) { Object.assign(this, { tag, attrs: new Map(), children: [], text: '', parent: null }); }
    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    append(...nodes) {
      for (const node of nodes) {
        if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
        node.parent = this;
        this.children.push(node);
      }
    }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
    set textContent(text) { this.text = String(text); }
    get classList() {
      const names = () => (this.attrs.get('class') ?? '').split(' ').filter(Boolean);
      return { toggle: (name, on) => this.attrs.set('class', [...names().filter((n) => n !== name), ...(on ? [name] : [])].join(' ')) };
    }
    get markup() {
      const open = `<${this.tag}${[...this.attrs].map(([name, value]) => ` ${name}="${escape(value).replace(/"/g, '&quot;')}"`).join('')}`;
      return ['path', 'circle'].includes(this.tag) ? `${open}/>` : `${open}>${escape(this.text)}${this.children.map((c) => c.markup).join('')}</${this.tag}>`;
    }
  }
  return { Element, document: { createElementNS: (_, tag) => new Element(tag), createElement: (tag) => new Element(tag) } };
}

test('the picture the page comes with is the one the script draws first, so nothing jumps when it takes over', () => {
  const t = createTranslator(JSON.parse(readFileSync(new URL('../i18n/pt_BR.json', import.meta.url), 'utf8')), 'pt_BR');
  const { Element, document } = fakePage();
  const real = globalThis.document;
  globalThis.document = document;
  try {
    const view = Object.assign(Object.create(FreefallView.prototype), { t, scene: new Element('div') });
    view.buildScene();
    view.draw({ pose: { ...NEUTRAL, look: 0 }, state: createState(), dt: 0 });
    const [live, over] = view.scene.children;
    assert.equal(view.scene.children.length, 2, 'the scene, and over it the layer the 3D jumper passes behind');
    // That layer holds the compass's ring line and label once more, at the same place, and nothing else:
    // no jumper, no air, and no name of its own for a screen reader (the scene under it has the name).
    const place = /<g class="ff-compass" transform="[^"]+">/.exec(live.markup)[0];
    const label = /<text class="ff-compass-label"[^>]*>[^<]+<\/text>/.exec(live.markup)[0];
    assert.equal(over.markup, `<svg viewBox="-200 -130 400 260" class="ff-over" aria-hidden="true">${place}<circle class="ff-compass-ring" r="40"/>${label}</g></svg>`);
    assert.equal(view.dotLayer.children.length, 110, 'the script adds the air');
    view.dotLayer.replaceChildren(); // the air starts with the script: the page's picture has none
    assert.equal(live.markup, sceneMarkup(t));
    // In a turn, too, the live figures are what figureMarkup writes, from the side and from above.
    const facing = { ...createState(), heading: 90 };
    view.draw({ pose: { ...NEUTRAL, look: 0 }, state: facing, dt: 0 });
    const level = view.figure.parts;
    const turning = { ...NEUTRAL, turn: 1, look: 1 };
    view.draw({ pose: turning, state: facing, dt: 0 });
    assert.equal(view.figure.node.markup, figureMarkup('side', 1.9, turning, { heading: 90 }));
    assert.equal(view.topFigure.node.markup, figureMarkup('top', COMPASS.size, turning, { heading: 90 }));
    // And the body stays level: the page adds no roll of its own, only the head and the arms differ.
    const moved = Object.keys(level).filter((name) => JSON.stringify(view.figure.parts[name]) !== JSON.stringify(level[name]));
    assert.deepEqual(moved.sort(), ['forearmL', 'forearmR', 'handL', 'handR', 'upperArmL', 'upperArmR', 'visor']);
    // When only the head turns, the live figure still restacks: looking away, the visor goes under the helmet.
    const side = (drawn) => (drawn.indexOf('ff-visor') > drawn.indexOf('ff-helmet') ? 'over' : 'under');
    for (const look of [0, -1, 0]) {
      view.figure.update({ ...NEUTRAL, look }, { heading: 0 });
      assert.equal(view.figure.node.markup, figureMarkup('side', 1.9, { ...NEUTRAL, look }, { heading: 0 }), `look ${look}`);
      assert.equal(side(view.figure.node.markup), look ? 'under' : 'over');
    }
    // At rest near the heading where the visor changes sides, a rocking body alone would send it
    // under and over on every swing: the live figure keeps it where it was.
    const rocking = { ...NEUTRAL, legs: 1, arms: 1, arch: -1, look: 0 };
    const [kept, plain] = [new Set(), new Set()];
    for (let i = 0; i < 80; i += 1) {
      const lean = { heading: 193, tilt: 6, rock: 9 * Math.sin((i / 20) * 2 * Math.PI) };
      view.figure.update(rocking, lean);
      kept.add(side(view.figure.node.markup));
      plain.add(side(figureMarkup('side', 1.9, rocking, lean)));
    }
    assert.deepEqual([kept.size, plain.size], [1, 2]);
  } finally {
    globalThis.document = real;
  }
  // Texts go into the picture escaped, whatever they hold.
  const odd = sceneMarkup((key) => (key === 'freefall.sceneLabel' ? 'A "b" <c> & d' : 'x < y & z'));
  assert.ok(odd.includes('aria-label="A &quot;b&quot; &lt;c&gt; &amp; d"') && odd.includes('>x &lt; y &amp; z</text>'));
  // The jumper alone, too, in a position with far parts and a changed stacking order.
  const pose = { ...NEUTRAL, legs: 1, turn: -1, look: -1 };
  const frame = { x: 12, y: -30, heading: 200, tilt: 3, rock: -4 };
  assert.match(figureMarkup('side', 1.9, pose, frame), /^<g class="ff-jumper ff-jumper-side" transform="translate\(12\.0 -30\.0\) scale\(1\.9\)">(<(path|circle) class="ff-[a-z]+( is-far)?"[^>]*\/>){18}<\/g>$/);
});

test('figure: box arms sit 30 degrees forward of the shoulders; pulled back, they line up with them', () => {
  const upper = (arms) => {
    const [a, b] = buildModel({ ...NEUTRAL, arms }).upperArmR.points;
    return Math.atan2(b[0] - a[0], b[2] - a[2]) / RAD; // forward angle from the shoulder line
  };
  assert.equal(Math.round(upper(0)), 30);
  assert.equal(Math.round(upper(1)), 0);
  for (const arms of [0, 1]) {
    const [e, h] = buildModel({ ...NEUTRAL, arms }).forearmR.points;
    assert.ok(h[0] - e[0] > 10, `forearms point forward (arms ${arms})`);
  }
});

test('figure: from above, each leg is one straight line, even tucked', () => {
  for (const legs of [-1, 0, 1]) {
    const parts = project({ legs }, { camera: 'top' });
    const [hip, knee] = parts.thighR.points;
    const cross = (p) => (knee.x - hip.x) * (p.y - hip.y) - (knee.y - hip.y) * (p.x - hip.x);
    for (const p of [parts.shinR.points[1], parts.footR.points[1]]) assert.ok(Math.abs(cross(p)) < 1e-6, `legs ${legs}`);
  }
});

test('figure: the top view shows the heading', () => {
  const head = (heading) => project({}, { heading, camera: 'top' }).head.points[0];
  assert.ok(head(0).x > 20);
  assert.ok(head(90).y > 20, 'after a right turn the head points down the compass');
});

test('legs stretched with arms forward slow the fall a little, and more when flat too', () => {
  assert.equal(comboNote(on('legsStretch')), null);
  assert.equal(comboNote(on('legsStretch', 'armsForward')), 'moreArea');
  assert.equal(comboNote(on('legsStretch', 'armsForward', 'archFlat')), 'slowFall');
  assert.equal(comboNote(on('legsStretch', 'armsForward', 'dipLeft')), 'moreArea', 'other buttons may be on');
  const spread = effects(on('legsStretch', 'armsForward')).fallRate;
  assert.ok(spread < 1 && spread > effects(on('legsStretch', 'armsForward', 'archFlat')).fallRate);
});

test('legs stretched with arms forward: neutral, falling as slow as de-arching', () => {
  const pose = on('legsStretch', 'armsForward');
  assert.equal(effects(pose).drift, 0);
  assert.equal(effects(pose).fallRate, effects(on('archFlat')).fallRate);
  assert.deepEqual(describe(pose), { move: 'still', fall: 'slower', turn: null });
  assert.deepEqual(describe(on('legsStretch', 'armsForward', 'dipRight')), { move: 'still', fall: 'slower', turn: 'right' });
});

test('legs tucked with arms pulled back: neutral, falling as fast as arching more', () => {
  const pose = on('legsTuck', 'armsBack');
  assert.equal(effects(pose).drift, 0);
  assert.equal(effects(pose).fallRate, effects(on('archMore')).fallRate);
  assert.deepEqual(describe(pose), { move: 'still', fall: 'faster', turn: null });
});

test('the readout mentions the fall rate whenever it changes, with any movement', () => {
  assert.equal(describe(NEUTRAL).fall, null);
  assert.deepEqual(describe(on('archMore')), { move: 'still', fall: 'faster', turn: null });
  assert.deepEqual(describe(on('archFlat')), { move: 'still', fall: 'slower', turn: null });
  assert.deepEqual(describe(on('legsStretch', 'archMore', 'dipLeft')), { move: 'forward', fall: 'faster', turn: 'left' });
  assert.equal(describe(on('legsStretch')).fall, null, 'drifting alone keeps the normal fall');
});

test('falling faster sinks down the window, falling slower rises, like drifting sideways', () => {
  const flyY = (pose) => {
    let state = createState();
    for (let t = 0; t < 3; t += 0.02) state = step(state, pose, 0.02, 60, 160);
    return state.y;
  };
  assert.equal(Math.round(flyY(NEUTRAL) * 1000), 0, 'neutral stays at the same height');
  assert.ok(flyY(on('archMore')) > 0, 'arching more sinks (y grows downward)');
  assert.ok(flyY(on('archFlat')) < 0, 'de-arching rises');
  assert.ok(flyY(on('legsTuck', 'armsBack')) > 0, 'legs tucked with arms back sinks');
  assert.ok(flyY(on('legsStretch', 'armsForward')) < 0, 'legs stretched with arms forward rises');
  assert.equal(Math.round(flyY(on('legsStretch'))), 0, 'drifting forward alone keeps the height');
  assert.equal(step(createState(), on('archMore'), 0.02, 60).y, 0, 'no up/down movement unless a fall speed is given');
});

test('the air always rises clearly faster than the jumper moves up or down', async () => {
  const { flowShare } = await import('../js/freefall/air.js');
  const slowestShare = flowShare(0.35);
  for (const ids of [['legsStretch', 'armsForward', 'archFlat'], ['legsTuck', 'armsBack', 'archMore'], ['archFlat'], []]) {
    const { fallRate } = effects(on(...ids));
    const slowestDot = airSpeed(fallRate) * slowestShare;
    const body = Math.abs(fallRate - 1) * SPEED.fall;
    assert.ok(slowestDot >= 2 * body, `${ids.join('+') || 'neutral'}: slowest dot ${slowestDot.toFixed(0)} vs body ${body.toFixed(0)}`);
  }
});

test('the air keeps a good speed in the slowest position, and follows the fall rate elsewhere', () => {
  const slowest = effects(on('legsStretch', 'armsForward', 'archFlat')).fallRate;
  assert.equal(slowest, 0.5);
  assert.ok(airSpeed(slowest) >= 1.3 * SPEED.air * slowest, 'at least 30% faster than the fall rate alone would make it');
  for (const ids of [[], ['archFlat'], ['archMore'], ['legsStretch', 'armsForward'], ['legsTuck', 'armsBack', 'archMore']]) {
    const { fallRate } = effects(on(...ids));
    assert.equal(airSpeed(fallRate), SPEED.air * fallRate, `${ids.join('+') || 'neutral'} unchanged`);
  }
});

/** Presses controls one after another, as on the page, and returns what the strip says after each. */
const strip = (...ids) => {
  let [order, pose] = [[], { ...NEUTRAL }];
  return ids.map((id) => {
    const after = toggle(pose, id);
    const change = latestChange(order, pose, after, id);
    [order, pose] = [change.order, after];
    return change.key;
  });
};

test('the strip explains the latest change: the control just turned on, or the combination it completes', () => {
  assert.deepEqual(strip('legsStretch', 'armsForward', 'dipLeft', 'archFlat'), ['explain.legsStretch', 'combos.moreArea', 'explain.dipLeft', 'combos.slowFall']);
  // Its opposite turns a control off: the one just pressed is explained.
  assert.deepEqual(strip('legsStretch', 'legsTuck'), ['explain.legsStretch', 'explain.legsTuck']);
});

test('after a control is turned off, the strip explains what is left: a combination, the latest control on, or neutral', () => {
  assert.deepEqual(strip('legsStretch', 'armsForward', 'dipLeft', 'dipLeft'), ['explain.legsStretch', 'combos.moreArea', 'explain.dipLeft', 'combos.moreArea']);
  assert.deepEqual(strip('archMore', 'dipRight', 'legsTuck', 'legsTuck', 'dipRight', 'archMore'),
    ['explain.archMore', 'explain.dipRight', 'explain.legsTuck', 'explain.dipRight', 'explain.archMore', 'explain.neutral']);
  // A control turned off by its opposite leaves the order too.
  assert.deepEqual(strip('legsStretch', 'archMore', 'legsTuck', 'legsTuck'), ['explain.legsStretch', 'explain.archMore', 'explain.legsTuck', 'explain.archMore']);
});

test('the page: on phones and tablets the strip, stuck with the scene, explains each change; wide screens keep the caption', () => {
  const html = readFileSync(new URL('../freefall.html', import.meta.url), 'utf8');
  const stage = html.slice(html.indexOf('class="ff-stage"'), html.indexOf('class="ff-panel"'));
  assert.match(stage, /<div id="ff-strip" class="ff-strip" aria-live="polite"><p data-i18n="freefall\.explain\.neutral">[^<]+<\/p><\/div>/, 'the strip is in the stage, so it stays on screen with the scene');
  assert.ok(!html.includes('ff-flash'), 'no more notes over the scene');
  const css = readFileSync(new URL('../css/freefall.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(min-width:900px\)\{\.ff-strip\{display:none\}\}/);
  const narrow = css.slice(css.indexOf('@media (max-width:899px){'));
  assert.match(narrow.slice(0, narrow.indexOf('\n}')), /\.ff-caption\{display:none\}/, 'below 900px the caption is left out');
});

test('every control and group has text in every locale', () => {
  for (const locale of ['en_US', 'pt_BR']) {
    const { freefall } = JSON.parse(readFileSync(new URL(`../i18n/${locale}.json`, import.meta.url), 'utf8'));
    for (const { id } of CONTROLS) {
      assert.ok(freefall.controls[id], `${locale}: freefall.controls.${id}`);
      assert.ok(freefall.explain[id], `${locale}: freefall.explain.${id}`);
    }
    for (const group of GROUPS) assert.ok(freefall.groups[group], `${locale}: freefall.groups.${group}`);
    for (const { id } of COMBOS) assert.ok(freefall.combos[id], `${locale}: freefall.combos.${id}`);
    for (const move of ['forward', 'backward', 'still']) assert.ok(freefall.status.move[move], `${locale}: freefall.status.move.${move}`);
    for (const fall of ['faster', 'slower']) assert.ok(freefall.status.fall[fall], `${locale}: freefall.status.fall.${fall}`);
  }
});

