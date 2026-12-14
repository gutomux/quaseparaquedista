/**
 * Freefall page view: builds the scene and controls, draws each frame,
 * and reports button presses through callbacks. It holds no flight logic;
 * main.js asks sim.js what happens and passes the results in here.
 * All text is inserted with textContent, never innerHTML.
 */
import { JumperFigure } from './figure.js';
import { createDot, stepDots, isDeflected } from './air.js';
import { airSpeed } from './sim.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Scene size in SVG units, centered on the jumper's starting point. */
export const SCENE = Object.freeze({ width: 400, height: 260 });
const DOT_COUNT = 110;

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

    this.buildScene();
    this.buildControls(controls, groups);
  }

  buildScene() {
    const { width: w, height: h } = SCENE;
    const root = svg('svg', { viewBox: `${-w / 2} ${-h / 2} ${w} ${h}`, role: 'img' });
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

    this.figure = new JumperFigure('side', 1.9);

    // Heading compass: the same jumper seen from above, in the corner.
    const r = 34;
    this.compass = svg('g', { class: 'ff-compass', transform: `translate(${w / 2 - r - 10} ${-h / 2 + r + 10})` });
    this.topFigure = new JumperFigure('top', 0.62);
    const label = svg('text', { class: 'ff-compass-label', y: r + 13, 'text-anchor': 'middle' });
    label.textContent = this.t('freefall.topView');
    this.compass.append(svg('circle', { class: 'ff-compass-ring', r }), this.topFigure.node, label);

    root.append(this.dotLayer, this.figure.node, this.compass);
    this.scene.replaceChildren(root);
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
   */
  draw({ pose, state, dt }) {
    const { width: w, height: h } = SCENE;
    const { flight } = state;

    // Off one edge, back in at the other, sideways and up/down alike.
    const wrap = (value, span) => ((((value + span / 2) % span) + span) % span) - span / 2;
    const x = wrap(state.x, w + 80);
    const y = wrap(state.y, h + 90);
    const rock = flight.wobble * 9 * Math.sin(state.time * 2 * Math.PI * 1.1);
    const view = { heading: state.heading, tilt: flight.drift * 6, rock };
    this.figure.update(pose, { ...view, x, y });
    this.topFigure.update(pose, view);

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
