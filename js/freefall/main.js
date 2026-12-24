/**
 * Freefall page entry point: detect the locale, load interface text,
 * then run the animation loop. The loop asks sim.js where the jumper is
 * and hands the result to the view.
 */
import { CONFIG } from '../config.js';
import { loadMessages, createTranslator } from '../i18n.js';
import { currentLocale } from '../locale.js';
import { applyTranslations } from '../view.js';
import { CONTROLS, GROUPS, NEUTRAL, toggle, activeControls, comboNote, latestChange, describe, createState, resetState, frameSeconds, advance } from './sim.js';
import { FreefallView, load3dLater, frameAsker } from './view.js';
import { mountSiteMenu, mountSiteFooter } from '../nav.js';

/** The button the first-visit tip suggests, and where its dismissal is remembered. */
const TIP_CONTROL = 'legsStretch';
const TIP_DONE_KEY = 'qp.freefallTipDone';

function tipDone() {
  try {
    return localStorage.getItem(TIP_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

function markTipDone() {
  try {
    localStorage.setItem(TIP_DONE_KEY, '1');
  } catch {
    // Storage blocked: the tip just shows again next visit.
  }
}

async function init() {
  const locale = currentLocale(CONFIG);
  const t = createTranslator(await loadMessages(CONFIG.i18nPath, locale), locale);
  applyTranslations(document, t, 'freefall.meta.title');
  mountSiteMenu(document.querySelector('[data-site-nav]'), t);
  mountSiteFooter(t);

  const view = new FreefallView(document, t, CONTROLS, GROUPS);
  let pose = { ...NEUTRAL };
  let shown = { ...NEUTRAL, look: 0 };
  let state = createState();
  // With reduced motion requested (on Windows: Animation effects turned off), start paused,
  // say so in the scene, and start on the first position button. A visitor's own Pause wins.
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let waitingForStart = paused;
  let last = null;
  // The next frame is asked of the browser through this, so that there is never more than one on its way
  // (view.js frameAsker: Pause and Play between two frames must not start a second loop).
  const nextFrame = frameAsker((now) => frame(now));

  const render = () => view.renderPose(activeControls(pose), describe(pose), comboNote(pose));
  const setPose = (next) => {
    pose = next;
    render();
    if (paused) frame(performance.now(), true);
  };

  function frame(now, settle = false) {
    const dt = frameSeconds(last, now, settle);
    last = now;
    // A settle frame (on load, or a change while paused) only moves the figure into the pose.
    const moving = !paused && !settle;
    // The drawn body follows the buttons, and the jumper flies what the body has reached. In a
    // turn the head looks first: until it has, the arms stay level and the jumper flies straight.
    ({ shown, state } = advance({ shown, state }, pose, dt, moving));
    view.draw({ pose: shown, state, dt: moving ? dt : 0, now });
    if (moving) nextFrame();
  }

  const setPaused = (next) => {
    paused = next;
    waitingForStart = false;
    view.setPaused(paused);
    view.setMotionNote(false);
    updateTip();
    last = null;
    if (!paused) nextFrame();
  };

  // First visit: suggest a button to start with (after the reduced-motion notice, if any).
  let showTip = !tipDone();
  const updateTip = () => view.setTip(showTip && !waitingForStart, TIP_CONTROL);
  const finishTip = () => {
    if (!showTip) return;
    showTip = false;
    markTipDone();
    updateTip();
  };

  // The strip under the scene (phones and tablets) explains the latest change (sim.latestChange).
  let order = []; // the controls on, in the order they were turned on

  const pressControl = (id) => {
    if (waitingForStart) setPaused(false);
    finishTip();
    const before = pose;
    setPose(toggle(pose, id));
    const change = latestChange(order, before, pose, id);
    order = change.order;
    view.explain(t(`freefall.${change.key}`), change.key.startsWith('combos.'));
  };

  view.bind({
    onToggle: pressControl,
    onTipTry: () => pressControl(TIP_CONTROL),
    onTipClose: finishTip,
    onReset: () => {
      state = resetState(state);
      setPose({ ...NEUTRAL });
      order = [];
      view.explain(t('freefall.explain.neutral'));
    },
    onPause: () => setPaused(!paused),
    onStart: () => setPaused(false),
  });

  render();
  view.explain(t('freefall.explain.neutral'));
  view.setPaused(paused);
  view.setMotionNote(waitingForStart);
  updateTip();
  frame(performance.now(), true);
  if (!paused) nextFrame();

  // The realistic 3D jumper comes once the page is in use: it is a large download. The drawing shows
  // until it is ready, and stays where 3D cannot run, the visitor's browser asks to save data, or the
  // device proved too slow for it (view.js load3dLater).
  load3dLater(view, new URL(import.meta.url).search);
}

init().catch((error) => {
  console.error(error);
  for (const box of document.querySelectorAll('#caption, #ff-strip')) box.textContent = 'The page text could not be loaded. Refresh the page to try again.';
});
