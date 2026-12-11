/**
 * The AAD guide (aad.html): the modes of the two AADs it covers, a model of how each one decides
 * to fire, the activation zone chart, and the switch for the page's units.
 *
 * The modes' numbers are the manuals' own: CYPRES 2 User's Guide (Airtec, 2025), §2.1–2.5, and
 * Vigil Cuatro User's Manual (A.A.D., US v2022.01), §3.3–3.4. The page's modes table writes the
 * same numbers in its texts, and a test checks they match these (tests/aad.test.js).
 */
import { formatQuantity, valuesIn, currentUnits, setUnits, UNITS, metres, metresPerSecond } from './units.js';
import { renderRich } from './view.js';

/** An altitude as a manual gives it, in feet and metres (one value, or a range). */
const altitude = (ft, m) => ({ kind: 'altitude', values: { ft: [].concat(ft), m: [].concat(m) } });
/** A speed in m/s, with the mph the manual gives when it isn't the rounded sum. */
const speed = (ms, mph) => ({ kind: 'speed', values: { ms: [ms], ...(mph ? { mph: [mph] } : {}) } });

/**
 * The modes of each brand, in the same places: for licensed jumpers, students, more advanced
 * students (the M2 only), tandem, and high-performance canopy pilots (`slot`). Each fires below
 * `altitude` when falling faster than `speed`, stops working below `stops`, and only works once
 * the plane has climbed `arms` above where it was switched on.
 * Sources: CYPRES 2 User's Guide (2025) §2.1–2.5 and §8.1; Vigil Cuatro User's Manual (US v2022.01)
 * §3.1 and §3.3–3.4; M2 Multi User Manual (MarS, 2017) §3.2.
 */
export const BRANDS = Object.freeze([
  {
    id: 'cypres',
    name: 'CYPRES 2',
    modes: [
      { id: 'expert', slot: 'licensed', name: 'Expert', altitude: altitude(750, 225), speed: speed(35), stops: altitude(130, 40), arms: altitude(1500, 450) },
      {
        id: 'student',
        slot: 'student',
        name: 'Student',
        // In freefall at 750 ft; slower than freefall (a main that opened badly, a cutaway) at 1,000 ft.
        altitude: altitude(750, 225),
        slower: altitude(1000, 300),
        speed: speed(13),
        // After more than 10 s under a good canopy (3 to 13 m/s) between 2,700 and 1,000 ft, it fires only above 20 m/s.
        canopy: { speed: speed(20), from: altitude(2700, 800), to: altitude(1000, 300), between: [3, 13], seconds: 10 },
        stops: altitude(130, 40),
        arms: altitude(1500, 450),
      },
      { id: 'tandem', slot: 'tandem', name: 'Tandem', altitude: altitude(1900, 580), speed: speed(35), stops: altitude(130, 40), arms: altitude(3000, 900) },
      { id: 'speed', slot: 'canopy', name: 'Speed', altitude: altitude(750, 225), speed: speed(46, 102), stops: altitude(330, 100), arms: altitude(1500, 450) },
    ],
  },
  {
    id: 'vigil',
    name: 'Vigil Cuatro',
    // The Vigil fires at a measured altitude (the top of each range); face to earth its sensor sits in
    // the low pressure behind the body and reads up to 260 ft high, so it fires near the bottom (§3.4).
    modes: [
      { id: 'pro', slot: 'licensed', name: 'Pro', altitude: altitude([840, 1100], [256, 335]), speed: speed(35), stops: altitude(150, 46), arms: altitude(1000, 305) },
      { id: 'student', slot: 'student', name: 'Student', altitude: altitude([1040, 1300], [317, 396]), speed: speed(20), stops: altitude(150, 46), arms: altitude(1000, 305) },
      { id: 'tandem', slot: 'tandem', name: 'Tandem', altitude: altitude([2040, 2300], [622, 701]), speed: speed(35), stops: altitude(150, 46), arms: altitude(1000, 305) },
      { id: 'xtreme', slot: 'canopy', name: 'Xtreme', altitude: altitude([840, 1100], [256, 335]), speed: speed(43), stops: altitude(300, 91), arms: altitude(1000, 305) },
    ],
  },
  {
    id: 'm2',
    name: 'M2 Multi',
    // Its modes are "profiles", chosen in its SETUP menu. Intermediate is for students after their first ten jumps.
    modes: [
      { id: 'professional', slot: 'licensed', name: 'Professional', altitude: altitude(885, 270), speed: speed(35), stops: altitude(330, 100), arms: altitude(1475, 450) },
      { id: 'student', slot: 'student', name: 'Student', altitude: altitude(1100, 330), speed: speed(13), stops: altitude(195, 60), arms: altitude(1475, 450) },
      { id: 'intermediate', slot: 'intermediate', name: 'Intermediate', altitude: altitude(1100, 330), speed: speed(20), stops: altitude(195, 60), arms: altitude(1475, 450) },
      { id: 'tandem', slot: 'tandem', name: 'Tandem', altitude: altitude(2000, 610), speed: speed(35), stops: altitude(330, 100), arms: altitude(2950, 900) },
      { id: 'canopy', slot: 'canopy', name: 'Canopy Piloting', altitude: altitude(885, 270), speed: speed(45), stops: altitude(490, 150), arms: altitude(1475, 450) },
    ],
  },
]);

export const brandById = (id) => BRANDS.find((b) => b.id === id);
const modeOf = (brandId, modeId) => brandById(brandId).modes.find((m) => m.id === modeId);

/** The jumps in the chart. */
export const JUMPS = Object.freeze(['normal', 'noPull', 'partial', 'lowPull', 'swoop']);

/**
 * The model behind the jumps (metres, seconds, m/s). A schematic: freefall face to earth at about
 * 50 m/s (CYPRES §2.4), the AFF pull at 5,500 ft (CBPq AFF handbook), round values for the rest.
 */
export const MODEL = Object.freeze({
  start: 1830, // where the jumps start, about 6,000 ft
  top: 914.4, // the chart's left end, 3,000 ft: where the AADs work, with room to see it
  maxSpeed: 70, // the chart's top, about 250 km/h
  freefall: 50,
  canopy: 5, // under a good main or reserve
  partial: 25, // under a main that opened badly
  swoop: 38, // the deepest point of a hard turn under a small canopy
  pull: 1676, // 5,500 ft
  lowPull: 90, // how far above its activation altitude the low pull starts
  deploy: 2.5, // seconds from the pull to the main starting to open
  reserveDeploy: 1.2, // seconds from the cutter to the reserve starting to open
  inflate: 0.7, // how quickly a canopy slows you (time constant, s)
  turnFrom: 280, // the hard turn, between these heights
  turnTo: 110,
  dive: 1.5, // how quickly the turn speeds you up (time constant, s)
  // From this speed the CYPRES Student counts you as in freefall: its manual says "approx. that of
  // freefall", with no number, and no jump in the chart is between 38 and 50 m/s low enough for it to matter.
  freefallLike: 45,
});

/**
 * The AAD's two checks at one moment, by the manuals' rules: low enough (at or below its activation
 * altitude, and not below where it stops) and fast enough (faster than its activation speed). It
 * fires when both hold. The chart's two lights show these same checks.
 * @param {string} brand 'cypres' or 'vigil'.
 * @param {object} mode One of BRANDS' modes.
 * @param {object} now
 * @param {number} now.h Height above the ground (m).
 * @param {number} now.v Speed of fall (m/s).
 * @param {boolean} now.belly In freefall face to earth (the Vigil then fires near the bottom of its range).
 * @param {boolean} [now.switched] A CYPRES Student that has been under a good canopy long enough (§2.3).
 * @returns {{low: boolean, fast: boolean, top: number, limit: number}} With the activation altitude (m)
 *   and speed (m/s) that apply at that moment.
 */
export function checks(brand, mode, { h, v, belly, switched = false }) {
  const stop = mode.stops.values.m[0];
  if (brand === 'vigil') {
    const top = mode.altitude.values.m[belly ? 0 : 1];
    const limit = mode.speed.values.ms[0];
    return { low: h >= stop && h <= top, fast: v >= limit, top, limit };
  }
  const limit = (switched && mode.canopy ? mode.canopy.speed : mode.speed).values.ms[0];
  // The CYPRES Student fires higher when slower than freefall.
  const top = (mode.slower && v < MODEL.freefallLike ? mode.slower : mode.altitude).values.m[0];
  return { low: h >= stop && h <= top, fast: v > limit, top, limit };
}

/** Would this AAD fire now? Both checks hold (see checks()). */
export function firesNow(brand, mode, now) {
  const { low, fast } = checks(brand, mode, now);
  return low && fast;
}

/**
 * One jump, step by step, as this AAD sees it.
 * @returns {{points: Array<object>, pull: object|null, fired: object|null, switched: object|null}}
 *   The jump from about 6,000 ft to the ground, each step {t, h, v, belly, switched, phase} (seconds,
 *   metres, m/s; phase names what the jumper is doing, for the chart's labels), and the moments
 *   the main was pulled, the AAD fired, and a CYPRES Student started to fire only above 20 m/s.
 */
export function simulate(jump, brandId, modeId, dt = 0.02) {
  const mode = modeOf(brandId, modeId);
  const pullAt = jump === 'lowPull' ? mode.altitude.values.m[0] + MODEL.lowPull : MODEL.pull;
  let h = MODEL.start;
  let v = jump === 'swoop' ? MODEL.canopy : MODEL.freefall;
  let t = 0;
  // freefall → deploying → opening; the swoop starts under canopy, turns, and recovers.
  let phase = jump === 'swoop' ? 'canopy' : 'freefall';
  let since = 0;
  let underCanopy = 0;
  let pull = null;
  let fired = null;
  let switched = null;
  let reserveAt = Infinity;
  const points = [{ t, h, v, belly: phase === 'freefall', switched: false, phase: PHASE[phase] }];
  const approach = (target, tau) => target + (v - target) * Math.exp(-dt / tau);

  while (h > 0) {
    t += dt;
    since += dt;
    if (phase === 'freefall' && jump !== 'noPull' && h <= pullAt) [phase, since, pull] = ['deploying', 0, { t, h, v }];
    if (phase === 'deploying' && since >= MODEL.deploy) [phase, since] = ['opening', 0];
    if (phase === 'canopy' && jump === 'swoop' && h <= MODEL.turnFrom) [phase, since] = ['turn', 0];
    if (phase === 'turn' && h <= MODEL.turnTo) [phase, since] = ['recover', 0];

    if (t >= reserveAt) v = approach(MODEL.canopy, MODEL.inflate);
    else if (phase === 'opening') v = approach(jump === 'partial' ? MODEL.partial : MODEL.canopy, MODEL.inflate);
    else if (phase === 'turn') v = approach(MODEL.swoop, MODEL.dive);
    else if (phase === 'recover') v = approach(MODEL.canopy, 1);
    h = Math.max(h - v * dt, 0);

    const belly = phase === 'freefall' || phase === 'deploying';
    if (mode.canopy && !belly && !fired && !switched) {
      const [slow, fast] = mode.canopy.between;
      const inWindow = h <= mode.canopy.from.values.m[0] && h >= mode.canopy.to.values.m[0];
      underCanopy = inWindow && v > slow && v < fast ? underCanopy + dt : 0;
      if (underCanopy > mode.canopy.seconds) switched = { t, h, v };
    }
    if (!fired && h > 0 && firesNow(brandId, mode, { h, v, belly, switched: Boolean(switched) })) {
      fired = { t, h, v, belly, switched: Boolean(switched) };
      reserveAt = t + MODEL.reserveDeploy;
    }
    // After the AAD fires: the reserve alone, or the reserve with the main (two canopies out).
    const named = t >= reserveAt ? (jump === 'noPull' ? 'reserve' : 'twoCanopies')
      : phase === 'opening' && jump === 'partial' ? 'partial' : PHASE[phase];
    points.push({ t, h, v, belly, switched: Boolean(switched), phase: named });
  }
  return { points, pull, fired, switched };
}

/** What the jumper is doing in each step of the model, as the chart names it (aad.chart.phases). */
const PHASE = Object.freeze({ freefall: 'freefall', deploying: 'freefall', opening: 'canopy', canopy: 'canopy', turn: 'turn', recover: 'turn' });

/**
 * The moment that decides the jump: where the AAD fired, or, when it didn't, the moment it came
 * closest (low enough to fire, and falling fastest for its activation speed). Null if the jump was
 * never low enough. The chart's lights stop there.
 */
export function decisiveMoment(sim, brandId, modeId) {
  if (sim.fired) return { ...sim.fired, kind: 'fired' };
  const mode = modeOf(brandId, modeId);
  let best = null;
  for (const p of sim.points) {
    const c = checks(brandId, mode, p);
    if (!c.low) continue;
    const share = p.v / c.limit;
    if (!best || share > best.share + 1e-9) best = { ...p, share };
  }
  return best && { ...best, kind: 'closest' };
}

/** The speed the outcome talks about: the jump's own, not the one at the moment it fired. */
const JUMP_SPEED = Object.freeze({ normal: MODEL.canopy, noPull: MODEL.freefall, partial: MODEL.partial, lowPull: MODEL.freefall, swoop: MODEL.swoop });

/** A quantity written as in the texts ({{750 ft|225 m}}), so renderRich() shows it and a change of units rewrites it. */
export function token({ kind, values }) {
  const written = { ft: 'ft', m: 'm', kmh: 'km/h', mph: 'mph', ms: 'm/s' };
  const parts = UNITS[kind].filter((u) => values[u]).map((u) => `${values[u].map((n) => Math.round(n * 10) / 10).join('-')} ${written[u]}`);
  return `{{${parts.join('|')}}}`;
}

/** A height in the model, as the manual says it when it is one of the mode's own altitudes (225 m → 750 ft, not 740). */
function statedAltitude(h, mode) {
  const stated = [mode.altitude, mode.slower].filter(Boolean).flatMap((a) => a.values.m.map((m, i) => altitude(a.values.ft[i], m)));
  return stated.find((a) => Math.abs(a.values.m[0] - h) < 3) ?? metres(Math.round(h));
}

/**
 * What happened in this jump: the key of its text under aad.chart.outcome, the values the text
 * needs (as quantities, see token()), and the notes to add (also under aad.chart.outcome).
 */
export function outcome(jump, brandId, modeId, result = simulate(jump, brandId, modeId)) {
  const mode = modeOf(brandId, modeId);
  const params = {
    mode: mode.name,
    speed: token(speed(JUMP_SPEED[jump])),
    limit: token(result.switched ? mode.canopy.speed : mode.speed),
  };
  if (result.pull) params.pull = token(metres(Math.round(result.pull.h)));
  if (result.fired) params.altitude = token(statedAltitude(result.fired.h, mode));
  const notes = [];
  if (brandId === 'vigil' && result.fired && Math.abs(result.fired.h - mode.altitude.values.m[0]) < 3) {
    notes.push(['vigilBelly', { high: token(altitude(mode.altitude.values.ft[1], mode.altitude.values.m[1])) }]);
  }
  if (result.switched) {
    notes.push(['studentSwitch', { from: token(mode.canopy.from), to: token(mode.canopy.to), limit: token(mode.canopy.speed) }]);
  }
  return { key: `${result.fired ? 'fired' : 'notFired'}.${jump}`, params, notes };
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The axes' round values in each unit, and that unit in metres or m/s (how the chart draws them). */
const TICKS = Object.freeze({
  ft: { step: 500, size: 0.3048 },
  m: { step: 100, size: 1 },
  kmh: { step: 50, size: 1 / 3.6 },
  mph: { step: 25, size: 1609.344 / 3600 },
  ms: { step: 10, size: 1 },
});

/**
 * The chart's frame for a width (px): altitude across, from 3,000 ft on the left to the ground on
 * the right, so a jump runs left to right like a timeline; speed of fall up the side, so the line
 * drops when you slow down. Drawn at the size it shows, so its text never shrinks on a phone.
 */
export function chartFrame(width) {
  const narrow = width < 480;
  const height = Math.round(Math.min(Math.max(width * 0.62, 300), 400));
  const box = { left: narrow ? 40 : 48, right: width - (narrow ? 14 : 20), top: 30, bottom: height - 48 };
  const x = (h) => box.left + (1 - h / MODEL.top) * (box.right - box.left);
  const y = (v) => box.bottom - (v / MODEL.maxSpeed) * (box.bottom - box.top);
  return { width, height, box, x, y };
}

/** Spread labels (along `key`, 'y' or 'x') so none sits closer than `gap` px to the next. */
export function spreadLabels(labels, gap = 13, key = 'y') {
  const sorted = [...labels].sort((a, b) => a[key] - b[key]);
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 1; i < sorted.length; i += 1) {
      const overlap = gap - (sorted[i][key] - sorted[i - 1][key]);
      if (overlap > 0) {
        sorted[i - 1][key] -= overlap / 2;
        sorted[i][key] += overlap / 2;
      }
    }
  }
  return sorted;
}

/** Where a stretch of the jump gets its name: once the speed has settled after an opening (below these, m/s). */
const SETTLED = Object.freeze({ canopy: MODEL.canopy + 2, reserve: MODEL.canopy + 2, twoCanopies: MODEL.canopy + 2, partial: MODEL.partial + 1 });

/**
 * Wires the chart: the brand, mode and jump buttons, the drawing, the two checks (low enough, fast
 * enough) lit as the jump goes, its replay, and the outcome in words.
 * @param {HTMLElement} root The empty [data-aad-chart].
 * @param {Function} t Translator from createTranslator().
 */
export function mountChart(root, t) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const state = { brand: 'cypres', slot: 'licensed', jump: 'noPull' };
  const controls = el('div', 'aad-controls');
  const drawing = el('div', 'aad-plot');
  const legend = el('ul', 'aad-legend');

  // The rule, as two lights: both lit, it fires. Live as the jump goes, then they stay on the
  // moment that decided it (where it fired, or the closest it came).
  const rule = el('div', 'aad-rule');
  const head = el('div', 'aad-rule-head');
  const when = el('p', 'aad-rule-when');
  const replay = el('button', 'aad-replay', t('aad.chart.replay'));
  replay.type = 'button';
  head.append(when, replay);
  const lamp = () => {
    const box = el('div', 'aad-check');
    const light = el('span', 'aad-lamp');
    light.setAttribute('aria-hidden', 'true');
    const text = el('span', 'aad-check-text');
    const name = el('span', 'aad-check-name');
    const now = el('span', 'aad-check-now');
    const answer = el('span', 'sr');
    text.append(name, now, answer);
    box.append(light, text);
    return { box, name, now, answer };
  };
  const low = lamp();
  const fast = lamp();
  const lamps = el('div', 'aad-rule-checks');
  lamps.append(low.box, el('span', 'aad-rule-and', t('aad.chart.rule.and')), fast.box);
  const verdict = el('p', 'aad-verdict');
  rule.append(head, lamps, verdict);
  const result = el('div', 'aad-outcome');
  result.setAttribute('aria-live', 'polite');
  root.replaceChildren(controls, drawing, legend, rule, result);

  /** A row of buttons for one choice; the pressed one is the current value. */
  const choice = (name, options, current, onPick) => {
    const box = el('div', 'aad-choice');
    const label = el('span', 'aad-choice-label', t(`aad.chart.${name}`));
    label.id = `aad-chart-${name}`;
    const row = el('div', 'aad-segments');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-labelledby', label.id);
    for (const [value, text] of options) {
      const button = el('button', 'aad-segment', text);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(value === current));
      button.addEventListener('click', () => onPick(value));
      row.append(button);
    }
    box.append(label, row);
    return box;
  };
  const pick = (changes) => {
    Object.assign(state, changes);
    build();
    play();
  };

  let run = null; // the jump on the chart: its path in px, and the parts that change along it
  let animation = null;
  const stop = () => {
    if (animation) cancelAnimationFrame(animation);
    animation = null;
  };

  function build() {
    stop();
    const brand = brandById(state.brand);
    // The same place in the new brand (an M2 Intermediate becomes a Student elsewhere).
    const mode = brand.modes.find((m) => m.slot === state.slot) ?? brand.modes.find((m) => m.slot === 'student');
    controls.replaceChildren(
      choice('brand', BRANDS.map((b) => [b.id, b.name]), state.brand, (id) => pick({ brand: id })),
      choice('mode', brand.modes.map((m) => [m.slot, m.name]), mode.slot, (slot) => pick({ slot })),
      choice('jump', JUMPS.map((j) => [j, t(`aad.chart.jumps.${j}`)]), state.jump, (j) => pick({ jump: j })),
    );

    const units = currentUnits();
    const number = new Intl.NumberFormat(t('meta.lang'));
    const f = chartFrame(Math.max(Math.floor(drawing.clientWidth), 280));
    const { box, x, y } = f;
    const sim = simulate(state.jump, state.brand, mode.id);
    const plot = svg('svg', { viewBox: `0 0 ${f.width} ${f.height}`, width: f.width, height: f.height, role: 'img', 'aria-labelledby': 'aad-chart-title' });
    const title = svg('title', { id: 'aad-chart-title' });
    const defs = svg('defs');
    // Hatching for an edge that moves: the Vigil's range, the CYPRES Student's slower case.
    const hatch = svg('pattern', { id: 'aad-hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    hatch.append(svg('rect', { class: 'aad-hatch-bg', width: 7, height: 7 }), svg('line', { class: 'aad-hatch-line', x1: 1, y1: 0, x2: 1, y2: 7 }));
    defs.append(hatch);
    plot.append(title, defs, svg('rect', { class: 'aad-plot-bg', x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top }));

    // Where it fires, a box in the top right: low enough (from its activation altitude down to where
    // it stops) and fast enough (from its activation speed up).
    const area = (high, lowest, slow, quick, cls) => svg('rect', { class: cls, x: x(high), y: y(quick), width: x(lowest) - x(high), height: y(slow) - y(quick) });
    const zone = svg('g');
    const stopAt = mode.stops.values.m[0];
    const fireAt = mode.altitude.values.m[0];
    const fireSpeed = mode.speed.values.ms[0];
    const altText = (q, i = 0) => number.format(valuesIn(q, units.altitude)[i]);
    const xMarks = [{ h: fireAt, text: altText(mode.altitude) }];
    const yMarks = [{ v: fireSpeed, text: number.format(valuesIn(mode.speed, units.speed)[0]) }];
    let strip = null;
    zone.append(area(fireAt, stopAt, fireSpeed, MODEL.maxSpeed, 'aad-zone'));
    if (state.brand === 'vigil') {
      zone.append(area(mode.altitude.values.m[1], fireAt, fireSpeed, MODEL.maxSpeed, 'aad-zone-band'));
      xMarks.push({ h: mode.altitude.values.m[1], text: altText(mode.altitude, 1) });
    }
    if (mode.slower) {
      // Slower than freefall it fires higher: hatched, fading out toward freefall speed, where the manual draws no line.
      const higher = mode.slower.values.m[0];
      const gradient = svg('linearGradient', { id: 'aad-fade', x1: 0, y1: 1, x2: 0, y2: 0 });
      gradient.append(svg('stop', { offset: 0, 'stop-color': '#fff' }), svg('stop', { offset: 0.55, 'stop-color': '#fff' }), svg('stop', { offset: 1, 'stop-color': '#000' }));
      const mask = svg('mask', { id: 'aad-fade-mask' });
      const shape = area(higher, fireAt, fireSpeed, MODEL.freefall, '');
      shape.setAttribute('fill', 'url(#aad-fade)');
      mask.append(shape);
      defs.append(gradient, mask);
      const band = area(higher, fireAt, fireSpeed, MODEL.freefall, 'aad-zone-band');
      band.setAttribute('mask', 'url(#aad-fade-mask)');
      zone.append(band);
      // After 10 s under a good canopy it fires only above 20 m/s: the strip under that switches off.
      const after = mode.canopy.speed.values.ms[0];
      strip = area(higher, stopAt, fireSpeed, after, 'aad-zone-off');
      zone.append(strip);
      xMarks.push({ h: higher, text: altText(mode.slower) });
      yMarks.push({ v: after, text: number.format(valuesIn(mode.canopy.speed, units.speed)[0]) });
    }
    // Its name at the top of the box, when the box is wide enough for it.
    const [boxLeft, boxRight] = [x(fireAt), x(stopAt)];
    if (boxRight - boxLeft >= 72) zone.append(svg('text', { class: 'aad-zone-text', x: (boxLeft + boxRight) / 2, y: box.top + 17, 'text-anchor': 'middle' }, t('aad.chart.fires')));

    // The grid in round values of the reader's units (every other one when they'd crowd), leaving
    // out a value too close to a threshold's own label. The ground is named, not numbered.
    const grid = svg('g', { class: 'aad-grid' });
    const ticks = svg('g', { class: 'aad-ticks' });
    for (const mark of xMarks) mark.x = x(mark.h);
    for (const mark of yMarks) mark.y = y(mark.v) + 4;
    const along = TICKS[units.altitude];
    const every = x(0) - x(along.step * along.size) < 52 ? 2 : 1;
    for (let i = 0; i * along.step * along.size <= MODEL.top + 1; i += 1) {
      const at = x(i * along.step * along.size);
      grid.append(svg('line', { x1: at, x2: at, y1: box.top, y2: box.bottom }));
      if (i % every || xMarks.some((m) => Math.abs(m.x - at) < 42)) continue;
      ticks.append(svg('text', { x: at, y: box.bottom + 17, 'text-anchor': i ? 'middle' : 'end' }, i ? number.format(i * along.step) : t('aad.chart.ground')));
    }
    const across = TICKS[units.speed];
    for (let value = 0; value * across.size <= MODEL.maxSpeed + 0.01; value += across.step) {
      const at = y(value * across.size);
      grid.append(svg('line', { x1: box.left, x2: box.right, y1: at, y2: at }));
      if (yMarks.some((m) => Math.abs(m.y - 4 - at) < 13)) continue;
      ticks.append(svg('text', { x: box.left - 6, y: at + 4, 'text-anchor': 'end' }, number.format(value)));
    }
    // The thresholds in the alarm color, each with a dashed line to the box.
    const leftmost = Math.min(...xMarks.map((m) => m.x));
    for (const mark of spreadLabels(xMarks, 34, 'x')) {
      grid.append(svg('line', { class: 'aad-guide', x1: x(mark.h), x2: x(mark.h), y1: box.bottom, y2: y(fireSpeed) }));
      ticks.append(svg('text', { class: 'aad-tick-fire', x: mark.x, y: box.bottom + 17, 'text-anchor': 'middle' }, mark.text));
    }
    for (const mark of spreadLabels(yMarks)) {
      grid.append(svg('line', { class: 'aad-guide', x1: box.left, x2: leftmost, y1: y(mark.v), y2: y(mark.v) }));
      ticks.append(svg('text', { class: 'aad-tick-fire', x: box.left - 6, y: mark.y, 'text-anchor': 'end' }, mark.text));
    }
    plot.append(grid, zone, ticks);

    // Axis names with their units.
    plot.append(
      svg('text', { class: 'aad-axis', x: 4, y: box.top - 14 }, t('aad.chart.axisSpeed', { unit: t(`units.${units.speed}`) })),
      svg('text', { class: 'aad-axis', x: box.left, y: f.height - 8 }, t('aad.chart.axisAltitude', { unit: t(`units.${units.altitude}`) })),
    );

    // The jump: the whole path faint, the part already flown dark, the jumper on it. Only what is
    // below the chart's 3,000 ft, and no two points closer than 1.5 px (a jump has thousands of steps).
    const path = [];
    for (const p of sim.points) {
      if (p.h > MODEL.top) continue;
      const [px, py] = [x(p.h), y(p.v)];
      const last = path.at(-1);
      const step = last ? Math.hypot(px - last.x, py - last.y) : 0;
      if (!last || step >= 1.5 || p === sim.points.at(-1)) path.push({ x: px, y: py, p, at: last ? last.at + step : 0 });
    }
    const total = path.at(-1).at || 1;
    const d = `M${path.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L')}`;
    const flown = svg('path', { class: 'aad-path', d, 'stroke-dasharray': `${total} ${total}` });
    plot.append(svg('path', { class: 'aad-path-ahead', d }), flown);
    const placeOf = (moment) => (path.find((q) => q.p.t >= moment.t) ?? path.at(-1)).at;

    // Where the main was pulled, and where the jump was decided: where it fired, or came closest.
    const marks = svg('g');
    const taken = []; // the markers' labels, as boxes, so the names along the line keep clear of them
    const room = (cx, baseline, text, size = 7.4) => {
      const w = text.length * size;
      taken.push({ left: cx - w / 2, right: cx + w / 2, top: baseline - 12, bottom: baseline + 3 });
    };
    if (sim.pull && sim.pull.h <= MODEL.top) {
      const [px, py] = [x(sim.pull.h), y(sim.pull.v)];
      // Under the line: above it, close by, goes where it fires.
      marks.append(svg('circle', { class: 'aad-pull', cx: px, cy: py, r: 4 }), svg('text', { class: 'aad-mark-text', x: px, y: py + 20, 'text-anchor': 'middle' }, t('aad.chart.pull')));
      room(px, py + 20, t('aad.chart.pull'));
    }
    const decisive = decisiveMoment(sim, state.brand, mode.id);
    let fire = null;
    let closest = null;
    if (decisive?.kind === 'fired') {
      const [px, py] = [x(decisive.h), y(decisive.v)];
      const star = Array.from({ length: 16 }, (_, k) => {
        const r = k % 2 ? 4 : 10;
        const a = (Math.PI * k) / 8;
        return `${(px + r * Math.sin(a)).toFixed(1)} ${(py - r * Math.cos(a)).toFixed(1)}`;
      });
      fire = svg('g', { class: 'aad-fire' });
      fire.append(svg('path', { class: 'aad-fire-star', d: `M${star.join('L')}Z` }), svg('text', { class: 'aad-fire-text', x: px, y: py - 14, 'text-anchor': 'middle' }, t('aad.chart.fired')));
      marks.append(fire);
      room(px, py - 14, t('aad.chart.fired'));
    } else if (decisive) {
      const [px, py] = [x(decisive.h), y(decisive.v)];
      closest = svg('g', { class: 'aad-closest' });
      closest.append(svg('circle', { class: 'aad-closest-ring', cx: px, cy: py, r: 8 }), svg('text', { class: 'aad-closest-text', x: px, y: py - 13, 'text-anchor': 'middle' }, t('aad.chart.closest')));
      marks.append(closest);
      room(px, py - 13, t('aad.chart.closest'));
    }

    // What the jumper is doing, named along the line: a little past where the speed settles, or
    // beside the turn's climb. A name that would run into a marker's label, or across the line, goes under it.
    const names = svg('g', { class: 'aad-phases' });
    const clash = (left, right, baseline) => taken.some((b) => left < b.right && right > b.left && baseline - 11 < b.bottom && baseline + 2 > b.top);
    for (let i = 0; i < path.length;) {
      let j = i;
      while (j + 1 < path.length && path[j + 1].p.phase === path[i].p.phase) j += 1;
      const stretch = path.slice(i, j + 1);
      const key = stretch[0].p.phase;
      const length = stretch.at(-1).at - stretch[0].at;
      const text = t(`aad.chart.phases.${key}`);
      const width = text.length * 6.6;
      let spot = null;
      if (key === 'turn' && length > 20) {
        // Beside the climb, half way up: the top of the turn is where "fired" or "closest" goes.
        const peak = stretch.reduce((a, b) => (b.p.v > a.p.v ? b : a));
        const half = stretch.find((q) => q.p.v >= peak.p.v / 2) ?? peak;
        spot = { x: half.x - 7, y: half.y + 4, anchor: 'end' };
      } else if (key !== 'turn' && length > 60) {
        const settled = SETTLED[key] ? stretch.find((q) => q.p.v <= SETTLED[key]) : stretch[0];
        const after = settled && (stretch.find((q) => q.at >= settled.at + 12) ?? settled);
        if (after) {
          const fits = after.x + 4 + width <= box.right;
          // No room after the bend: at the right edge, under the line, where the line isn't.
          spot = fits ? { x: after.x + 4, y: after.y - 9, anchor: 'start' } : { x: box.right - 4, y: after.y + 15, anchor: 'end' };
          const left = spot.anchor === 'start' ? spot.x : spot.x - width;
          if (fits && clash(left, left + width, spot.y)) spot.y = after.y + 18;
        }
      }
      if (spot) names.append(svg('text', { class: 'aad-phase', x: spot.x, y: spot.y, 'text-anchor': spot.anchor }, text));
      i = j + 1;
    }
    plot.append(names, marks);

    const dot = svg('circle', { class: 'aad-dot', r: 6 });
    plot.append(dot);
    drawing.replaceChildren(plot);
    run = {
      mode, units, path, total, flown, dot, fire, closest, strip, decisive,
      fireAt: sim.fired ? placeOf(sim.fired) : Infinity,
      switchAt: sim.switched ? placeOf(sim.switched) : Infinity,
      decisiveAt: decisive ? placeOf(decisive) : Infinity,
    };

    // The legend, the first light's name, and the outcome in words.
    const keys = [['aad-key-zone', 'zone']];
    if (state.brand === 'vigil') keys.push(['aad-key-band', 'band']);
    if (mode.slower) keys.push(['aad-key-band', 'slower']);
    keys.push(['aad-key-path', 'path']);
    legend.replaceChildren(...keys.map(([cls, key]) => {
      const item = el('li');
      item.append(el('span', `aad-key ${cls}`), document.createTextNode(t(`aad.chart.legend.${key}`)));
      return item;
    }));
    low.name.textContent = mode.slower
      ? t('aad.chart.rule.belowSlower', { altitude: formatQuantity(mode.altitude, units, t), slower: formatQuantity(mode.slower, units, t) })
      : t('aad.chart.rule.below', { altitude: formatQuantity(mode.altitude, units, t) });

    const happened = outcome(state.jump, state.brand, mode.id, sim);
    const text = el('p');
    renderRich(text, t(`aad.chart.outcome.${happened.key}`, happened.params), t);
    const notes = happened.notes.map(([key, params]) => {
      const note = el('p', 'aad-outcome-note');
      renderRich(note, t(`aad.chart.outcome.${key}`, params), t);
      return note;
    });
    result.replaceChildren(text, ...notes);
    title.textContent = t('aad.chart.alt', { brand: brand.name, mode: mode.name, jump: t(`aad.chart.jumps.${state.jump}`), verdict: t(`aad.chart.verdict.${sim.fired ? 'fired' : 'notFired'}`) });
    show(1);
  }

  /** One light: lit or not, the value now, and the answer for screen readers. */
  const setLamp = (parts, on, value) => {
    parts.box.classList.toggle('is-on', on);
    if (parts.now.textContent !== value) parts.now.textContent = value;
    parts.answer.textContent = t(on ? 'aad.chart.rule.yes' : 'aad.chart.rule.no');
  };

  /** The two lights for one moment of the jump. */
  function light(moment, caption) {
    const { mode, units } = run;
    const c = checks(state.brand, mode, moment);
    when.textContent = t(`aad.chart.rule.${caption}`);
    fast.name.textContent = t('aad.chart.rule.faster', { speed: formatQuantity(moment.switched && mode.canopy ? mode.canopy.speed : mode.speed, units, t) });
    const height = caption === 'now' ? metres(Math.round(moment.h)) : statedAltitude(moment.h, mode);
    setLamp(low, c.low, formatQuantity(height, units, t));
    setLamp(fast, c.fast, formatQuantity(metresPerSecond(Math.round(moment.v * 10) / 10), units, t));
  }

  /** The jump drawn up to a point of its path (0 to 1). */
  function show(progress) {
    const at = progress * run.total;
    run.flown.setAttribute('stroke-dashoffset', String(run.total - at));
    const i = Math.max(run.path.findIndex((q) => q.at >= at), 1);
    const [a, b] = [run.path[i - 1], run.path[i] ?? run.path[i - 1]];
    const k = b.at > a.at ? Math.min(Math.max((at - a.at) / (b.at - a.at), 0), 1) : 1;
    run.dot.setAttribute('cx', (a.x + (b.x - a.x) * k).toFixed(1));
    run.dot.setAttribute('cy', (a.y + (b.y - a.y) * k).toFixed(1));
    const decided = at >= run.decisiveAt;
    run.fire?.classList.toggle('is-shown', decided);
    run.closest?.classList.toggle('is-shown', decided);
    run.strip?.classList.toggle('is-switched', at >= run.switchAt);
    // Live until the moment that decides the jump; then the lights stay on that moment.
    if (decided) light(run.decisive, run.decisive.kind);
    else light(b.p, 'now');
    const fired = at >= run.fireAt;
    verdict.textContent = t(`aad.chart.verdict.${fired ? 'fired' : decided ? 'notFired' : 'notYet'}`);
    verdict.className = `aad-verdict${fired ? ' is-fired' : ''}`;
  }

  /** Fly the jump along its path, about 150 px a second, stopping a moment where it is decided. */
  function play() {
    stop();
    if (reduced.matches) {
      show(1);
      return;
    }
    const duration = Math.min(Math.max(run.total / 150, 2.5), 5.5) * 1000;
    const holdAt = (Math.min(run.decisiveAt, run.total) / run.total) * duration;
    const hold = 900;
    let start = null;
    const step = (now) => {
      start ??= now;
      const elapsed = now - start;
      const time = elapsed < holdAt ? elapsed : Math.max(elapsed - hold, holdAt);
      const progress = Math.min(time / duration, 1);
      show(progress);
      animation = progress < 1 ? requestAnimationFrame(step) : null;
    };
    show(0);
    animation = requestAnimationFrame(step);
  }

  replay.addEventListener('click', play);
  document.addEventListener('qp:units', build);
  build();
  // A new width (a phone turned, a window resized): drawn again at that width.
  let width = drawing.clientWidth;
  new ResizeObserver(() => {
    if (Math.abs(drawing.clientWidth - width) < 2) return;
    width = drawing.clientWidth;
    build();
  }).observe(drawing);

  // The first time the chart is on screen, its jump flies once.
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    play();
  }, { threshold: 0.6 });
  seen.observe(drawing);
}

/**
 * The units switch: altitudes in feet or metres, speeds in km/h, mph or m/s. Every switch on the
 * page shows the same choice, and a change rewrites every quantity on the page (units.js).
 * @param {HTMLElement} root An empty [data-units-switch="<an id for its labels>"].
 */
export function mountUnitsSwitch(root, t) {
  root.replaceChildren(...Object.entries(UNITS).map(([kind, units]) => {
    const box = el('div', 'aad-choice');
    const label = el('span', 'aad-choice-label', t(`aad.units.${kind}`));
    label.id = `${root.dataset.unitsSwitch}-${kind}`;
    const row = el('div', 'aad-segments');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-labelledby', label.id);
    for (const unit of units) {
      const button = el('button', 'aad-segment', t(`aad.units.names.${unit}`));
      button.type = 'button';
      Object.assign(button.dataset, { kind, unit });
      button.addEventListener('click', () => setUnits({ [kind]: unit }, t));
      row.append(button);
    }
    box.append(label, row);
    return box;
  }));
  const mark = () => {
    const units = currentUnits();
    for (const button of root.querySelectorAll('[data-unit]')) button.setAttribute('aria-pressed', String(units[button.dataset.kind] === button.dataset.unit));
  };
  document.addEventListener('qp:units', mark);
  mark();
}

/** Everything on the AAD guide that needs its script: the units switches and the chart. */
export function mountAadGuide(doc, t) {
  for (const root of doc.querySelectorAll('[data-units-switch]')) mountUnitsSwitch(root, t);
  const chart = doc.querySelector('[data-aad-chart]');
  if (chart) mountChart(chart, t);
}
