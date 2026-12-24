// The freefall simulator's own script (js/freefall/main.js), run as it is on a stand-in page
// (tests/support/fake-simulator-page.js): the loop that moves the jumper, Pause and Play, the start with
// reduced motion, and the moment the 3D jumper is asked for. The other tests take these parts one by one;
// this one runs the file the page loads, so that a line of it that goes missing is noticed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { installSimulatorPage } from './support/fake-simulator-page.js';

// The site's menu and footer (js/nav.js) need a real page: here that address is answered with a stand-in
// that builds nothing. This needs Node's registerHooks (Node 22.15 or later). Without it none of these
// tests can run: they are skipped, and one test fails to say so.
const canRun = typeof nodeModule.registerHooks === 'function';
const skip = canRun ? false : 'needs a newer Node (module.registerHooks)';
test('simulator page: this Node can run the page script\'s tests', () => {
  assert.ok(canRun, `The tests of the simulator's page script need Node 22.15 or later (this is ${process.version}): none of them ran.`);
});
const NO_MENU = new URL('./support/no-site-menu.js', import.meta.url).href;
if (canRun) {
  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      const found = nextResolve(specifier, context);
      return found.url.split('?')[0].endsWith('/js/nav.js') ? { ...found, url: NO_MENU, shortCircuit: true } : found;
    },
  });
}

const { FreefallView, rememberLevel, KEPT_KEY } = await import('../js/freefall/view.js');
const sim = await import('../js/freefall/sim.js');
const FRAME = 1000 / 60;
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const copy = (value) => JSON.parse(JSON.stringify(value));

// The view's drawing is noted (and still done, on the stand-in page); the 3D jumper is only asked for.
let current = null;
const drawing = FreefallView.prototype.draw;
FreefallView.prototype.draw = function draw(frame) {
  current.draws.push({ dt: frame.dt, now: frame.now, pose: copy(frame.pose), state: copy(frame.state) });
  return drawing.call(this, frame);
};
FreefallView.prototype.load3d = function load3d(options) {
  current.asked3d.push(options);
  return Promise.resolve({});
};

let opened = 0;
/** The release the next page's script will believe it belongs to (the real page's is its "?v="). */
const nextRelease = () => `?page=${opened + 1}`;

/**
 * A new page with the simulator's script started on it.
 * @param {object} [options] See installSimulatorPage.
 * @returns {Promise<object>} The page, with draws (every frame the view was given), asked3d (what the
 *   view was asked when the 3D jumper was wanted) and errors (what the script wrote to the console's
 *   error list while it started).
 */
async function open(options = {}) {
  const page = Object.assign(installSimulatorPage(options), { draws: [], asked3d: [], errors: [] });
  current = page;
  const said = console.error;
  console.error = (...what) => page.errors.push(what);
  try {
    opened += 1;
    await import(`../js/freefall/main.js?page=${opened}`);
    // The script loads the page's texts first. It has started once the Pause button says what it does
    // (or it has failed, and said so).
    const end = Date.now() + 10_000;
    while (page.el('#pause').getAttribute('aria-pressed') === null && page.errors.length === 0) {
      assert.ok(Date.now() < end, 'still waiting after 10 s for the page script to start');
      await sleep(2);
    }
    await sleep(5);
  } finally {
    console.error = said;
  }
  return page;
}

/** The start went well: nothing on the console's error list, and the script did not write its failure into the page. */
function assertStarted(page) {
  assert.deepEqual(page.errors.map(([error]) => String(error?.stack ?? error)), [], 'the script started without an error');
  assert.ok(!page.asked.includes('#caption, #ff-strip'), 'and did not write "could not be loaded" into the page');
}

/**
 * What the page should draw, worked out beside it with the simulator's own rules (sim.js, which has its
 * tests): the buttons' pose, the body as drawn, the jumper's state, and the time of the last moving frame.
 */
function follower() {
  const mine = { pose: { ...sim.NEUTRAL }, now: { shown: { ...sim.NEUTRAL, look: 0 }, state: sim.createState() }, last: null };
  return Object.assign(mine, {
    /** A frame of a running scene at this time of the screen's. */
    moving(time) {
      const dt = sim.frameSeconds(mine.last, time);
      mine.last = time;
      mine.now = sim.advance(mine.now, mine.pose, dt, true);
      return { dt, ...copy({ pose: mine.now.shown, state: mine.now.state }) };
    },
    /** A picture with no time in it: on load, a change while paused, and the frame that was on its way when Pause was pressed. */
    still(time, settle = true) {
      const dt = sim.frameSeconds(mine.last, time, settle);
      mine.last = time;
      mine.now = sim.advance(mine.now, mine.pose, dt, false);
      return { dt: 0, ...copy({ pose: mine.now.shown, state: mine.now.state }) };
    },
    /** Pause or Play was pressed: the time away is not a frame's time. */
    paused() { mine.last = null; },
    press(id) { mine.pose = sim.toggle(mine.pose, id); },
  });
}
/** The page's latest picture is the one expected. */
function assertDrawn(page, expected, what) {
  const { dt, pose, state } = page.draws.at(-1);
  assert.equal(dt, expected.dt, `${what}: the time the picture covers`);
  assert.deepEqual(pose, expected.pose, `${what}: the body as drawn`);
  assert.deepEqual(state, expected.state, `${what}: where the jumper is`);
}

test('simulator page: the script starts the loop, and each frame of the screen moves the jumper by the time it covers', { skip }, async () => {
  const page = await open();
  const expected = follower();
  assertStarted(page);
  assert.equal(page.el('#pause').getAttribute('aria-pressed'), 'false', 'the scene runs');
  assert.equal(page.el('#motion-note').hidden, true);
  assert.equal(page.draws.length, 1, 'one picture at once, before any frame of the screen');
  assertDrawn(page, expected.still(page.clock), 'the first picture');
  assert.equal(page.frames.length, 1, 'and one frame is asked of the browser');

  // Every kind of move, a second and a half each: one picture for each frame of the screen, covering the
  // time since the frame before, with the next frame asked.
  for (const id of ['legsStretch', 'dipRight', 'archMore', 'armsBack']) {
    page.press(id);
    expected.press(id);
    assert.equal(page.el('#controls').children.flatMap((set) => set.children).find((b) => b.dataset.control === id).getAttribute('aria-pressed'), 'true', `${id} is shown as on`);
    for (let i = 1; i <= 90; i += 1) {
      const before = page.draws.length;
      assert.equal(page.screenFrame(), 1, `${id}, frame ${i}: one frame of the page`);
      assert.equal(page.draws.length, before + 1, `${id}, frame ${i}: one picture`);
      assertDrawn(page, expected.moving(page.clock), `${id}, frame ${i}`);
      assert.equal(page.draws.at(-1).now, page.clock, `${id}, frame ${i}: the view is given the screen's time`);
      assert.equal(page.frames.length, 1, `${id}, frame ${i}: the next frame is asked`);
    }
  }
  const [first, last] = [page.draws[1], page.draws.at(-1)];
  assert.ok(Math.abs(first.dt - FRAME / 1000) < 1e-9, 'a frame covers a sixtieth of a second');
  assert.ok(last.state.time - first.state.time > 5.9, 'six seconds of air have flowed');
  assert.ok(Math.hypot(last.state.x - first.state.x, last.state.y - first.state.y) > 50 && last.state.flight.turnRate > 80, 'and the jumper has moved a good way and is turning');
  // A frame that comes late (the tab was away) covers the longest step the simulator takes, not the whole gap.
  page.screenFrame(60_000);
  assertDrawn(page, expected.moving(page.clock), 'after a minute away');
  assert.equal(page.draws.at(-1).dt, sim.FRAME.longest);

  // The neutral-position button: back to the start, and the scene goes on.
  page.click('#reset');
  expected.pose = { ...sim.NEUTRAL };
  expected.now.state = sim.resetState(expected.now.state);
  page.screenFrame();
  assertDrawn(page, expected.moving(page.clock), 'after the neutral-position button');
  assert.equal(page.frames.length, 1);
});

test('simulator page: Pause stops the frames, a button pressed meanwhile is drawn at once, and Play starts one loop again', { skip }, async () => {
  const page = await open();
  const expected = follower();
  expected.still(page.clock);
  page.press('legsStretch');
  expected.press('legsStretch');
  for (let i = 1; i <= 30; i += 1) {
    page.screenFrame();
    assertDrawn(page, expected.moving(page.clock), `running, frame ${i}`);
  }

  page.click('#pause');
  expected.paused();
  assert.equal(page.el('#pause').getAttribute('aria-pressed'), 'true', 'the button says Play');
  // The frame that was on its way still comes: it draws the jumper where it is, with no time gone by,
  // and asks for no other.
  const before = page.draws.length;
  assert.equal(page.screenFrame(), 1);
  assert.equal(page.draws.length, before + 1);
  assertDrawn(page, expected.still(page.clock, false), 'the frame that was on its way');
  expected.paused(); // (that frame is not one to count time from either)
  assert.equal(page.frames.length, 0, 'paused: no frame is asked');
  for (let i = 0; i < 10; i += 1) assert.equal(page.screenFrame(), 0, 'and none comes');
  assert.equal(page.draws.length, before + 1, 'nothing is drawn while paused');

  // A button while paused: the figure takes the position in one picture, and still no frame is asked.
  page.press('armsBack');
  expected.press('armsBack');
  assert.equal(page.draws.length, before + 2, 'one picture at once');
  assertDrawn(page, expected.still(page.clock), 'a button while paused');
  for (const [part, wanted] of Object.entries(expected.pose)) assert.ok(Math.abs(page.draws.at(-1).pose[part] - wanted) < 0.001, `the body is in the position, not on its way there: ${part}`);
  assert.equal(page.frames.length, 0);
  expected.paused();

  // Play: one frame is asked. The pause is not a frame's time: the first frame covers none, the next ones move.
  page.click('#pause');
  expected.paused();
  assert.equal(page.el('#pause').getAttribute('aria-pressed'), 'false');
  assert.equal(page.frames.length, 1, 'Play asks for a frame');
  page.screenFrame(5000);
  assertDrawn(page, expected.moving(page.clock), 'the first frame after Play');
  assert.equal(page.draws.at(-1).dt, 0);
  for (let i = 1; i <= 30; i += 1) {
    assert.equal(page.screenFrame(), 1);
    assertDrawn(page, expected.moving(page.clock), `frame ${i} after Play`);
  }
  assert.ok(Math.abs(page.draws.at(-1).dt - FRAME / 1000) < 1e-9);

  // Pause and Play inside one frame of the screen (two quick taps), again and again: still one loop.
  for (let i = 0; i < 6; i += 1) {
    page.click('#pause');
    page.click('#pause');
  }
  expected.paused();
  assert.equal(page.frames.length, 1, 'one frame on its way, whatever was pressed');
  for (let i = 1; i <= 30; i += 1) {
    const drawn = page.draws.length;
    assert.equal(page.screenFrame(), 1, `frame ${i} after the taps: one frame of the page`);
    assert.equal(page.draws.length, drawn + 1);
    assertDrawn(page, expected.moving(page.clock), `frame ${i} after the taps`);
    assert.equal(page.frames.length, 1);
  }
});

test('simulator page: with reduced motion asked for it waits, says so, and starts on the first button or on Start', { skip }, async () => {
  for (const start of ['a position button', 'the Start button', 'Play']) {
    const page = await open({ reducedMotion: true });
    const expected = follower();
    assertStarted(page);
    assert.equal(page.el('#pause').getAttribute('aria-pressed'), 'true', `${start}: it starts paused`);
    assert.equal(page.el('#motion-note').hidden, false, `${start}: and says why`);
    assert.equal(page.draws.length, 1);
    assertDrawn(page, expected.still(page.clock), `${start}: the first picture`);
    assert.equal(page.frames.length, 0, `${start}: no frame is asked`);
    for (let i = 0; i < 5; i += 1) assert.equal(page.screenFrame(), 0);

    if (start === 'a position button') {
      page.press('legsStretch');
      expected.press('legsStretch');
    } else {
      page.click(start === 'Play' ? '#pause' : '#motion-start');
    }
    expected.paused();
    assert.equal(page.el('#pause').getAttribute('aria-pressed'), 'false', `${start}: the scene runs`);
    assert.equal(page.el('#motion-note').hidden, true, `${start}: the notice goes`);
    assert.equal(page.frames.length, 1, `${start}: one frame is asked`);
    assert.equal(page.draws.length, 1, `${start}: nothing is drawn before that frame`);
    for (let i = 1; i <= 20; i += 1) {
      assert.equal(page.screenFrame(), 1);
      assertDrawn(page, expected.moving(page.clock), `${start}: frame ${i}`);
    }
    // The visitor's own Pause wins: a button pressed afterwards is drawn, and does not start the scene again.
    page.click('#pause');
    expected.paused();
    page.screenFrame();
    expected.still(page.clock, false);
    expected.paused();
    page.press('archMore');
    expected.press('archMore');
    assertDrawn(page, expected.still(page.clock), `${start}: a button after the visitor's own Pause`);
    assert.equal(page.el('#pause').getAttribute('aria-pressed'), 'true');
    assert.equal(page.frames.length, 0, `${start}: still paused`);
  }
});

test('simulator page: the script asks for the 3D jumper through the browser itself, once the page is in use, and not where it should not', { skip }, async () => {
  // The page has loaded: asked for when the browser has nothing else to do, never at once.
  const release = nextRelease();
  const page = await open();
  assertStarted(page);
  assert.equal(page.asked3d.length, 0, 'not at once');
  assert.deepEqual(page.idle.map(([, options]) => options), [{ timeout: 2000 }], 'when the browser is idle');
  assert.deepEqual(page.loads, []);
  await page.idle[0][0]({ didTimeout: false });
  assert.equal(page.asked3d.length, 1);
  assert.deepEqual([page.asked3d[0].level, page.asked3d[0].well], [null, false], 'a first visit: the whole picture, and nothing known of the device');
  // What the scene learns goes into the browser's own storage, for the release the script was loaded as.
  page.asked3d[0].onWell(true);
  const kept = JSON.parse(page.store.get(KEPT_KEY));
  assert.deepEqual([kept.release, kept.level, kept.well], [release, null, true]);

  // Still loading: only after the page's "load".
  const early = await open({ ready: 'loading' });
  assertStarted(early);
  assert.deepEqual([early.idle.length, early.asked3d.length], [0, 0]);
  assert.deepEqual(early.loads.map(([type, , options]) => [type, options]), [['load', { once: true }]]);
  early.loads[0][1]({ type: 'load' });
  assert.equal(early.idle.length, 1);
  assert.equal(early.frames.length, 1, 'the simulator runs meanwhile');

  // A device that proved too slow for this release today is not asked.
  const slow = await open({ stored: [[KEPT_KEY, rememberLevel('off', nextRelease(), Date.now() - 60_000)]] });
  assertStarted(slow);
  assert.deepEqual([slow.idle.length, slow.loads.length, slow.asked3d.length], [0, 0, 0]);
  assert.equal(slow.frames.length, 1, 'the simulator runs with its drawing');
  // One that needed a lighter picture, and drew that one well, starts from there.
  const lighter = { ratio: 1, compass: false };
  const known = await open({ stored: [[KEPT_KEY, rememberLevel(lighter, nextRelease(), Date.now() - 60_000, true)]] });
  await known.idle[0][0]({ didTimeout: true });
  assert.deepEqual([known.asked3d[0].level, known.asked3d[0].well], [lighter, true]);
});
