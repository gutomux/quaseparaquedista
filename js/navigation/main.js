/**
 * Navigation simulator (the landing pattern simulator, in English) entry point: plan the pattern,
 * fly it, read the report.
 *   plan:   paused at 3000 ft, the student picks the holding area, A, B and C from options;
 *           a wrong pick shows a hint, and the flight only starts when all four are right.
 *   flight: hold left/right to turn, hold the flare; real time, or 4× faster if the student picks it.
 *   report: after landing, what went well and what to work on, and a story image to share.
 * The page's language picks the method (pattern.METHODS): the CBPq's in Portuguese, the USPA's in
 * English (point A at 900 ft, the flare at about twice your height, distances in feet).
 * Each flight and its result (the story's rank) are counted in GoatCounter (js/analytics.js).
 */
import { CONFIG } from '../config.js';
import { loadMessages, createTranslator } from '../i18n.js';
import { currentLocale } from '../locale.js';
import { applyTranslations } from '../view.js';
import { mountSiteMenu, mountSiteFooter } from '../nav.js';
import { patternPoints, planOptions, newRun, methodFor, PLAN_STEPS } from './pattern.js';
import { createFlight, step, setTurn, setFlare, setFast, timeScale } from './flight.js';
import { buildReport } from './report.js';
import { NavigationView } from './view.js';
import { storyContent } from './story.js';
import { track, navPlayEvents, NAV_RESULTS } from '../analytics.js';

/** Longest simulated step per frame, so a hidden tab doesn't jump the canopy. */
const MAX_DT = 0.05;
const SETTINGS = { guides: ['visible', 'hidden'], speed: ['regular', 'fast'] };
const settingKey = (name) => `qp.nav.${name}`;

function loadSetting(name, fallback) {
  try {
    const v = localStorage.getItem(settingKey(name));
    return SETTINGS[name].includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
function saveSetting(name, value) {
  try {
    localStorage.setItem(settingKey(name), value);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}

async function init() {
  const locale = currentLocale(CONFIG);
  const t = createTranslator(await loadMessages(CONFIG.i18nPath, locale), locale);
  applyTranslations(document, t, 'navigation.meta.title');
  mountSiteMenu(document.querySelector('[data-site-nav]'), t);
  mountSiteFooter(t);

  const method = methodFor(locale);
  const view = new NavigationView(document, t);
  const settings = { guides: loadSetting('guides', 'visible'), speed: loadSetting('speed', 'regular') };
  view.setSettings(settings);
  view.setSpeed(settings.speed);
  const redraw = () => view.drawFlight({ flight, run, guides: settings.guides === 'visible', fast: timeScale(flight) > 1 });

  let run;
  let points;
  let plan; // { stepIndex, placed, options }
  let flight = null;
  let report = null;
  let paused = false;
  let last = null;
  /** Flights started in this visit (since the page opened), for the visitor counter. */
  let flights = 0;

  const renderPlan = () => {
    const stepName = PLAN_STEPS[plan.stepIndex] || null;
    view.renderPlan({ run, points, placed: plan.placed, step: stepName, options: stepName ? plan.options : null });
  };

  /** A new run; `first` when the page has just opened (no scrolling to it then). */
  function startRun(first = false) {
    run = newRun(Math.random, method);
    points = patternPoints(run.setaHeading, { method });
    plan = { stepIndex: 0, placed: {}, options: planOptions(points, PLAN_STEPS[0], run.setaHeading) };
    flight = null;
    report = null;
    view.planMessage(`${t('navigation.plan.seta')} ${t('navigation.plan.windsock')}`, 'info');
    view.showPhase('plan', { scroll: !first });
    renderPlan();
  }

  function choose(index) {
    const option = plan.options[index];
    const stepName = PLAN_STEPS[plan.stepIndex];
    if (!option || !stepName) return;
    if (!option.correct) {
      view.planMessage(t(`navigation.plan.hints.${option.mistake}`), 'hint');
      view.markWrong(index);
      view.revealFeedback();
      return;
    }
    plan.placed[stepName] = option.pos;
    plan.stepIndex += 1;
    const next = PLAN_STEPS[plan.stepIndex];
    plan.options = next ? planOptions(points, next, run.setaHeading, Math.random, plan.placed) : null;
    // Say why it's right, so the choice is understood and not just guessed.
    view.planMessage(t(`navigation.plan.why.${stepName}`), 'right', t('navigation.plan.right'));
    view.revealFeedback();
    renderPlan();
  }

  function frame(now) {
    if (!flight || paused) return;
    const real = last === null ? 0 : Math.min((now - last) / 1000, MAX_DT);
    last = now;
    const scale = timeScale(flight);
    step(flight, real * scale);
    view.drawFlight({ flight, run, guides: settings.guides === 'visible', fast: scale > 1 });
    if (flight.landed) {
      report = buildReport(flight);
      // Count the result with the same rank the story shows (Lendário … Morridinha).
      const result = NAV_RESULTS[storyContent(report).rank];
      if (result) track(result);
      view.renderReport(report);
      view.showPhase('report');
      return;
    }
    requestAnimationFrame(frame);
  }

  function startFlight() {
    flight = setFast(createFlight(run, points), settings.speed === 'fast');
    flights += 1;
    navPlayEvents(flights).forEach((event) => track(event));
    paused = false;
    last = null;
    view.setPaused(false);
    view.resetLook();
    view.showPhase('flight');
    view.sized = false;
    requestAnimationFrame(frame);
  }

  view.bind({
    onChoose: choose,
    onStart: startFlight,
    onTurn: (dir) => flight && setTurn(flight, paused ? 0 : dir),
    onFlare: (on) => flight && setFlare(flight, paused ? false : on),
    onPause: () => {
      if (!flight) return;
      paused = !paused;
      if (paused) { setTurn(flight, 0); setFlare(flight, false); }
      view.setPaused(paused);
      last = null;
      if (!paused) requestAnimationFrame(frame);
    },
    onAgain: () => startRun(),
    // The report as an Instagram story: drawn only when asked, from the flight just flown.
    onStory: () => {
      if (!report) return;
      view.openStory(async () => {
        const { drawStory } = await import('./story.js');
        const canvas = await drawStory({ flight, run, report, t });
        return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      }).catch((error) => console.error(error));
    },
    onSetting: (input, value) => {
      const name = input.replace('nav-', '');
      settings[name] = value;
      saveSetting(name, value);
      if (flight && paused) redraw();
    },
    onSpeed: (speed) => {
      settings.speed = speed;
      saveSetting('speed', speed);
      view.setSpeed(speed);
      if (flight) setFast(flight, speed === 'fast');
      if (flight && paused) redraw();
    },
  });

  startRun(true);
}

init().catch((error) => console.error(error));
