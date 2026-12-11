/**
 * The RSL guide (rsl-skyhook.html): its cutaway, step by step ("Veja a desconexão"), for four rigs
 * (no RSL, an RSL, an RSL with a Collins lanyard, a Skyhook) in three situations, and the two
 * cutaways side by side (an RSL alone and a Skyhook). The drawings are js/rsl-scene.js's.
 *
 * What happens, step by step, follows the sources the page lists:
 * - the RSL pulls the reserve pin when its riser leaves (USPA SIM 4-3 F; CBPq AFF handbook p. 18);
 * - the cutaway cable on the RSL side is longer, so the other riser lets go first (FAA Parachute
 *   Rigger Handbook p. 2-24; USPA 2019 and 2024 fatality summaries);
 * - if the RSL riser lets go alone, an RSL opens the reserve with the main still on the other riser,
 *   and the Collins lanyard frees that riser first (FAA p. 2-24; Relative Workshop PSB 031898; UPT);
 * - the Skyhook: the bag out at 0.2 s, line stretch at 0.4 s, the reserve out at 0.5 s; in a total
 *   malfunction the bridle frees itself after the pilot chute travels 5 ft (UPT);
 * - in a total malfunction the risers have nowhere to go, so the RSL pulls nothing.
 * The times shown are only UPT's; the other steps have no measured times.
 */
import { frame } from './rsl-scene.js';
import { renderRich } from './view.js';

/** The rigs, each adding a piece to the one before: the RSL, the Collins lanyard, the Skyhook (a MARD). */
export const GEAR = Object.freeze(['none', 'rsl', 'collins', 'skyhook']);
export const HAS = Object.freeze({
  none: Object.freeze({ rsl: false, collins: false, skyhook: false }),
  rsl: Object.freeze({ rsl: true, collins: false, skyhook: false }),
  collins: Object.freeze({ rsl: true, collins: true, skyhook: false }),
  skyhook: Object.freeze({ rsl: true, collins: true, skyhook: true }),
});

/** The situations: a normal cutaway, the RSL riser letting go alone, a total malfunction. */
export const SITUATIONS = Object.freeze(['normal', 'oneRiser', 'total']);

/**
 * The moments of the cutaways, as the scene draws them (see frame() in rsl-scene.js). Each step of
 * a cutaway is one of these, with its caption (rsl.lab.steps.<name>).
 */
const MOMENTS = Object.freeze({
  // The main has malfunctioned: you pull the cutaway handle.
  malfunction: { main: 'malfunction', handle: 'cutaway' },
  // The left riser lets go first (its cable is shorter); the RSL's riser a moment later.
  leftFirst: { main: 'leftFirst' },
  // No RSL: the main goes, and nothing touches the reserve.
  noRslGone: { main: 'leaving' },
  freefallPull: { main: 'gone', freefall: true, handle: 'reserve' },
  pinByHandle: { main: 'gone', pin: 'out', reserve: 'pcOut', freefall: true, handle: 'reserve' },
  // An RSL: the main goes and pulls the pin.
  rslPin: { main: 'leaving', rsl: 'taut', pin: 'out', reserve: 'opening' },
  pcJumps: { main: 'away', rsl: 'taut', pin: 'out', reserve: 'pcOut', freefall: true },
  pcLines: { main: 'gone', pin: 'out', reserve: 'lines' },
  pcLinesPlain: { main: 'gone', pin: 'out', reserve: 'lines' },
  pcOpening: { main: 'gone', pin: 'out', reserve: 'inflating' },
  openPull: { main: 'gone', pin: 'out', reserve: 'open', handle: 'reserve' },
  open: { main: 'gone', pin: 'out', reserve: 'open' },
  // A Skyhook: the main pulls the pin, then the bag, through the hook.
  skyhookPin: { main: 'leaving', rsl: 'taut', pin: 'out', reserve: 'opening', pulledBy: 'main' },
  skyhookBag: { main: 'pulling', rsl: 'taut', pin: 'out', reserve: 'bagOut', pulledBy: 'main', time: 't02' },
  skyhookLines: { main: 'away', rsl: 'taut', pin: 'out', reserve: 'lines', pulledBy: 'main', time: 't04' },
  skyhookOut: { main: 'gone', pin: 'out', reserve: 'inflating', pulledBy: 'main', time: 't05' },
  skyhookOpen: { main: 'gone', pin: 'out', reserve: 'open', pulledBy: 'main', handle: 'reserve' },
  // The RSL's riser lets go alone (it broke, or released early).
  oneRiser: { main: 'oneRiser', rsl: 'taut' },
  oneRiserNone: { main: 'leaving', handle: 'cutaway' },
  oneRiserRslPin: { main: 'oneRiser', rsl: 'taut', pin: 'out', reserve: 'opening', danger: true },
  oneRiserTangle: { main: 'oneRiser', rsl: 'taut', pin: 'out', reserve: 'pcOut', danger: true },
  collinsPulls: { main: 'oneRiser', rsl: 'taut', leftCable: 'out' },
  collinsReleases: { main: 'leaving', rsl: 'taut' },
  collinsPin: { main: 'away', rsl: 'taut', pin: 'out', reserve: 'pcOut', freefall: true },
  collinsSkyhook: { main: 'pulling', rsl: 'taut', pin: 'out', reserve: 'bagOut', pulledBy: 'main' },
  collinsSkyhookLines: { main: 'away', rsl: 'taut', pin: 'out', reserve: 'lines', pulledBy: 'main' },
  // A total malfunction: nothing came out, so the risers have nowhere to go.
  totalNothing: { main: 'none', freefall: true },
  // After the cutaway handle, its cables are out of the risers' loops (and of the Collins loop).
  totalCutaway: { main: 'none', cut: true, freefall: true, handle: 'cutaway' },
  totalCutawayNone: { main: 'none', cut: true, freefall: true, handle: 'cutaway' },
  totalPin: { main: 'none', cut: true, pin: 'out', reserve: 'pcOut', freefall: true, handle: 'reserve' },
  totalHooked: { main: 'none', cut: true, pin: 'out', reserve: 'hooked', freefall: true, handle: 'reserve' },
  totalRelease: { main: 'none', cut: true, pin: 'out', reserve: 'hooked', hook: 'off', freefall: true },
  totalOpen: { main: 'none', cut: true, pin: 'out', reserve: 'open' },
});

/** Each cutaway, step by step: the moments above, in order. */
const STEPS = Object.freeze({
  'none.normal': ['malfunction', 'noRslGone', 'freefallPull', 'pinByHandle', 'pcLinesPlain', 'open'],
  'rsl.normal': ['malfunction', 'leftFirst', 'rslPin', 'pcJumps', 'pcLines', 'openPull'],
  'collins.normal': ['malfunction', 'leftFirst', 'rslPin', 'pcJumps', 'pcLines', 'openPull'],
  'skyhook.normal': ['malfunction', 'leftFirst', 'skyhookPin', 'skyhookBag', 'skyhookLines', 'skyhookOut', 'skyhookOpen'],
  'none.oneRiser': ['oneRiser', 'oneRiserNone', 'pinByHandle', 'pcLinesPlain', 'open'],
  'rsl.oneRiser': ['oneRiser', 'oneRiserRslPin', 'oneRiserTangle'],
  'collins.oneRiser': ['oneRiser', 'collinsPulls', 'collinsReleases', 'collinsPin', 'pcLinesPlain', 'openPull'],
  'skyhook.oneRiser': ['oneRiser', 'collinsPulls', 'collinsReleases', 'collinsSkyhook', 'collinsSkyhookLines', 'skyhookOpen'],
  'none.total': ['totalNothing', 'totalCutawayNone', 'totalPin', 'pcLinesPlain', 'totalOpen'],
  'rsl.total': ['totalNothing', 'totalCutaway', 'totalPin', 'pcLinesPlain', 'totalOpen'],
  'collins.total': ['totalNothing', 'totalCutaway', 'totalPin', 'pcLinesPlain', 'totalOpen'],
  'skyhook.total': ['totalNothing', 'totalCutaway', 'totalHooked', 'totalRelease', 'pcLinesPlain', 'totalOpen'],
});

/**
 * How each cutaway ends (rsl.lab.verdict.<gear>.<situation>): 'ok' when the reserve came out by
 * itself and clear of the main, 'danger' when it came out with the main still on, 'you' when only
 * the jumper's reserve handle opened it.
 */
export const OUTCOME = Object.freeze({
  'none.normal': 'you',
  'rsl.normal': 'ok',
  'collins.normal': 'ok',
  'skyhook.normal': 'ok',
  'none.oneRiser': 'you',
  'rsl.oneRiser': 'danger',
  'collins.oneRiser': 'ok',
  'skyhook.oneRiser': 'ok',
  'none.total': 'you',
  'rsl.total': 'you',
  'collins.total': 'you',
  'skyhook.total': 'you',
});

/**
 * A cutaway, step by step: for each step, its caption's key (rsl.lab.steps.<moment>, with a version
 * for the Collins lanyard where it matters) and the scene's state, with what the rig has.
 */
export function steps(gear, situation) {
  const names = STEPS[`${gear}.${situation}`];
  if (!names) throw new Error(`No cutaway for ${gear} in ${situation}`);
  return names.map((moment) => ({
    moment,
    // With a Collins lanyard, the normal cutaway's second step says what the loop does.
    caption: moment === 'leftFirst' && HAS[gear].collins ? 'leftFirstCollins' : moment,
    state: { ...MOMENTS[moment], has: HAS[gear] },
  }));
}

/**
 * The two cutaways of section 5, side by side, stage by stage: the cutaway, the pin out, what pulls the
 * bag, the lines stretched, the reserve out of its bag (rsl.diff.strip.stages.<n>; captions rsl.diff.strip.<gear>.<n>).
 */
export const STRIPS = Object.freeze({
  rsl: ['malfunction', 'rslPin', 'pcJumps', 'pcLines', 'pcOpening'],
  skyhook: ['malfunction', 'skyhookPin', 'skyhookBag', 'skyhookLines', 'skyhookOut'],
});

/** A strip's frames: the moments above, drawn for that rig. */
export function strip(gear) {
  return STRIPS[gear].map((moment) => ({ moment, state: { ...MOMENTS[moment], has: HAS[gear] } }));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Draws a frame into a node, with its few words (the times) in the reader's language. The markup is
 * this module's own drawing (rsl-scene.js), never page or user text.
 */
function drawFrame(node, state, t) {
  node.innerHTML = frame(state);
  for (const text of node.querySelectorAll('[data-i18n]')) text.textContent = t(text.dataset.i18n);
}

/**
 * Wires "Veja a desconexão": the gear and situation pills, what the chosen gear adds, the drawing
 * with its caption, the steps (back, next, each step's dot, play again) and how it ended. The first
 * time it's on screen it plays by itself, a step every few seconds; with reduced motion, it waits
 * for the reader.
 * @param {HTMLElement} root The empty [data-rsl-lab].
 * @param {Function} t Translator from createTranslator().
 */
export function mountLab(root, t) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const state = { gear: 'rsl', situation: 'normal', step: 0 };
  const controls = el('div', 'rsl-controls');
  const adds = el('p', 'rsl-adds');
  const stage = el('div', 'rsl-stage');
  const picture = el('div', 'rsl-picture');
  const side = el('div', 'rsl-side');
  const counter = el('p', 'rsl-counter');
  const caption = el('p', 'rsl-caption');
  caption.setAttribute('aria-live', 'polite');
  const nav = el('div', 'rsl-nav');
  const back = el('button', 'guide-replay', t('rsl.lab.back'));
  const next = el('button', 'guide-replay rsl-next', t('rsl.lab.next'));
  const again = el('button', 'guide-replay', t('rsl.lab.again'));
  for (const button of [back, next, again]) button.type = 'button';
  const dots = el('div', 'rsl-dots');
  dots.setAttribute('role', 'group');
  dots.setAttribute('aria-label', t('rsl.lab.stepsLabel'));
  nav.append(back, dots, next, again);
  const verdict = el('p', 'rsl-verdict');
  side.append(counter, caption, verdict);
  stage.append(picture, side);
  root.replaceChildren(controls, adds, stage, nav);

  /** A row of pills for one choice; the pressed one is the current value. */
  const choice = (name, options, current) => {
    const box = el('div', 'guide-choice');
    const label = el('span', 'guide-choice-label', t(`rsl.lab.${name}`));
    label.id = `rsl-lab-${name}`;
    const row = el('div', 'guide-segments');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-labelledby', label.id);
    for (const value of options) {
      const button = el('button', 'guide-segment', t(`rsl.lab.${name}s.${value}`));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(value === current));
      button.addEventListener('click', () => {
        Object.assign(state, { [name]: value, step: 0 });
        build();
        play();
      });
      row.append(button);
    }
    box.append(label, row);
    return box;
  };

  let list = [];
  let timer = null;
  const stop = () => {
    clearTimeout(timer);
    timer = null;
    caption.setAttribute('aria-live', 'polite');
  };

  function build() {
    stop();
    controls.replaceChildren(
      choice('gear', GEAR, state.gear),
      choice('situation', SITUATIONS, state.situation),
    );
    renderRich(adds, t(`rsl.lab.adds.${state.gear}`), t);
    list = steps(state.gear, state.situation);
    dots.replaceChildren(...list.map((_, i) => {
      const dot = el('button', 'rsl-dot');
      dot.type = 'button';
      dot.setAttribute('aria-label', t('rsl.lab.step', { n: i + 1, total: list.length }));
      dot.addEventListener('click', () => {
        stop();
        show(i);
      });
      return dot;
    }));
    show(state.step);
  }

  /** One step: its drawing, its caption, and the ending once it's the last. */
  function show(i) {
    state.step = Math.min(Math.max(i, 0), list.length - 1);
    const { state: scene, caption: key } = list[state.step];
    drawFrame(picture, scene, t);
    counter.textContent = t('rsl.lab.step', { n: state.step + 1, total: list.length });
    renderRich(caption, t(`rsl.lab.steps.${key}`), t);
    const last = state.step === list.length - 1;
    const outcome = OUTCOME[`${state.gear}.${state.situation}`];
    verdict.hidden = !last;
    verdict.className = `rsl-verdict is-${outcome}`;
    if (last) renderRich(verdict, t(`rsl.lab.verdict.${state.gear}.${state.situation}`), t);
    back.disabled = state.step === 0;
    next.disabled = last;
    [...dots.children].forEach((dot, k) => {
      if (k === state.step) dot.setAttribute('aria-current', 'step');
      else dot.removeAttribute('aria-current');
    });
  }

  /** Through the steps by itself, a few seconds each; the captions aren't read out meanwhile. */
  function play() {
    stop();
    if (reduced.matches) {
      show(state.step);
      return;
    }
    caption.setAttribute('aria-live', 'off');
    show(0);
    const advance = () => {
      if (state.step >= list.length - 1) {
        stop();
        return;
      }
      show(state.step + 1);
      timer = setTimeout(advance, 3200);
    };
    timer = setTimeout(advance, 3200);
  }

  back.addEventListener('click', () => {
    stop();
    show(state.step - 1);
  });
  next.addEventListener('click', () => {
    stop();
    show(state.step + 1);
  });
  again.addEventListener('click', play);
  build();
  // At rest it shows how the cutaway ends; the first time it's on screen, it plays from the start.
  show(list.length - 1);
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    play();
  }, { threshold: 0.5 });
  seen.observe(picture);
}

/**
 * The two cutaways side by side (section 5): a column per stage, with its name on top, and a row per
 * rig, each frame with its caption. One grid, so on a phone both rows scroll together, stage by stage.
 */
export function mountCompare(root, t) {
  const grid = el('div', 'rsl-compare-grid');
  const stages = STRIPS.rsl.length;
  for (let i = 1; i <= stages; i += 1) grid.append(el('p', 'rsl-compare-stage', t(`rsl.diff.strip.stages.${i}`)));
  for (const gear of Object.keys(STRIPS)) {
    grid.append(el('p', `rsl-compare-title is-${gear}`, t(`rsl.diff.strip.titles.${gear}`)));
    strip(gear).forEach(({ state }, i) => {
      const figure = el('figure', 'rsl-compare-step');
      const picture = el('div', 'rsl-compare-picture');
      drawFrame(picture, state, t);
      const text = el('figcaption');
      renderRich(text, t(`rsl.diff.strip.${gear}.${i + 1}`), t);
      figure.append(picture, text);
      grid.append(figure);
    });
  }
  root.replaceChildren(grid);
}

/** Everything on the RSL guide that needs its script: the step-by-step cutaway and the two cutaways side by side. */
export function mountRslGuide(doc, t) {
  const lab = doc.querySelector('[data-rsl-lab]');
  if (lab) mountLab(lab, t);
  const compare = doc.querySelector('[data-rsl-compare]');
  if (compare) mountCompare(compare, t);
}
