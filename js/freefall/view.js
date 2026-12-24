/**
 * Freefall page view: builds the scene and controls, draws each frame,
 * and reports button presses through callbacks. It holds no flight logic;
 * main.js asks sim.js what happens and passes the results in here.
 * All text is inserted with textContent, never innerHTML.
 */
import { JumperFigure, figureMarkup } from './figure.js';
import { createDot, stepDots, isDeflected } from './air.js';
import { NEUTRAL, airSpeed } from './sim.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Scene size in SVG units, centered on the jumper's starting point. */
export const SCENE = Object.freeze({ width: 400, height: 260 });
const DOT_COUNT = 110;
/** How big the jumper is drawn in the scene. */
const FIGURE_SIZE = 1.9;
/**
 * The compass in the corner: the ring's radius, and how big the jumper seen from above is drawn
 * in it. A test checks that the jumper stays clear of the ring's line in every position.
 */
export const COMPASS = Object.freeze({ radius: 40, size: 0.53 });
/** Where the compass's middle is, and where its label's baseline is under it. */
const compassPlace = () => ({ x: SCENE.width / 2 - COMPASS.radius - 10, y: -SCENE.height / 2 + COMPASS.radius + 10, label: COMPASS.radius + 13 });
const viewBox = () => `${-SCENE.width / 2} ${-SCENE.height / 2} ${SCENE.width} ${SCENE.height}`;

/**
 * How the jumper is seen in a frame: where it is in the scene, and how it is turned.
 * @param {object} state From sim.step(); x and y are in scene units.
 * @returns {{heading: number, tilt: number, rock: number, x: number, y: number}}
 */
export function frameView(state) {
  const { flight } = state;
  // Off one edge, back in at the other, sideways and up/down alike.
  const wrap = (value, span) => ((((value + span / 2) % span) + span) % span) - span / 2;
  return {
    heading: state.heading,
    tilt: flight.drift * 6,
    rock: flight.wobble * 9 * Math.sin(state.time * 2 * Math.PI * 1.1),
    x: wrap(state.x, SCENE.width + 120),
    y: wrap(state.y, SCENE.height + 90),
  };
}

const DAY = 24 * 60 * 60 * 1000;
/**
 * How long (days) the page remembers how a device did with the 3D jumper. Short on purpose: no measure
 * can tell a device that is too slow from one that was busy for some seconds (it had just woken up, a
 * video call was running), and that one must not lose the 3D jumper for weeks. A device that really is
 * too slow tries again the next day, and gets its drawing back within seconds.
 */
export const KEPT_DAYS = 1;
/**
 * What the page remembers about this device and the 3D jumper, as the text load3dLater() keeps in the
 * browser's storage. The level: 'off' (too slow for it: the download and the wait are not spent on every
 * visit), the lighter picture the device settled on (3d/speed.js), or null for the whole picture. And
 * whether the device drew that picture well: one that did is only busy when it is slow on a later visit.
 * All of it counts for this release of the page only, and for KEPT_DAYS from the time it was first written.
 * @param {'off'|{ratio: number, compass: boolean}|null} level
 * @param {string} release The page's "?v=...".
 * @param {number} at Milliseconds (Date.now()): when the page first had something to remember.
 * @param {boolean} [well=false]
 */
export function rememberLevel(level, release, at, well = false) {
  return JSON.stringify(well ? { release, at, level, well: true } : { release, at, level });
}
/**
 * @param {string|null} text What rememberLevel() wrote, as it comes out of the storage.
 * @param {string} release
 * @param {number} now
 * @returns {{level: 'off'|object|null, well: boolean, at: number|null}} What still counts; anything else
 *   is nothing remembered (no level, not drawn well, no time).
 */
export function recallDevice(text, release, now) {
  const nothing = { level: null, well: false, at: null };
  try {
    const kept = JSON.parse(text ?? 'null');
    if (!kept || typeof kept !== 'object' || kept.release !== release || typeof kept.at !== 'number') return nothing;
    const age = now - kept.at;
    if (!(age > -DAY && age < KEPT_DAYS * DAY)) return nothing; // (a clock set back a little is not a reason to forget)
    const level = kept.level === 'off' || (kept.level !== null && typeof kept.level === 'object') ? kept.level : null;
    return { level, well: kept.well === true && level !== 'off', at: kept.at };
  } catch {
    return nothing;
  }
}
/** @returns {'off'|object|null} The level recallDevice() finds, if it still counts; anything else is no level. */
export function recallLevel(text, release, now) {
  return recallDevice(text, release, now).level;
}

/** Where the browser's storage keeps what rememberLevel() wrote. */
export const KEPT_KEY = 'qp.freefall3d';
/**
 * How heavy a remembered level is to draw, to tell which of two is the lighter: 'off' is no 3D picture
 * at all, null the whole one, and between them fewer pixels and no compass are lighter.
 * @param {'off'|{ratio?: number, compass?: boolean}|null} level
 */
const weightOf = (level) => {
  if (level === 'off') return 0;
  if (level === null) return Infinity;
  return 1 + (level.compass === true ? 10 : 0) + (Number.isFinite(level.ratio) ? level.ratio : 0);
};
/**
 * Asks for the realistic 3D jumper (load3d) once the page is in use: it is a large download. The drawing
 * shows until it is ready, and stays where 3D cannot run. It is not asked for at all where the visitor's
 * browser asks to save data, nor on a device that proved too slow for it that day (or until the page's
 * next release); a device that needed a lighter picture starts from that one, and one that drew its
 * picture well that day is only busy when it is slow now (3d/speed.js).
 * @param {FreefallView} view
 * @param {string} release The page's "?v=...".
 * @param {object} [page] The browser's own things (the window; the tests give their own): localStorage,
 *   navigator, document, addEventListener, requestIdleCallback (not in every browser), setTimeout, console.
 * @returns {boolean} Whether the 3D jumper will be asked for.
 */
export function load3dLater(view, release, page = globalThis) {
  // A browser may refuse its storage altogether (it throws): then nothing is remembered, and 3D is asked for.
  const stored = () => { try { return recallDevice(page.localStorage.getItem(KEPT_KEY), release, Date.now()); } catch { return recallDevice(null); } };
  const start = stored();
  // What this page knows by itself: the picture its own scene has come to (null: the whole one), and the
  // first time of the day that belongs to. Whether the device drew its picture well is read from the
  // storage whenever it matters, never from a copy kept here: the page may be open more than once (two
  // tabs, or both languages), and they share what is remembered.
  let own = start.level;
  let first = start.at;
  // (A first time counts as recallDevice() reads one: for a day, and not from more than a day ahead of the clock.)
  const counts = (at) => at !== null && Date.now() - at < KEPT_DAYS * DAY && Date.now() - at > -DAY;
  // What is remembered lasts a day from the first thing the page learned: what it learns later that day
  // is written with that same time, so that all of it is forgotten together. The first time is the
  // earliest that still counts, of this page's own and of what is stored by now.
  const write = (level, well) => {
    const firsts = [first, stored().at].filter(counts);
    first = firsts.length ? Math.min(...firsts) : Date.now();
    try { page.localStorage.setItem(KEPT_KEY, rememberLevel(level, release, first, well)); } catch { /* storage is closed: asked again next visit */ }
  };
  if (page.navigator.connection?.saveData || start.level === 'off') return false;
  // A 3D jumper that cannot be shown is a note for whoever reads the console, never an error of the page.
  const load = () => view.load3d({
    level: start.level,
    well: start.well,
    // The scene took the device at its word, and its picture stepped down ('off': the drawing is back).
    onLevel: (level) => {
      own = level;
      if (!counts(first)) first = Date.now(); // (learned now, whether it is written or not)
      const theirs = stored();
      // Not written over another page's "drew well": the device can draw that picture, and was only
      // busy here. Nor over a lighter picture, or the drawing, that another page has already come to.
      if (theirs.well || weightOf(theirs.level) <= weightOf(level)) return;
      write(level, false);
    },
    onWell: (well) => {
      const theirs = stored();
      if (!well) {
        // Busy until its drawing came back: this visit proved nothing. "Drew well" is forgotten, and
        // the picture it was noted for stays as it is.
        if (theirs.well) write(theirs.level, false);
        return;
      }
      // This page's scene drew its picture well. That is noted already where another page drew a
      // picture well that is no lighter than this one.
      if (theirs.well && weightOf(theirs.level) >= weightOf(own)) return;
      // A picture from a day that is over (a page left open, or opened in that day's last minutes) is
      // not given a new day, and is not written over a heavier one learned since: the next visit starts
      // with the whole picture again, or with what was learned today.
      if (!counts(first) && weightOf(own) < weightOf(theirs.level)) return;
      write(own, true);
    },
  }).catch((error) => page.console.info('The 3D jumper is not shown; the drawing stays.', error));
  // When the browser has nothing else to do (or, where it cannot say so, a moment later), and only once the page has loaded.
  const later = () => {
    if (typeof page.requestIdleCallback === 'function') page.requestIdleCallback(load, { timeout: 2000 });
    else page.setTimeout(load, 200);
  };
  if (page.document.readyState === 'complete') later();
  else page.addEventListener('load', later, { once: true });
  return true;
}

/**
 * Asks the browser for the simulator's next frame, and never for two at once. Pause and Play pressed
 * between two frames (two quick taps, on a phone that is slow to answer) would otherwise start a second
 * loop beside the first: from then on everything would be worked out and drawn twice for every frame of
 * the screen, and the 3D jumper's speed watch would measure nothing.
 * @param {(now: number) => void} frame Draws one frame; it may ask for the next.
 * @param {{requestAnimationFrame: Function}} [page] The window (the tests give their own).
 * @returns {() => void} Asks for the next frame, unless one is already on its way.
 */
export function frameAsker(frame, page = globalThis) {
  let asked = false;
  return () => {
    if (asked) return;
    asked = true;
    page.requestAnimationFrame((now) => {
      asked = false;
      frame(now);
    });
  };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const escapeText = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The scene before anything moves, as SVG text: the jumper in the box position, seen from the
 * side and, in the compass, from above. scripts/build-pages.mjs writes it into the page, so the
 * jumper is there before any script runs; buildScene() then puts the live scene in its place.
 * A test checks that both draw the same, so nothing jumps when the script takes over. The air
 * dots are left out: they start with the script.
 * @param {Function} t Translator.
 */
export function sceneMarkup(t) {
  const place = compassPlace();
  const rest = { heading: 0 };
  return `<svg viewBox="${viewBox()}" role="img" aria-label="${escapeText(t('freefall.sceneLabel')).replace(/"/g, '&quot;')}">`
    + '<g class="ff-air"></g>'
    + figureMarkup('side', FIGURE_SIZE, NEUTRAL, rest)
    + `<g class="ff-compass" transform="translate(${place.x} ${place.y})"><circle class="ff-compass-ring" r="${COMPASS.radius}"/>`
    + figureMarkup('top', COMPASS.size, NEUTRAL, rest)
    + `<text class="ff-compass-label" y="${place.label}" text-anchor="middle">${escapeText(t('freefall.topView'))}</text></g></svg>`;
}

export class FreefallView {
  /**
   * @param {Document|HTMLElement} root
   * @param {Function} t Translator from createTranslator().
   * @param {Array<{id: string, group: string}>} controls From sim.js.
   * @param {string[]} groups Group order for the button sets.
   */
  constructor(root, t, controls, groups) {
    this.root = root;
    this.t = t;
    this.scene = root.querySelector('#scene');
    this.controlsBox = root.querySelector('#controls');
    this.caption = root.querySelector('#caption');
    this.status = root.querySelector('#movement');
    this.pauseButton = root.querySelector('#pause');
    this.resetButton = root.querySelector('#reset');
    this.motionNote = root.querySelector('#motion-note');
    this.tip = root.querySelector('#ff-tip');
    this.strip = root.querySelector('#ff-strip');
    this.startButton = root.querySelector('#motion-start');
    this.buttons = new Map();
    /** The 3D jumper once it is loaded (see load3d); until then, and without it, the drawing shows. */
    this.three = null;
    /** The frame the drawing shows now, as the 3D jumper is given it (see draw). */
    this.frame3d = null;

    this.buildScene();
    this.buildControls(controls, groups);
  }

  buildScene() {
    const { width: w, height: h } = SCENE;
    // The same scene the page comes with (sceneMarkup), now live.
    const root = svg('svg', { viewBox: viewBox(), role: 'img' });
    root.setAttribute('aria-label', this.t('freefall.sceneLabel'));

    // Air dots flow around the jumper (see air.js); dots the body has just turned are highlighted.
    this.bounds = { left: -w / 2, top: -h / 2, width: w, height: h };
    this.dotLayer = svg('g', { class: 'ff-air' });
    this.dots = Array.from({ length: DOT_COUNT }, () => createDot(this.bounds));
    this.dotNodes = this.dots.map(() => {
      const node = svg('circle');
      this.dotLayer.append(node);
      return node;
    });

    this.figure = new JumperFigure('side', FIGURE_SIZE);

    // Heading compass: the same jumper seen from above, in the corner.
    const place = compassPlace();
    this.compass = svg('g', { class: 'ff-compass', transform: `translate(${place.x} ${place.y})` });
    this.topFigure = new JumperFigure('top', COMPASS.size);
    const label = svg('text', { class: 'ff-compass-label', y: place.label, 'text-anchor': 'middle' });
    label.textContent = this.t('freefall.topView');
    this.compass.append(svg('circle', { class: 'ff-compass-ring', r: COMPASS.radius }), this.topFigure.node, label);

    root.append(this.dotLayer, this.figure.node, this.compass);

    // The compass's ring line and label once more, on a layer of their own. The 3D jumper's canvas goes
    // between the two layers (see load3d), so the 3D jumper passes behind the label and the ring as the
    // drawn one does. This layer shows only while the 3D jumper does (freefall.css).
    this.over = svg('svg', { viewBox: viewBox(), class: 'ff-over', 'aria-hidden': 'true' });
    const frame = svg('g', { class: 'ff-compass', transform: `translate(${place.x} ${place.y})` });
    const name = svg('text', { class: 'ff-compass-label', y: place.label, 'text-anchor': 'middle' });
    name.textContent = this.t('freefall.topView');
    frame.append(svg('circle', { class: 'ff-compass-ring', r: COMPASS.radius }), name);
    this.over.append(frame);

    this.scene.replaceChildren(root, this.over);
  }

  buildControls(controls, groups) {
    const sets = groups.map((group) => {
      const set = el('fieldset', 'ff-group');
      set.append(el('legend', '', this.t(`freefall.groups.${group}`)));
      for (const control of controls.filter((c) => c.group === group)) {
        const button = el('button', 'ff-toggle', this.t(`freefall.controls.${control.id}`));
        button.type = 'button';
        button.dataset.control = control.id;
        button.setAttribute('aria-pressed', 'false');
        this.buttons.set(control.id, button);
        set.append(button);
      }
      return set;
    });
    this.controlsBox.replaceChildren(...sets);
  }

  /**
   * @param {object} handlers
   * @param {(id: string) => void} handlers.onToggle
   * @param {() => void} handlers.onReset
   * @param {() => void} handlers.onPause
   * @param {() => void} handlers.onStart The reduced-motion notice's start button.
   * @param {() => void} handlers.onTipTry  The tip's "Try it" button.
   * @param {() => void} handlers.onTipClose The tip's close button.
   */
  bind({ onToggle, onReset, onPause, onStart, onTipTry, onTipClose }) {
    this.controlsBox.addEventListener('click', (e) => {
      const button = e.target.closest('[data-control]');
      if (button) onToggle(button.dataset.control);
    });
    this.resetButton.addEventListener('click', onReset);
    this.pauseButton.addEventListener('click', onPause);
    this.startButton.addEventListener('click', onStart);
    this.root.querySelector('#ff-tip-try').addEventListener('click', onTipTry);
    this.root.querySelector('#ff-tip-close').addEventListener('click', onTipClose);
  }

  /**
   * Show which buttons are on, and explain the current position.
   * @param {string[]} activeIds
   * @param {{move: string, fall: string|null, turn: string|null}} description From sim.describe().
   * @param {string|null} combo From sim.comboNote(): an extra note for a combination.
   */
  renderPose(activeIds, description, combo = null) {
    for (const [id, button] of this.buttons) button.setAttribute('aria-pressed', String(activeIds.includes(id)));

    const lines = activeIds.length
      ? activeIds.map((id) => this.t(`freefall.explain.${id}`))
      : [this.t('freefall.explain.neutral')];
    const paragraphs = lines.map((text) => el('p', '', text));
    if (combo) paragraphs.push(el('p', 'ff-combo', this.t(`freefall.combos.${combo}`)));
    // Nothing is redrawn while the text is the one already there: the page comes with the
    // neutral position's text written in, so the first screen doesn't wait for this script.
    const shown = [...this.caption.children];
    const same = shown.length === paragraphs.length && shown.every((p, i) => p.textContent === paragraphs[i].textContent && p.className === paragraphs[i].className);
    if (!same) this.caption.replaceChildren(...paragraphs);

    // e.g. "Neutro, com maior razão de queda, curva para a direita"
    const status = [
      this.t(`freefall.status.move.${description.move}`),
      description.fall && this.t(`freefall.status.fall.${description.fall}`),
      description.turn && this.t(`freefall.status.turn.${description.turn}`),
    ].filter(Boolean).join(', ')
    if (this.status.textContent !== status) this.status.textContent = status;
  }

  /** Show or hide the notice that the animation waits because the system asks for reduced motion. */
  setMotionNote(visible) {
    this.motionNote.hidden = !visible;
  }

  /** Show the first-visit tip, naming the button to try, or hide it. */
  setTip(visible, controlId) {
    if (visible) this.root.querySelector('#ff-tip-text').textContent = this.t('freefall.tip.text', { button: this.t(`freefall.controls.${controlId}`) });
    this.tip.hidden = !visible;
  }

  /**
   * Explain the latest change in the strip under the scene (phones and tablets, see freefall.css),
   * where it stays until the next one; a combination's result stands out.
   */
  explain(text, combo = false) {
    this.strip.classList.toggle('is-combo', combo);
    // The paragraph the page came with is kept (see renderPose).
    const line = this.strip.querySelector('p') ?? this.strip.appendChild(el('p'));
    if (line.textContent === text) return;
    line.textContent = text;
    // A new text comes in softly (freefall.css): the class is taken off and put back to play it again.
    line.classList.remove('is-new');
    void line.offsetWidth;
    line.classList.add('is-new');
  }

  /**
   * Loads the realistic 3D jumper (3d/scene.js) and shows it in the drawing's place when it is ready.
   * It is a large download (the 3D library and the jumper's data), so the page asks for it (load3dLater) only after
   * the page is in use. Where it cannot run, the promise fails and the drawing simply stays.
   * Asked twice, it answers with the same jumper: there is one 3D scene at a time, or two canvases would
   * lie on each other under one class. After a load that failed, or a scene that ended, it may be asked again.
   * @param {object} [o]
   * @param {object|null} [o.level] The lighter picture this device settled on earlier (3d/speed.js).
   * @param {boolean} [o.well] This device drew that picture well on an earlier visit.
   * @param {(level: object|'off') => void} [o.onLevel] What is worth remembering for this device's next
   *   visit: it cannot draw the picture well, which stepped down to this level, or ('off') the drawing is
   *   back for good. A device that drew the picture well and then got slow was only busy: nothing is told.
   * @param {(well: boolean) => void} [o.onWell] true: the device has drawn the picture it has well (told
   *   once). false: it had, and then stayed busy until its drawing came back: its next visit is judged afresh.
   * @param {() => Promise<{createScene3d: Function}>} [o.from] Where the scene comes from (the tests give their own).
   */
  load3d(options) {
    if (!this.loading) {
      const loading = this.make3d(options);
      this.loading = loading;
      loading.catch(() => { if (this.loading === loading) this.loading = null; });
    }
    return this.loading;
  }

  /** load3d's work. */
  async make3d({ level = null, well = false, onLevel, onWell, from = () => import('./3d/scene.js') } = {}) {
    const { createScene3d } = await from();
    const place = compassPlace();
    let ended = false;
    const three = await createScene3d({
      host: this.scene,
      before: this.over ?? null,
      scene: SCENE,
      figureSize: FIGURE_SIZE,
      compass: { x: place.x, y: place.y, radius: COMPASS.radius, size: COMPASS.size },
      level,
      well,
      onChange: (now, lasting) => {
        this.use3d(this.three);
        if (lasting) onLevel?.(now); // (a device that was only busy keeps what it had: its next visit starts from there)
      },
      onWell: () => onWell?.(true),
      onLost: (why) => {
        ended = true;
        this.loading = null;
        this.use3d(null);
        if (why === 'slow') onLevel?.('off');
        if (why === 'busy') onWell?.(false);
      },
    });
    // A scene that ended while it was being made is never shown: the drawing would hide behind nothing.
    if (ended) throw new Error('The 3D jumper ended before it could be shown.');
    this.use3d(three);
    this.draw3d(false); // the frame the drawing shows now, at once: the 3D jumper never starts as an empty picture
    return three;
  }

  /**
   * The 3D jumper takes the drawing's place in the scene, and in the compass while it can; null puts
   * the drawing back. The drawing is updated either way: the air dots flow round it (see draw).
   */
  use3d(three) {
    this.three = three;
    this.scene.classList.toggle('is-3d', Boolean(three));
    this.scene.classList.toggle('is-3d-compass', Boolean(three?.compass));
  }

  /**
   * The 3D jumper draws the frame the drawing was last given. Whatever goes wrong there, the simulator
   * goes on with its drawing.
   * @param {boolean} moving Whether the scene is running (a frame of a paused scene says nothing about speed).
   * @param {number} [time] The time the browser gave the frame.
   */
  draw3d(moving, time) {
    if (!this.three || !this.frame3d) return;
    try {
      this.three.draw({ ...this.frame3d, moving, time });
    } catch (error) {
      console.error(error);
      const broken = this.three;
      this.loading = null; // (3D may be asked for again)
      this.use3d(null);
      try { broken?.dispose(); } catch { /* it is gone either way */ }
    }
  }

  setPaused(paused) {
    this.pauseButton.textContent = this.t(paused ? 'freefall.play' : 'freefall.pause');
    this.pauseButton.setAttribute('aria-pressed', String(paused));
  }

  /**
   * Draw one frame.
   * @param {object} frame
   * @param {object} frame.pose Eased pose for the figure.
   * @param {object} frame.state From sim.step(); x and y are in scene units.
   * @param {number} frame.dt Seconds since the last frame.
   * @param {number} [frame.now] The time the browser gave the frame (requestAnimationFrame).
   */
  draw({ pose, state, dt, now }) {
    const { flight } = state;
    const { x, y, ...view } = frameView(state);
    // While the 3D jumper shows, the (hidden) drawing is seen as the 3D jumper is, from a little above:
    // the air dots flow round the drawing's shape, and so meet the body that is on screen.
    this.figure.update(pose, { ...view, x, y, above: this.three?.above ?? 0 });
    this.topFigure.update(pose, view);
    this.frame3d = { pose, view: { ...view, x, y } };
    this.draw3d(dt > 0, now);

    // Move the air after the body, so the dots meet the body where it is drawn this frame.
    stepDots(this.dots, {
      dt,
      time: state.time,
      speed: airSpeed(flight.fallRate),
      body: this.figure.capsules(),
      center: { x, y },
      bounds: this.bounds,
    });
    this.dots.forEach((dot, i) => {
      const node = this.dotNodes[i];
      if (node.dot !== dot) {
        // A new dot (at the start, or recycled at the bottom): size and fade by depth.
        node.dot = dot;
        node.setAttribute('r', (0.8 + dot.depth * 1.6).toFixed(2));
        node.setAttribute('opacity', (0.25 + dot.depth * 0.5).toFixed(2));
      }
      node.setAttribute('cx', dot.x.toFixed(1));
      node.setAttribute('cy', dot.y.toFixed(1));
      node.classList.toggle('is-deflected', isDeflected(dot, state.time));
    });
  }
}
