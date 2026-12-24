import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { posix } from 'node:path';
import * as THREE from '../js/gear3d/three.js';
import { PARTS } from '../js/gear3d/parts.js';
import { buildRig } from '../js/gear3d/model.js';
import { buildModel, projectModel, figureMarkup } from '../js/freefall/figure.js';
import { CONTROLS, NEUTRAL, toggle, createState, advance } from '../js/freefall/sim.js';
import { RIG_PARTS, PACK_PARTS, makeFit, rigPrint } from '../js/freefall/3d/wearfit.js';
import { buildSkeleton, buildJumper, makeAfterPose, DEFAULT_COLORS } from '../js/freefall/3d/body.js';
import { wearRig, wearHeadGear, wearAltimeter } from '../js/freefall/3d/wear.js';
import { createPoser, targets, turnOf, sideCamera, topCamera, spotOf, positionOf, pictureOf, METRE, FACE_DROP } from '../js/freefall/3d/pose.js';
import { SCENE, COMPASS, FreefallView, frameView, rememberLevel, recallLevel, recallDevice, KEPT_DAYS, KEPT_KEY, load3dLater, frameAsker } from '../js/freefall/view.js';
import { SPEED, createSpeedWatch, stepDown, keptLevel } from '../js/freefall/3d/speed.js';
import { packArray, unpackArray, openFile, isGzip, fileId, checkPair, MAGIC, HEADER } from '../js/freefall/3d/pack.js';
import { createLife } from '../js/freefall/3d/scene.js';

const path = (file) => new URL(`../${file}`, import.meta.url);
const read = (file) => readFileSync(path(file), 'utf8');
const meta = JSON.parse(read('data/jumper/jumper.json'));
const bin = new Uint8Array(readFileSync(path('data/jumper/jumper.bin')));
const TYPES = { Int16Array, Int8Array, Uint8Array, Uint16Array };
const array = (a) => unpackArray(bin, a); // each list as the bake had it
/** Every part the jumper wears: the rig, and what goes on the head and the wrist. */
const WORN = [...RIG_PARTS, 'helmet', 'radio', 'goggles', 'altimeter'];

/** Every file a script makes the browser load at once (its imports, and theirs), as paths from the site's root. */
function loadedAtOnce(entry) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (file.startsWith('js/vendor/')) return; // a bundle: it imports nothing
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const sources = /(?:^|;|\n)\s*(?:import|export)\s[^'";]*?from\s*['"]([^'"]+)['"]|(?:^|;|\n)\s*import\s*['"]([^'"]+)['"]/g;
    for (const [, named, bare] of code.matchAll(sources)) {
      const target = named ?? bare;
      assert.ok(target.startsWith('.'), `${file} imports "${target}"`);
      visit(posix.normalize(posix.join(posix.dirname(file), target)));
    }
  };
  visit(entry);
  return [...seen].sort();
}
const is3d = (file) => /^js\/(freefall\/3d|gear3d|vendor)\//.test(file);

test('3D jumper: the page opens without it, and asks for it only afterwards', () => {
  // The first screen is the drawing. The 3D library and the jumper's data are large: nothing the page
  // loads at once may pull them in, however far down its imports.
  const atOnce = loadedAtOnce('js/freefall/main.js');
  for (const file of ['js/freefall/view.js', 'js/freefall/sim.js', 'js/freefall/figure.js', 'js/freefall/air.js', 'js/i18n.js']) assert.ok(atOnce.includes(file), `the page loads ${file}`);
  assert.deepEqual(atOnce.filter(is3d), [], 'none of the 3D files');
  // (The same walk does find them where they are: from the scene it reaches the library and the gear page's model.)
  const scene = loadedAtOnce('js/freefall/3d/scene.js');
  for (const file of ['js/vendor/three-0.187.0.min.js', 'js/gear3d/model.js', 'js/freefall/3d/wear.js', 'js/freefall/3d/body.js']) assert.ok(scene.includes(file), `the scene loads ${file}`);
  // The one way in is asked for by the script, later.
  const view = read('js/freefall/view.js');
  assert.equal(view.match(/\bimport\(/g).length, 1);
  assert.match(view, /from = \(\) => import\('\.\/3d\/scene\.js'\)/);
  const main = read('js/freefall/main.js');
  assert.ok(!/\bimport\(/.test(main));
  // The page's script only hands over, as the last thing it does, with its own release: when and whether
  // the 3D jumper is asked for is load3dLater's (the next test).
  assert.match(main, /\n  load3dLater\(view, new URL\(import\.meta\.url\)\.search\);\n\}\n/);
  assert.equal(main.match(/load3d/g).length, 3, 'main.js names it in its import, its note and that one call');
  for (const page of ['freefall.html', 'en/freefall-simulator.html']) assert.ok(!/modulepreload[^>]*(three|3d\/|gear3d)/.test(read(page)), `${page} does not fetch the 3D files early`);
});

/**
 * The browser's own things that load3dLater() uses, noting what is asked of them.
 * ready: the page has loaded (true, false, or the browser's own word for where it is); idle: the browser can say when it is idle (Safari cannot); saveData: what
 * the connection says (null: the browser tells nothing about its connection); stored: the text in the
 * storage; storage: 'works', 'refused' (reading it throws, as in a browser that blocks storage) or
 * 'full' (writing throws).
 */
function fakeBrowser({ ready = true, idle = true, saveData = false, stored = null, storage = 'works' } = {}) {
  const page = {
    asked: [],
    listeners: [],
    notes: [],
    store: new Map(stored === null ? [] : [[KEPT_KEY, stored]]),
    written: 0,
    document: { readyState: typeof ready === 'string' ? ready : ready ? 'complete' : 'loading' },
    navigator: saveData === null ? {} : { connection: { saveData } },
    console: { info: (...said) => page.notes.push(said) },
    addEventListener: (type, fn, options) => page.listeners.push([type, fn, options]),
    setTimeout: (fn, ms) => page.asked.push(['a moment later', fn, ms]),
  };
  if (idle) page.requestIdleCallback = (fn, options) => page.asked.push(['when idle', fn, options]);
  Object.defineProperty(page, 'localStorage', {
    get() {
      if (storage === 'refused') throw new Error('SecurityError: the storage is refused');
      return {
        getItem: (key) => page.store.get(key) ?? null,
        setItem: (key, value) => {
          if (storage === 'full') throw new Error('QuotaExceededError');
          page.written += 1;
          page.store.set(key, String(value));
        },
      };
    },
  });
  return page;
}
/** A view that notes what load3d() is asked. */
const fakeLoader = (answer = Promise.resolve({})) => ({ asked: [], load3d(options) { this.asked.push(options); return answer; } });

test('3D jumper: the page asks for it only once it has loaded and is idle, and not at all where it should not', async () => {
  const release = '?v=2026-12-23.1';
  const [hour, now] = [60 * 60 * 1000, Date.now()];
  // The page has loaded: asked for when the browser has nothing else to do, never at once.
  {
    const [view, page] = [fakeLoader(), fakeBrowser()];
    assert.equal(load3dLater(view, release, page), true);
    assert.equal(view.asked.length, 0, 'not at once');
    assert.deepEqual(page.asked.map(([how, , more]) => [how, more]), [['when idle', { timeout: 2000 }]], 'when idle, or after two seconds at the latest');
    assert.deepEqual(page.listeners, []);
    await page.asked[0][1]({ didTimeout: false }); // (the browser hands the idle call something of its own)
    assert.equal(view.asked.length, 1);
    assert.deepEqual(Object.keys(view.asked[0]).sort(), ['level', 'onLevel', 'onWell', 'well'], 'the scene comes from the site\'s own file');
    assert.equal(view.asked[0].level, null, 'a first visit starts with the whole picture');
    assert.equal(view.asked[0].well, false, 'and nothing is known of the device yet');
    assert.deepEqual([page.notes, page.store.size], [[], 0]);
  }
  // Still loading, or read but with its styles and pictures still coming (the browser calls that
  // "interactive", and the page's own script runs then): only after the page's "load", and for that one time.
  for (const ready of ['loading', 'interactive']) {
    const [view, page] = [fakeLoader(), fakeBrowser({ ready })];
    assert.equal(load3dLater(view, release, page), true);
    assert.deepEqual(page.asked, [], `nothing is asked while the page is "${ready}"`);
    assert.deepEqual(page.listeners.map(([type, , options]) => [type, options]), [['load', { once: true }]]);
    page.listeners[0][1]({ type: 'load' });
    assert.deepEqual(page.asked.map(([how]) => how), ['when idle']);
    assert.equal(view.asked.length, 0);
  }
  // A browser that cannot say when it is idle (Safari, on the iPhone too): a moment later instead.
  for (const ready of [true, false]) {
    const [view, page] = [fakeLoader(), fakeBrowser({ idle: false, ready })];
    assert.equal(load3dLater(view, release, page), true);
    if (!ready) page.listeners[0][1]({ type: 'load' });
    assert.deepEqual(page.asked.map(([how, , more]) => [how, more]), [['a moment later', 200]]);
    await page.asked[0][1]();
    assert.equal(view.asked.length, 1);
  }
  // Not where the visitor's browser asks to save data: the download is some megabytes.
  {
    const [view, page] = [fakeLoader(), fakeBrowser({ saveData: true })];
    assert.equal(load3dLater(view, release, page), false);
    assert.deepEqual([page.asked, page.listeners, view.asked], [[], [], []]);
    assert.equal(load3dLater(fakeLoader(), release, fakeBrowser({ saveData: null })), true, 'a browser that tells nothing about its connection is asked');
  }
  // A device that proved too slow is not asked again that day; the next day, or with the page's next release, it is.
  {
    const [view, page] = [fakeLoader(), fakeBrowser({ stored: rememberLevel('off', release, now - hour) })];
    assert.equal(load3dLater(view, release, page), false);
    assert.deepEqual([page.asked, page.listeners, view.asked], [[], [], []]);
    assert.equal(load3dLater(fakeLoader(), release, fakeBrowser({ stored: rememberLevel('off', release, now - 25 * hour) })), true, 'the next day');
    assert.equal(load3dLater(fakeLoader(), '?v=2026-12-30.1', fakeBrowser({ stored: rememberLevel('off', release, now - hour) })), true, 'a new release');
    assert.equal(load3dLater(fakeLoader(), release, fakeBrowser({ stored: 'something else' })), true);
  }
  // A device that needed a lighter picture starts from that one, and what the scene finds out is written down.
  {
    const lighter = { ratio: 2, compass: false };
    const [view, page] = [fakeLoader(), fakeBrowser({ stored: rememberLevel(lighter, release, now - hour) })];
    load3dLater(view, release, page);
    await page.asked[0][1]();
    assert.deepEqual(view.asked[0].level, lighter);
    view.asked[0].onLevel({ ratio: 1, compass: false });
    assert.deepEqual(recallLevel(page.store.get(KEPT_KEY), release, Date.now()), { ratio: 1, compass: false });
    view.asked[0].onLevel('off');
    assert.equal(recallLevel(page.store.get(KEPT_KEY), release, Date.now()), 'off');
    assert.equal(recallLevel(page.store.get(KEPT_KEY), '?v=2026-12-30.1', Date.now()), null);
    assert.deepEqual([...page.store.keys()], ['qp.freefall3d'], 'under the one name the site uses for it');
    assert.equal(load3dLater(fakeLoader(), release, page), false, 'and the next visit reads it');
  }
  // A device that drew the picture well: the page remembers that too, so that a later visit that day
  // which starts while the device is busy does not take it for a slow one.
  {
    const visit = async (page) => {
      const view = fakeLoader();
      assert.equal(load3dLater(view, release, page), true);
      await page.asked.at(-1)[1]();
      return view.asked[0];
    };
    const kept = (page) => recallDevice(page.store.get(KEPT_KEY) ?? null, release, Date.now());
    const page = fakeBrowser();
    const first = await visit(page);
    assert.deepEqual([first.level, first.well], [null, false]);
    first.onWell(true);
    assert.deepEqual([kept(page).level, kept(page).well], [null, true], 'the whole picture, drawn well');
    first.onWell(true);
    assert.equal(page.written, 1, 'told again, nothing is written again');
    const second = await visit(page);
    assert.deepEqual([second.level, second.well], [null, true], 'the next visit that day starts as a device that drew well');
    // Busy until its drawing came back: that visit proved nothing, and the next one is judged afresh.
    second.onWell(false);
    assert.deepEqual([kept(page).level, kept(page).well], [null, false]);
    const third = await visit(page);
    assert.deepEqual([third.level, third.well], [null, false]);
    third.onWell(false);
    assert.equal(page.written, 2, 'nothing to forget, nothing written');

    // A lighter picture that the device needed, and then drew well: both are kept, from the time of the first.
    const stored = rememberLevel({ ratio: 2, compass: false }, release, now - 23 * hour);
    const weak = fakeBrowser({ stored });
    const again = await visit(weak);
    assert.deepEqual([again.level, again.well], [{ ratio: 2, compass: false }, false]);
    again.onWell(true);
    assert.deepEqual(kept(weak), { level: { ratio: 2, compass: false }, well: true, at: now - 23 * hour }, 'the day is counted from the first thing the page learned');
    assert.deepEqual((await visit(weak)).well, true);
    // Later that day the device is busy until its drawing is back, and on the visit after that one it
    // proves slow. Each lighter picture is remembered, and the day is still counted from the first thing
    // the page learned.
    (await visit(weak)).onWell(false);
    assert.deepEqual(kept(weak), { level: { ratio: 2, compass: false }, well: false, at: now - 23 * hour });
    const slow = await visit(weak);
    assert.deepEqual([slow.level, slow.well], [{ ratio: 2, compass: false }, false]);
    slow.onLevel({ ratio: 1, compass: false });
    assert.deepEqual(kept(weak), { level: { ratio: 1, compass: false }, well: false, at: now - 23 * hour });
    slow.onLevel('off');
    assert.deepEqual(kept(weak), { level: 'off', well: false, at: now - 23 * hour });
    assert.equal(recallLevel(weak.store.get(KEPT_KEY), release, now + 2 * hour), null, 'a day after the first, the device gets its new try');
    // The page open twice (two tabs, or both languages: they share what is remembered). The older tab
    // opened before the device had shown anything, so its scene takes the device at its word. When the
    // other tab has seen the device draw well meanwhile, a busy first measure in the older one is only
    // that: nothing lighter is written over "drew well", and the next visit is asked as before.
    const shared = fakeBrowser();
    const [older, other] = [await visit(shared), await visit(shared)];
    assert.deepEqual([older.level, older.well], [null, false]);
    other.onWell(true);
    const noted = shared.store.get(KEPT_KEY);
    older.onLevel({ ratio: 1, compass: false });
    older.onLevel('off');
    assert.equal(shared.store.get(KEPT_KEY), noted, 'what the other tab learned stays as it is');
    assert.equal(shared.written, 1);
    assert.deepEqual((await visit(shared)).well, true, 'and the next visit is asked, as a device that drew well');
    // The same when the older tab had stepped down before the other had shown anything, so that its
    // lighter picture was written: the other tab's whole picture, drawn well, counts from then on, and
    // the older tab's lighter picture, drawn well afterwards, is not written over it.
    const pair = fakeBrowser();
    const [stepped, whole] = [await visit(pair), await visit(pair)];
    stepped.onLevel({ ratio: 2, compass: false });
    assert.deepEqual([kept(pair).level, kept(pair).well], [{ ratio: 2, compass: false }, false]);
    whole.onWell(true);
    assert.deepEqual([kept(pair).level, kept(pair).well], [null, true]);
    stepped.onWell(true);
    assert.deepEqual([kept(pair).level, kept(pair).well], [null, true], 'a lighter picture drawn well is not written over the whole one drawn well');
    assert.equal(pair.written, 2);
    // A heavier picture drawn well does take the place of a lighter one drawn well.
    const upward = fakeBrowser();
    const [light, heavy] = [await visit(upward), await visit(upward)];
    light.onLevel({ ratio: 1, compass: false });
    light.onWell(true);
    heavy.onLevel({ ratio: 2, compass: false });
    assert.deepEqual([kept(upward).level, kept(upward).well], [{ ratio: 1, compass: false }, true]);
    heavy.onWell(true);
    assert.deepEqual([kept(upward).level, kept(upward).well], [{ ratio: 2, compass: false }, true]);
    // A tab that ends busy forgets "drew well" and nothing else: the picture the other tab noted stays
    // the one the next visit starts from.
    const ending = fakeBrowser();
    const [weakTab, goodTab] = [await visit(ending), await visit(ending)];
    weakTab.onLevel({ ratio: 1, compass: false });
    weakTab.onWell(true);
    goodTab.onWell(true);
    assert.deepEqual([kept(ending).level, kept(ending).well], [null, true]);
    weakTab.onWell(false);
    assert.deepEqual([kept(ending).level, kept(ending).well], [null, false]);
    // The other tab's "drew well" is gone again (that tab ended busy). What the older tab's own scene
    // finds out after that is written as its own: a further step as a slow device's, not as drawn well;
    // or its first good measure, as the lighter picture it drew.
    for (const [then, level, well] of [
      [(tab) => tab.onLevel({ ratio: 1, compass: false }), { ratio: 1, compass: false }, false],
      [(tab) => tab.onWell(true), { ratio: 2, compass: false }, true],
    ]) {
      const lapsed = fakeBrowser();
      const [slower, quick] = [await visit(lapsed), await visit(lapsed)];
      quick.onWell(true);
      slower.onLevel({ ratio: 2, compass: false });
      quick.onWell(false);
      assert.deepEqual([kept(lapsed).level, kept(lapsed).well], [null, false]);
      then(slower);
      assert.deepEqual([kept(lapsed).level, kept(lapsed).well], [level, well]);
    }
    // A tab that is behind another does not bring back what the other has given up: not a heavier
    // picture after a lighter one, and not the 3D jumper after the other's drawing came back.
    const behind = fakeBrowser();
    const [slowTab, lateTab, lastTab] = [await visit(behind), await visit(behind), await visit(behind)];
    slowTab.onLevel({ ratio: 1, compass: false });
    lateTab.onLevel({ ratio: 2, compass: false });
    assert.deepEqual(kept(behind).level, { ratio: 1, compass: false });
    lateTab.onLevel({ ratio: 1, compass: false });
    assert.equal(behind.written, 1, 'and the same picture is not written twice');
    slowTab.onLevel('off');
    lastTab.onLevel({ ratio: 2, compass: false });
    assert.equal(kept(behind).level, 'off');
    assert.equal(load3dLater(fakeLoader(), release, behind), false, 'the drawing had to come back today: the next visit is not asked');
    // A tab's own first time still counts after it left a step unwritten because of the other tab's note.
    const emptied = fakeBrowser({ stored: rememberLevel({ ratio: 2, compass: false }, release, now - 5 * hour) });
    const longer = await visit(emptied);
    emptied.store.delete(KEPT_KEY); // (the visitor emptied the storage)
    const newer = await visit(emptied);
    newer.onWell(true);
    longer.onLevel({ ratio: 1, compass: false });
    newer.onWell(false);
    longer.onLevel('off');
    assert.deepEqual(kept(emptied), { level: 'off', well: false, at: now - 5 * hour });
    // And what a tab learned without writing it is learned today all the same: when the storage is
    // emptied after that, the tab's good measure is written, with the lighter picture it drew.
    const wiped = fakeBrowser();
    const [learner, teller] = [await visit(wiped), await visit(wiped)];
    teller.onWell(true);
    learner.onLevel({ ratio: 2, compass: false });
    wiped.store.delete(KEPT_KEY);
    learner.onWell(true);
    assert.deepEqual([kept(wiped).level, kept(wiped).well], [{ ratio: 2, compass: false }, true]);
    assert.ok(kept(wiped).at >= now && kept(wiped).at <= Date.now());
    // The other way round: one tab took a busy start for a slow device, and the older one then sees the
    // device draw the whole picture well. The device can draw it: that is what counts from then on.
    const mixed = fakeBrowser();
    const [calm, busy] = [await visit(mixed), await visit(mixed)];
    busy.onLevel({ ratio: 1, compass: false });
    busy.onLevel('off');
    assert.equal(kept(mixed).level, 'off');
    calm.onWell(true);
    assert.deepEqual([kept(mixed).level, kept(mixed).well], [null, true]);
    // The day is counted from the first thing learned in any of them: a tab that knew nothing when it
    // opened writes with the time of what is stored by now, not with its own.
    const two = fakeBrowser();
    const stale = await visit(two);
    two.store.set(KEPT_KEY, rememberLevel({ ratio: 2, compass: false }, release, now - 23 * hour)); // (the other tab's note)
    stale.onLevel('off');
    assert.deepEqual(kept(two), { level: 'off', well: false, at: now - 23 * hour });
    const early = fakeBrowser({ stored: rememberLevel({ ratio: 2, compass: false }, release, now - 2 * hour) });
    const mine = await visit(early);
    early.store.set(KEPT_KEY, rememberLevel({ ratio: 2, compass: false }, release, now - 5 * hour)); // (an earlier first time than this tab's)
    mine.onLevel({ ratio: 1, compass: false });
    assert.equal(kept(early).at, now - 5 * hour, 'the earlier of the two');
    early.store.set(KEPT_KEY, 'something else'); // (the storage was emptied or overwritten: this tab's own first time still counts)
    mine.onLevel('off');
    assert.deepEqual(kept(early), { level: 'off', well: false, at: now - 5 * hour });
    // A page left open into the next day: its first time is over, like everything else of that day. What
    // it learns now starts a new day (written with the old time, it would be forgotten before it was read).
    const long = fakeBrowser({ stored: rememberLevel({ ratio: 2, compass: false }, release, now - 23 * hour) });
    const open = await visit(long);
    const clock = Date.now;
    Date.now = () => clock() + 2 * hour;
    try {
      open.onLevel('off');
      assert.equal(recallLevel(long.store.get(KEPT_KEY), release, Date.now()), 'off', 'it counts now');
      assert.ok(recallDevice(long.store.get(KEPT_KEY), release, Date.now()).at >= now + 2 * hour, 'from now');
      assert.equal(load3dLater(fakeLoader(), release, long), false, 'and the next visit is not asked');
    } finally {
      Date.now = clock;
    }
    // A lighter picture belongs to its day. A page opened in that day's last hour, or left open, which
    // draws that picture well, or ends busy, after the day is over gives it no new day: nothing is
    // written, and the next visit starts with the whole picture, judged afresh.
    for (const [well, tell] of [[false, (tab) => tab.onWell(true)], [true, (tab) => tab.onWell(false)]]) {
      const old = fakeBrowser({ stored: rememberLevel({ ratio: 2, compass: false }, release, now - 23 * hour, well) });
      const tab = await visit(old);
      assert.deepEqual([tab.level, tab.well], [{ ratio: 2, compass: false }, well]);
      Date.now = () => clock() + 2 * hour;
      try {
        tell(tab);
        assert.equal(old.written, 0, 'nothing is written');
        const fresh = await visit(old);
        assert.deepEqual([fresh.level, fresh.well], [null, false]);
      } finally {
        Date.now = clock;
      }
    }
    // The same when another page, opened today, has written something meanwhile: the old page's picture
    // from yesterday, drawn well now, is not written over a heavier one learned today (the whole picture
    // a busy ending left, or today's first step). It is written over a lighter one: the device can draw it.
    for (const [mine, today, stays] of [
      [{ ratio: 2, compass: false }, (tab) => { tab.onWell(true); tab.onWell(false); }, [null, false]],
      [{ ratio: 1, compass: false }, (tab) => tab.onLevel({ ratio: 2, compass: false }), [{ ratio: 2, compass: false }, false]],
      [{ ratio: 2, compass: false }, (tab) => { tab.onLevel({ ratio: 2, compass: false }); tab.onLevel({ ratio: 1, compass: false }); }, [{ ratio: 2, compass: false }, true]],
    ]) {
      const days = fakeBrowser({ stored: rememberLevel(mine, release, now - 23 * hour) });
      const yesterdays = await visit(days);
      Date.now = () => clock() + 2 * hour;
      try {
        const todays = await visit(days);
        assert.deepEqual([todays.level, todays.well], [null, false]);
        today(todays);
        yesterdays.onWell(true);
        assert.deepEqual([kept(days).level, kept(days).well], stays);
        assert.ok(kept(days).at >= now + 2 * hour, 'counted from today');
      } finally {
        Date.now = clock;
      }
    }
    // The device's clock was two days ahead when the page opened, and is put right while the page is
    // open: what the page learns from then on is written with the time it is now, so it counts at once.
    const ahead = fakeBrowser();
    let wrong;
    Date.now = () => clock() + 48 * hour;
    try {
      wrong = await visit(ahead);
      wrong.onLevel({ ratio: 2, compass: false });
    } finally {
      Date.now = clock;
    }
    assert.equal(kept(ahead).at, null, 'a note from two days ahead is not believed');
    wrong.onLevel({ ratio: 1, compass: false });
    wrong.onLevel('off');
    assert.equal(kept(ahead).level, 'off');
    assert.ok(Math.abs(kept(ahead).at - Date.now()) < hour, 'written with the time it is now');
    assert.equal(load3dLater(fakeLoader(), release, ahead), false, 'and the next visit is not asked');
    // A clock that was set back a little (the note's first time lies three hours ahead) changes nothing:
    // the note is believed, and what the page learns is written with that same first time.
    const back = fakeBrowser({ stored: rememberLevel({ ratio: 2, compass: false }, release, now + 3 * hour) });
    const set = await visit(back);
    assert.deepEqual(set.level, { ratio: 2, compass: false });
    set.onLevel({ ratio: 1, compass: false });
    assert.deepEqual(kept(back), { level: { ratio: 1, compass: false }, well: false, at: now + 3 * hour });
    // What was remembered yesterday, or for another release, is not "drew well" today.
    for (const old of [rememberLevel(null, release, now - 25 * hour, true), rememberLevel(null, '?v=2026-12-01.1', now - hour, true)]) {
      const later = await visit(fakeBrowser({ stored: old }));
      assert.deepEqual([later.level, later.well], [null, false]);
    }
    // A new day's first good measure starts a new day.
    const next = fakeBrowser({ stored: rememberLevel(null, release, now - 25 * hour, true) });
    (await visit(next)).onWell(true);
    assert.ok(kept(next).well && kept(next).at >= now, 'written with today\'s time');
    // A storage that refuses to write: the page goes on, and tells the scene what it knows for this visit.
    const full = fakeBrowser({ storage: 'full' });
    const unkept = await visit(full);
    assert.doesNotThrow(() => { unkept.onWell(true); unkept.onWell(false); unkept.onLevel('off'); });
    assert.equal(full.store.size, 0);
  }
  // A browser that refuses its storage, or has no room in it: the page works, and remembers nothing.
  for (const storage of ['refused', 'full']) {
    const [view, page] = [fakeLoader(), fakeBrowser({ storage })];
    assert.equal(load3dLater(view, release, page), true, storage);
    await page.asked[0][1]();
    assert.equal(view.asked[0].level, null);
    assert.doesNotThrow(() => view.asked[0].onLevel('off'), storage);
    assert.equal(page.store.size, 0);
  }
  // A 3D jumper that cannot be shown is a note for whoever reads the console, never an error of the page.
  {
    const [view, page] = [fakeLoader(Promise.reject(new Error('no WebGL'))), fakeBrowser()];
    load3dLater(view, release, page);
    await assert.doesNotReject(page.asked[0][1]());
    assert.deepEqual(page.notes.map(([text, error]) => [text, error.message]), [['The 3D jumper is not shown; the drawing stays.', 'no WebGL']]);
  }
});

test('3D jumper: the drawing steps aside only through the classes the scene sets', () => {
  const css = read('css/freefall.css');
  assert.match(css, /\.ff-scene\.is-3d \.ff-jumper-side,\.ff-scene\.is-3d-compass \.ff-jumper-top\{visibility:hidden\}/);
  assert.match(css, /\.ff-3d\{[^}]*visibility:hidden/, 'the canvas shows nothing until the jumper is ready');
  assert.match(read('js/freefall/figure.js'), /ff-jumper ff-jumper-\$\{(kind|camera)\}/, 'the drawing still carries those classes');
  // The canvas itself. Every rule that names it, by its selector (the innermost blocks, so a rule inside
  // "@media" counts too): a rule added for it later must be looked at here.
  const all = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g)]
    .map(([, selector, body]) => [selector.trim(), body.split(';').map((line) => line.trim()).filter(Boolean).sort()]);
  const naming = (name) => [...new Set(all.filter(([selector]) => name.test(selector)).map(([s]) => s))].sort();
  const of = (selector) => all.filter(([s]) => s === selector).map(([, lines]) => lines);
  // Everything in this stylesheet that can hide what it styles, rule by rule: a rule added later that hides
  // a jumper or the canvas, by whatever selector, is noticed here and must be looked at.
  const hides = (line) => /^(visibility|opacity|content-visibility|clip|clip-path|mask|mask-image|filter)\s*:/.test(line) || /^display\s*:\s*none$/.test(line);
  assert.deepEqual(all.flatMap(([selector, lines]) => lines.filter(hides).map((line) => `${selector} { ${line} }`)).sort(), [
    '.ff-3d { visibility:hidden }',
    '.ff-air circle.is-deflected { opacity:1 }',
    '.ff-caption { display:none }',
    '.ff-compass-ring { opacity:.9 }',
    '.ff-main h1 br { display:none }',
    '.ff-motion-note[hidden] { display:none }',
    '.ff-scene .ff-over { visibility:hidden }',
    '.ff-scene.is-3d .ff-3d { visibility:visible }',
    '.ff-scene.is-3d .ff-jumper-side,.ff-scene.is-3d-compass .ff-jumper-top { visibility:hidden }',
    '.ff-scene.is-3d .ff-over { visibility:visible }',
    '.ff-scene.is-3d svg:not(.ff-over) .ff-compass-label { visibility:hidden }',
    '.ff-strip { display:none }',
    '.ff-tip[hidden] { display:none }',
    'from { opacity:0 }',
    'from { opacity:0 }',
  ]);
  // What lies over what. The canvas shows above the drawing because it is taken out of the page's own
  // order (position) and comes after the drawing in the page, and the drawing itself is left in that
  // order; the layer with the compass's label comes after the canvas. So: every rule of this stylesheet
  // that takes what it styles out of the page's order, or gives it a rank there. A rule added later (a
  // drawing lifted above the canvas would cover the 3D jumper with the compass's disc and the air's
  // dots) is noticed here and must be looked at.
  const stacks = (line) => /^(position|z-index)\s*:/.test(line);
  assert.deepEqual(all.flatMap(([selector, lines]) => lines.filter(stacks).map((line) => `${selector} { ${line} }`)).sort(), [
    '.ff-3d { position:absolute }',
    '.ff-motion-note { position:absolute }',
    '.ff-scene .ff-over { position:absolute }',
    '.ff-scene { position:relative }',
    '.ff-scene-box { position:relative }',
    '.ff-stage { position:relative }',
    '.ff-stage { position:sticky }',
    '.ff-stage { z-index:4 }',
    '.ff-tip { position:relative }',
    '.ff-tip-close { position:absolute }',
  ]);
  assert.deepEqual(of('.ff-scene svg'), [['aspect-ratio:400/260', 'display:block', 'height:auto', 'width:100%']], 'the drawing is sized, and nothing else: it stays under the canvas');
  // The canvas is styled through its class alone, and the drawn jumper's own rule only gives its colours.
  assert.deepEqual(naming(/(^|[\s>+~,(])canvas(?![\w-])/), []);
  assert.deepEqual(naming(/\.ff-jumper(?![\w-])/), ['.ff-jumper']);
  assert.ok(of('.ff-jumper').flat().every((line) => /^--[\w-]+:#[0-9A-Fa-f]{6}$/.test(line)), JSON.stringify(of('.ff-jumper')));
  assert.deepEqual(naming(/\.ff-3d(?![\w-])/), ['.ff-3d', '.ff-scene.is-3d .ff-3d']);
  // The drawn jumpers are hidden, and kept a moment longer while the canvas comes in, only under the
  // scene's two classes: the moment a class is taken away, its drawing is back, with no wait.
  const drawn = '.ff-scene.is-3d .ff-jumper-side,.ff-scene.is-3d-compass .ff-jumper-top';
  assert.deepEqual(naming(/\.ff-jumper-(side|top)(?![\w-])/), [drawn]);
  assert.deepEqual(of(drawn), [['visibility:hidden'], ['transition:visibility 0s .3s']]);
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{[^}]*\}\s*\.ff-scene\.is-3d \.ff-jumper-side,\.ff-scene\.is-3d-compass \.ff-jumper-top\{transition:visibility 0s \.3s\}/);
  // The layer above the canvas lies over the whole scene, takes no tap, and shows only while the 3D jumper does.
  assert.deepEqual(naming(/\.ff-over(?![\w-])/), ['.ff-over .ff-compass-ring', '.ff-scene .ff-over', '.ff-scene.is-3d .ff-over', '.ff-scene.is-3d svg:not(.ff-over) .ff-compass-label', '.ff-scene.is-3d svg:not(.ff-over) .ff-compass-ring']);
  assert.deepEqual(of('.ff-scene .ff-over'), [['height:100%', 'inset:0', 'pointer-events:none', 'position:absolute', 'visibility:hidden']]);
  assert.deepEqual(of('.ff-scene.is-3d .ff-over'), [['visibility:visible']]);
  // It lies over the whole scene, takes no tap or click from the page, and is hidden...
  assert.deepEqual(of('.ff-3d'), [['height:100%', 'inset:0', 'pointer-events:none', 'position:absolute', 'visibility:hidden', 'width:100%']]);
  assert.match(css, /\.ff-scene\{position:relative\}/, 'the scene is what "inset:0" measures from');
  // ...until the scene has the class: then it shows (softly, where the visitor allows movement).
  assert.deepEqual(of('.ff-scene.is-3d .ff-3d'), [['visibility:visible'], ['animation:ff-3d-in .3s ease-out']]);
  assert.match(css, /@media \(prefers-reduced-motion:no-preference\)\{\s*\.ff-scene\.is-3d \.ff-3d\{animation:ff-3d-in \.3s ease-out\}/);
  assert.match(css, /@keyframes ff-3d-in\{from\{opacity:0\}\}/, 'the soft start ends fully shown');
  assert.match(read('js/freefall/3d/scene.js'), /canvas\.className = 'ff-3d';/);
  // The compass's label and ring line lie above the canvas while it shows, and are then not drawn twice.
  assert.match(css, /\.ff-scene \.ff-over\{[^}]*position:absolute[^}]*visibility:hidden/);
  assert.match(css, /\.ff-scene\.is-3d \.ff-over\{visibility:visible\}/);
  assert.match(css, /\.ff-over \.ff-compass-ring\{fill:none\}/);
  assert.match(css, /\.ff-scene\.is-3d svg:not\(\.ff-over\) \.ff-compass-label\{visibility:hidden\}/);
  assert.match(css, /\.ff-scene\.is-3d svg:not\(\.ff-over\) \.ff-compass-ring\{stroke:none\}/);
});

/** The page's view with only what the 3D hand-over touches: the scene's class names, and figures that note how they were last seen. */
function fakeView() {
  const classes = new Set();
  const figure = { seen: null, update(pose, view) { this.seen = view; }, capsules: () => [] };
  const view = Object.assign(Object.create(FreefallView.prototype), {
    scene: { classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } },
    figure, topFigure: { update() {} }, dots: [], dotNodes: [], bounds: { left: -200, top: -130, width: 400, height: 260 },
    three: null, frame3d: null, over: { the: 'layer above the canvas' },
  });
  return { view, classes: () => [...classes].sort() };
}
/** A stand-in for 3d/scene.js: it notes what it is asked, and fails where the test tells it to. */
function fakeScene({ compass = true, refuse = null, endsWhileMade = false } = {}) {
  const seen = { frames: [], disposed: 0, options: null };
  const api = {
    compass,
    above: 10,
    fault: null,
    draw(frame) { seen.frames.push(frame); if (api.fault) throw api.fault; },
    dispose() { seen.disposed += 1; },
  };
  const createScene3d = async (options) => {
    seen.options = options;
    if (refuse) throw refuse;
    if (endsWhileMade) options.onLost('lost');
    return api;
  };
  return { api, seen, from: async () => ({ createScene3d }) };
}
const still = { pose: { ...NEUTRAL, look: 0 }, state: createState(), dt: 0 };

test('3D jumper: it takes the drawing\'s place only when it works, showing the frame the drawing shows', async () => {
  const { view, classes } = fakeView();
  const { api, seen, from } = fakeScene();
  const turned = { ...createState(), heading: 40, x: 30, y: -20 };
  view.draw({ pose: { ...NEUTRAL, legs: 1, look: 0 }, state: turned, dt: 0 });
  assert.deepEqual(classes(), [], 'the drawing shows until the 3D jumper is ready');
  assert.equal(view.figure.seen.above, 0, 'and is seen from the side');
  const levels = [];
  assert.equal(await view.load3d({ level: { ratio: 1, compass: true }, onLevel: (level) => levels.push(level), from }), api);
  assert.deepEqual(classes(), ['is-3d', 'is-3d-compass']);
  // The scene was asked for with the page's own measures, and its canvas goes under the compass's label.
  const { host, before, scene, figureSize, compass, level } = seen.options;
  assert.equal(host, view.scene);
  assert.equal(before, view.over);
  assert.deepEqual([scene, figureSize, compass.radius, compass.size, level], [SCENE, 1.9, COMPASS.radius, COMPASS.size, { ratio: 1, compass: true }]);
  // It starts with the frame the drawing shows, not an empty picture; that frame says nothing about speed.
  assert.equal(seen.frames.length, 1);
  assert.deepEqual(seen.frames[0], { pose: { ...NEUTRAL, legs: 1, look: 0 }, view: { heading: 40, tilt: 0, rock: 0, x: 30, y: -20 }, moving: false, time: undefined });
  // From then on every frame goes to it, with the time the browser gave the frame.
  view.draw({ pose: still.pose, state: turned, dt: 1 / 60, now: 1234.5 });
  assert.deepEqual([seen.frames.length, seen.frames[1].moving, seen.frames[1].time], [2, true, 1234.5]);
  assert.equal(view.figure.seen.above, 10, 'the drawing, which the air flows round, is now seen from the 3D jumper\'s height');
  // A device that cannot draw the picture well: the compass goes back to its drawing first, and the
  // level is remembered for its next visit.
  api.compass = false;
  seen.options.onChange({ ratio: 2, compass: false }, true);
  assert.deepEqual(classes(), ['is-3d']);
  assert.deepEqual(levels, [{ ratio: 2, compass: false }]);
  // Still too slow: the whole drawing is back, and that is remembered too.
  seen.options.onLost('slow');
  assert.deepEqual([classes(), view.three, levels], [[], null, [{ ratio: 2, compass: false }, 'off']]);
  view.draw(still);
  assert.equal(seen.frames.length, 2, 'and no frame goes to the scene any more');
});

test('3D jumper: a device that was only busy loses the picture for this visit, and nothing is remembered', async () => {
  const { view, classes } = fakeView();
  const { api, seen, from } = fakeScene();
  const levels = [];
  view.draw(still);
  await view.load3d({ onLevel: (level) => levels.push(level), from });
  // The scene says the step does not last (3d/speed.js judge): the page shows it all the same...
  api.compass = false;
  seen.options.onChange({ ratio: 2, compass: false }, false);
  assert.deepEqual(classes(), ['is-3d'], 'the compass\'s drawing is back');
  seen.options.onChange({ ratio: 1, compass: false }, false);
  seen.options.onLost('busy');
  assert.deepEqual([classes(), view.three], [[], null], 'and then the whole drawing');
  // ...and its next visit starts with the whole picture again.
  assert.deepEqual(levels, [], 'nothing is remembered');
  // A scene that was ended from outside tells the page the same way: the drawing is never left hidden.
  const other = fakeScene();
  await view.load3d({ onLevel: (level) => levels.push(level), from: other.from });
  assert.deepEqual(classes(), ['is-3d', 'is-3d-compass']);
  other.seen.options.onLost('ended');
  assert.deepEqual([classes(), view.three, levels], [[], null, []]);
});

test('3D jumper: whatever fails, the drawing shows and the simulator goes on', async () => {
  // The scene cannot be made (no 3D in this browser, a file that did not arrive, a lost graphics context).
  {
    const { view, classes } = fakeView();
    view.draw(still);
    await assert.rejects(view.load3d({ from: fakeScene({ refuse: new Error('no WebGL') }).from }), /no WebGL/);
    assert.deepEqual([classes(), view.three], [[], null]);
    view.draw(still);
  }
  // The scene ended while it was being made, yet something was handed back: it is not shown.
  {
    const { view, classes } = fakeView();
    view.draw(still);
    await assert.rejects(view.load3d({ from: fakeScene({ endsWhileMade: true }).from }), /ended before/);
    assert.deepEqual([classes(), view.three], [[], null], 'the drawing is not hidden behind a dead canvas');
  }
  // A fault while a frame is drawn: the drawing is back in that same frame, and the frame is finished.
  {
    const { view, classes } = fakeView();
    const { api, seen, from } = fakeScene();
    view.draw(still);
    await view.load3d({ from });
    api.fault = new Error('the graphics chip gave up');
    const logged = console.error;
    console.error = () => {};
    try {
      view.draw({ ...still, dt: 1 / 60, now: 16 });
    } finally {
      console.error = logged;
    }
    assert.deepEqual([classes(), view.three, seen.disposed], [[], null, 1]);
    view.draw({ ...still, dt: 1 / 60, now: 32 });
    assert.equal(seen.frames.length, 2, 'nothing more goes to the broken scene');
    assert.equal(view.figure.seen.above, 0);
    // And 3D may be asked for again: the answer is a new scene, never the broken one.
    const next = fakeScene();
    assert.equal(await view.load3d({ from: next.from }), next.api);
    assert.deepEqual([classes(), view.three], [['is-3d', 'is-3d-compass'], next.api]);
  }
  // A graphics context lost later: the drawing is back, and the device is not written off as slow.
  {
    const { view, classes } = fakeView();
    const { seen, from } = fakeScene();
    const levels = [];
    view.draw(still);
    await view.load3d({ from, onLevel: (level) => levels.push(level) });
    seen.options.onLost('lost');
    assert.deepEqual([classes(), view.three, levels], [[], null, []]);
  }
});

test('3D jumper: a scene that fails while it is made leaves nothing behind and hands nothing out', async () => {
  // Every wait of the making goes through whole(), which ends at once when the scene fails. (The scene
  // itself is run, with a stand-in for the graphics chip, in freefall3d-scene.test.js.)
  const life = createLife();
  const order = [];
  life.onEnd(() => order.push('first given'));
  life.onEnd(() => { throw new Error('one that throws'); });
  life.onEnd(() => order.push('last given'));
  assert.equal(await life.whole(Promise.resolve(7)), 7);
  const never = new Promise(() => {});
  const waiting = life.whole(never);
  life.fail('The graphics context was lost.');
  life.fail('a second reason');
  await assert.rejects(waiting, /graphics context was lost/, 'a wait that would never end, ends');
  await assert.rejects(life.whole(Promise.resolve(8)), /graphics context was lost/, 'and nothing goes on afterwards, even if what was waited for arrived');
  assert.throws(() => life.check(), /graphics context was lost/);
  const logged = console.error;
  console.error = () => {};
  try {
    life.end();
    life.end();
  } finally {
    console.error = logged;
  }
  assert.deepEqual(order, ['last given', 'first given'], 'everything is taken back once, the last first, even when one of them throws');
  assert.equal(life.over, true);
  const done = createLife();
  done.end();
  assert.throws(() => done.check(), /ended/);
  await assert.rejects(done.whole(Promise.resolve(1)), /ended/);

  // How scene.js uses it, read in its text: these are rules about the order of its lines.
  const scene = read('js/freefall/3d/scene.js');
  assert.ok(scene.includes('async function prepare('));
  const making = scene.slice(scene.indexOf('async function prepare('));
  /** Where a text of the making begins; it must be there (a text that is missing would come "before" everything). */
  const at = (text) => { const i = text instanceof RegExp ? making.search(text) : making.indexOf(text); assert.ok(i >= 0, `scene.js still has: ${text}`); return i; };
  assert.ok(at("addEventListener('webglcontextlost'") < at('await '), 'a lost context is listened for before the first wait');
  assert.ok(at('onShaderError =') < at('await '), 'and so is a part of the picture that cannot be made');
  const waits = making.match(/await [^;]+;/g);
  assert.ok(waits.length >= 6);
  for (const wait of waits) assert.match(wait, /^await (whole|life\.whole)\(/, `"${wait}" can be cut short`);
  assert.match(making, /state\.last = REST;\s*render\(\);\s*proven\(\);/, 'one whole frame is drawn and checked before the jumper is handed out');
  assert.ok(at(/state\.last = REST;\s*render\(\);\s*proven\(\);/) < at('shown = true;'), 'and only after that frame does a failure give the drawing back, not end the making');
  assert.match(scene, /catch \(error\) \{[^}]*life\.end\(\);\s*throw error;/s, 'a making that fails takes everything back');
  assert.match(scene, /renderer\.forceContextLoss\(\); \} catch [^\n]*\n\s*try \{ renderer\.dispose\(\); \} finally \{ canvas\.remove\(\); \}/, 'the graphics memory is given back, and the canvas removed whatever happens');
  assert.match(scene, /function show\(\) \{\s*try \{\s*render\(\);\s*proven\(\);\s*return true;\s*\} catch \(error\) \{\s*console\.error\(error\);\s*stop\('lost'\);/, 'a frame that fails later gives the drawing back');
  assert.ok(!/[^.\w]render\(\);/.test(making.replace(/function show\(\) \{[\s\S]*?\n  \}/, '').replace(/state\.last = REST;\s*render\(\);/, '')), 'later frames are only drawn through show()');
});

test('3D jumper: once the jumper holds still the picture is the same, and nothing more is drawn', () => {
  // A number that has all but vanished is zero from either side.
  const at = (rock, legs = 0) => pictureOf({ pose: { ...NEUTRAL, legs, look: 0 }, view: { heading: 12.3, tilt: 0, rock, x: 5, y: 5 } });
  assert.equal(at(-1e-9), at(1e-9));
  assert.equal(at(-3e-323), at(0));
  assert.equal(at(0, -1e-7), at(0, 1e-7));
  assert.ok(!at(-1e-9).includes('-0.0'), at(-1e-9));
  assert.notEqual(at(0.02), at(0), 'a change that can be seen is another picture');
  assert.notEqual(positionOf({ ...NEUTRAL, arch: 0.002 }), positionOf(NEUTRAL));
  assert.equal(positionOf(NEUTRAL), positionOf({ ...NEUTRAL, look: 0 }), 'a position without a look is one that looks ahead');
  for (const part of ['legs', 'arms', 'arch', 'turn', 'look']) {
    assert.notEqual(positionOf({ ...NEUTRAL, look: 0, [part]: 0.002 }), positionOf({ ...NEUTRAL, look: 0 }), `${part}: a change that can be seen is another position (the head looks before the body turns)`);
  }

  // The simulator itself: every button held for five seconds, let go, and left alone. (After "Selar
  // menos" the body's rocking dies away but never reaches zero: it swings to and fro across it.)
  const dt = 1 / 60;
  for (const { id } of CONTROLS) {
    let now = { shown: { ...NEUTRAL, look: 0 }, state: createState() };
    const pictures = [];
    const play = (pose, seconds) => {
      for (let t = 0; t < seconds; t += dt) {
        now = advance(now, pose, dt);
        pictures.push(pictureOf({ pose: now.shown, view: frameView(now.state) }));
      }
    };
    play(toggle(NEUTRAL, id), 5);
    assert.ok(new Set(pictures).size > 100, `${id}: the picture moves while the button is held`);
    pictures.length = 0;
    play({ ...NEUTRAL }, 60);
    const late = pictures.slice(30 * 60);
    assert.equal(new Set(late).size, 1, `${id}: half a minute after letting go, every frame is the same picture`);
  }
  const scene = read('js/freefall/3d/scene.js');
  assert.match(scene, /if \(pictureOf\(state\.last\) === state\.drawn\) \{\s*speed\.reset\(\);[^\n]*\n\s*return;/, 'a picture already there is not drawn again');
  assert.match(scene, /state\.drawn = pictureOf\(state\.last\); \/\/ only now/, 'and it counts as there only once it was drawn to the end');
});

test('3D jumper: it wears every part of the 3D gear page, taken from that page', () => {
  assert.deepEqual([...WORN].sort(), PARTS.map((p) => p.id).sort(), 'a part added to the gear page must be worn here too');
  for (const id of PACK_PARTS) assert.ok(RIG_PARTS.includes(id), id);
  // The container and what lies on its back bend with the back as one pack: these parts, by name.
  assert.deepEqual([...PACK_PARTS], ['container', 'reservePinFlap', 'mainPinFlap', 'boc', 'mainHandle', 'mainPin', 'mainLoop', 'bridle', 'reservePin', 'reserveLoop', 'seal', 'aad', 'skyhook']);
  const wear = read('js/freefall/3d/wear.js');
  assert.match(wear, /import \* as model from '\.\.\/\.\.\/gear3d\/model\.js'/);
  // Nothing of the gear is drawn again: the simulator's own files make no shapes for it.
  for (const file of ['wear.js', 'wearfit.js', 'scene.js', 'pose.js', 'body.js']) {
    const code = read(`js/freefall/3d/${file}`).replace(/new THREE\.SphereGeometry\(10, 32, 16\)/, ''); // the sky that lights the scene
    assert.ok(!/new THREE\.\w+Geometry\(/.test(code.replace(/new THREE\.BufferGeometry\(\)/g, '')), `${file} builds no shape of its own`);
  }
});

test('3D jumper: the gear page\'s gear is still the gear this person was baked and fitted for', () => {
  const { rig, parts } = buildRig();
  rig.updateMatrixWorld(true);
  // The bake pressed the suit under the rig as it was then, and wear.js places the helmet, goggles, chin
  // cup and altimeter by that gear's measures. A part whose shape changed on the gear page shows here.
  const now = rigPrint(THREE, parts, WORN);
  const changed = WORN.filter((id) => now[id] !== meta.rig[id]);
  assert.deepEqual(changed, [], `these parts changed on the 3D gear page since the person was baked: ${changed.join(', ')}. Bake the person again (README, "The realistic 3D jumper"), and for a helmet, goggles or altimeter also check their numbers in js/freefall/3d/wear.js.`);
  assert.deepEqual(Object.keys(meta.rig).sort(), [...WORN].sort());
  // The print is of the shape: a part that moves or changes by a millimetre has another one.
  const print = () => rigPrint(THREE, parts, ['seal']).seal;
  const before = print();
  parts.seal.position.x += 0.001;
  rig.updateMatrixWorld(true);
  assert.notEqual(print(), before);
  parts.seal.position.x -= 0.001;
  rig.updateMatrixWorld(true);
  assert.equal(print(), before);

  // What wear.js counts on without measuring it.
  const box = (o) => new THREE.Box3().setFromObject(o);
  const near = (a, b, text) => assert.ok(Math.abs(a - b) < 0.0006, `${text}: ${a.toFixed(4)}, not ${b}`);
  const helmet = parts.helmet.children;
  assert.equal(helmet.length, 6, 'the helmet is three pieces, then the chin cup and its two straps');
  const [cup, strapA, strapB] = helmet.slice(3).map(box);
  near(box(helmet[0]).max.y, 1.666 + 0.121, 'the top of the helmet');
  near((cup.min.x + cup.max.x) / 2, 0, 'the chin cup is in the middle');
  assert.ok(cup.max.y < 1.6 && cup.min.z > 0.03, 'under the face, in front');
  near(strapA.min.x, -strapB.max.x, 'its two straps are a pair');
  assert.ok(strapA.min.z < 0.004 && strapA.max.z > 0.05, 'that run from the helmet (z 0.004) to the cup\'s ends (z 0.05)');
  near(box(parts.goggles).getCenter(new THREE.Vector3()).y, 1.672, 'the goggles\' height');
  assert.equal(parts.altimeter.children.length, 1, 'the altimeter is one group');
  // The rig's pieces are drawn as a few meshes: none may carry a picture (their picture coordinates are
  // not taken along), and all are the same kind of material.
  for (const id of RIG_PARTS) {
    parts[id].traverse((o) => {
      if (!o.isMesh) return;
      assert.equal(o.material.type, 'MeshStandardMaterial', id);
      assert.equal(o.material.map, null, `${id} has no picture on it`);
      assert.ok(o.geometry.getAttribute('normal'), `${id} has normals`);
    });
  }
});

/** Triangles of the worn rig that face the way their corners' normals say, and those that face the other way. */
function facing(group) {
  let [right, wrong] = [0, 0];
  const [a, b, c, n, m] = [0, 0, 0, 0, 0].map(() => new THREE.Vector3());
  group.traverse((o) => {
    if (!o.isMesh) return;
    const [position, normal, index] = [o.geometry.getAttribute('position'), o.geometry.getAttribute('normal'), o.geometry.index];
    for (let i = 0; i < index.count; i += 3) {
      const [ia, ib, ic] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      a.fromBufferAttribute(position, ia); b.fromBufferAttribute(position, ib); c.fromBufferAttribute(position, ic);
      n.copy(b).sub(a).cross(m.copy(c).sub(a));
      m.fromBufferAttribute(normal, ia).add(a.fromBufferAttribute(normal, ib)).add(b.fromBufferAttribute(normal, ic));
      if (n.lengthSq() < 1e-16 || m.lengthSq() < 1e-8) continue;
      if (n.dot(m) > 0) right += 1; else wrong += 1;
    }
  });
  return { right, wrong };
}

test('3D jumper: the rig, helmet, goggles and altimeter are put on the body, and move with its bones', async () => {
  const jumper = buildJumper(meta, bin);
  const built = buildRig();
  let points = 0;
  let triangles = 0;
  built.rig.updateMatrixWorld(true);
  for (const id of RIG_PARTS) built.parts[id].traverse((o) => { if (o.isMesh) { points += o.geometry.getAttribute('position').count; triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3; } });
  let pauses = 0;
  const worn = await wearRig({ jumper, built, pause: async () => { pauses += 1; } });
  assert.deepEqual([worn.stats.vertices, worn.stats.triangles], [points, triangles], 'every point and triangle of the gear page\'s rig is worn, once');
  assert.ok(worn.stats.meshes <= 40 && worn.stats.pieces >= 100, 'as a few meshes, not one for each piece');
  assert.ok(pauses > 200, `the long work stops for the page often (${pauses} times)`);
  assert.equal(worn.group.parent, jumper.root);
  // Every point is held by bones that exist, fully.
  for (const mesh of worn.group.children) {
    assert.ok(mesh.isSkinnedMesh && mesh.skeleton === jumper.skeleton && mesh.frustumCulled === false);
    const [bones, weights, position] = ['skinIndex', 'skinWeight', 'position'].map((name) => mesh.geometry.getAttribute(name));
    for (let i = 0; i < position.count; i += 1) {
      const sum = weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
      assert.ok(Math.abs(sum - 1) < 1e-4, `a point of the rig is held ${sum}`);
      assert.ok(Math.max(bones.getX(i), bones.getY(i), bones.getZ(i), bones.getW(i)) < meta.bones.length);
      assert.ok(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i)));
    }
  }
  // The work can be stopped from outside (the scene ended meanwhile).
  await assert.rejects(wearRig({ jumper: buildJumper(meta, bin), built: buildRig(), pause: async () => { throw new Error('the scene ended'); } }), /scene ended/);

  // A piece the gear page mirrors would be worn inside out, were its triangles not turned back.
  const plain = facing(worn.group);
  assert.ok(plain.right > 120_000 && plain.wrong < 500, JSON.stringify(plain));
  const mirror = buildRig();
  let turned = 0;
  mirror.parts.reserveHandle.traverse((o) => { if (o.isMesh) turned += o.geometry.index.count / 3; });
  mirror.parts.reserveHandle.scale.x = -1;
  assert.ok(turned > 1000);
  assert.deepEqual(facing((await wearRig({ jumper: buildJumper(meta, bin), built: mirror })).group), plain, 'a mirrored handle faces outward as before');

  // The head gear: the helmet's top the padding's thickness above the head, the goggles at the eyes, the chin cup on the chin.
  const { palm } = makeAfterPose(jumper);
  const [shell, , , cup, ...straps] = built.parts.helmet.children;
  const widthOf = (o) => { const b = new THREE.Box3().setFromObject(o); return b.max.x - b.min.x; };
  const asBuilt = widthOf(shell);
  const lensOf = (rig) => { const found = []; rig.parts.goggles.traverse((o) => { if (o.isMesh && o.material.transparent) found.push(o.material.opacity); }); return found; };
  const lensAsBuilt = lensOf(built);
  const lensOfGearPage = [];
  built.parts.goggles.traverse((o) => { if (o.isMesh && o.material.transparent) lensOfGearPage.push(o.material); });
  const head = wearHeadGear({ jumper, built });
  const altimeter = wearAltimeter({ jumper, built, palm });
  jumper.root.updateMatrixWorld(true);
  const box = (o) => new THREE.Box3().setFromObject(o);
  assert.equal(head.parent, jumper.bones.head, 'the head gear turns with the head');
  assert.ok(Math.abs(box(shell).max.y - (meta.head.top + 0.024)) < 0.001);
  assert.ok(Math.abs(box(built.parts.goggles).getCenter(new THREE.Vector3()).y - meta.head.eye[1]) < 0.001);
  const [restY, restZ] = meta.head.chin.rest;
  const chin = box(cup);
  assert.ok(chin.min.y < restY && restY < chin.max.y && chin.min.z < restZ && restZ < chin.max.z && Math.abs(chin.min.x + chin.max.x) < 0.001, 'the chin lies in the cup');
  // Its two straps come down from the helmet to the cup's ends: each begins inside the helmet and ends
  // at the cup. (Slanted the other way, they would end in the air beside the chin.)
  const pointsOf = (o) => {
    const points = [];
    o.traverse((m) => { if (m.isMesh) for (let at = m.geometry.getAttribute('position'), i = 0; i < at.count; i += 1) points.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld)); });
    return points;
  };
  const onCup = pointsOf(cup);
  assert.equal(straps.length, 2, 'two chin straps');
  for (const strap of straps) {
    const short = Math.min(...pointsOf(strap).map((p) => Math.min(...onCup.map((q) => p.distanceTo(q)))));
    assert.ok(short < 0.008, `a chin strap ends ${(short * 1000).toFixed(0)} mm from the chin cup`);
    assert.ok(box(strap).max.y > box(shell).min.y + 0.01, 'and it begins inside the helmet');
  }
  assert.ok(Math.abs(widthOf(shell) - asBuilt * 0.92) < 0.001, 'the helmet is narrowed 8% for a real head');
  // Front to back: the helmet covers the back of the head, with room for its padding, and stops short of
  // the tip of the nose; the goggles lie right before the eyes.
  const [backOfHead, tipOfNose] = meta.head.box[2];
  assert.ok(box(shell).min.z < backOfHead - 0.01 && box(shell).max.z < tipOfNose, `the helmet reaches from ${box(shell).min.z.toFixed(3)} to ${box(shell).max.z.toFixed(3)}, the head from ${backOfHead} to ${tipOfNose}`);
  const before = box(built.parts.goggles).max.z - meta.head.eyeFront;
  assert.ok(before > 0.005 && before < 0.03, `the goggles' front is ${(before * 1000).toFixed(0)} mm before the eyes`);
  // All of it is on the head: the helmet, the student's radio on it, and the goggles.
  for (const id of ['helmet', 'radio', 'goggles']) {
    let on = false;
    for (let o = built.parts[id]; o; o = o.parent) on ||= o === head;
    assert.ok(on, `the ${id} is on the head`);
  }
  // The goggles' lens is clearer here than on the gear page, so the eyes show; that page's own lens is left as it is.
  assert.ok(lensAsBuilt.length >= 1 && lensAsBuilt.every((opacity) => opacity > 0.2));
  assert.deepEqual(lensOf(built), lensAsBuilt.map(() => 0.14));
  assert.deepEqual(lensOfGearPage.map((material) => material.opacity), lensAsBuilt, 'the jumper wears a copy: the material the gear page made is not changed');
  assert.deepEqual(lensOf(buildRig()), lensAsBuilt, 'a rig built afterwards has the gear page\'s lens');
  // The altimeter: on the left forearm, near the wrist, and it turns with the forearm.
  assert.equal(altimeter.parent, jumper.bones.lowerarm_twist_l);
  const dial = box(altimeter).getCenter(new THREE.Vector3());
  const [wrist, elbow] = [jumper.joints['l-hand'], jumper.joints['l-elbow']];
  assert.ok(dial.x > 0.3 && dial.distanceTo(wrist) < 0.09 && dial.distanceTo(elbow) > 0.12, `the altimeter is at ${dial.toArray().map((x) => x.toFixed(3))}`);
  // Its dial is on the back of the wrist (the side the back of the hand is on), where the jumper reads it:
  // its pieces, all but the strap that goes round, lie on that side of the forearm.
  const backOfHand = palm.l.clone().negate();
  const sides = [];
  altimeter.traverse((o) => { if (o.isMesh) sides.push(box(o).getCenter(new THREE.Vector3()).sub(wrist).dot(backOfHand)); });
  assert.ok(sides.length >= 5 && sides.filter((side) => side > 0.03).length >= sides.length - 1, `the altimeter's pieces lie ${sides.map((side) => (side * 1000).toFixed(0))} mm toward the back of the hand`);
  // Its size: the gear page's altimeter is made for that page's forearm, 42 mm thick. This body's sleeve is
  // thicker, and the altimeter is larger by the same share, the same in every direction; on a far thicker
  // sleeve it would be 18% larger and no more.
  const share = (meta.sleeve.mean + meta.sleeve.p80) / 2 / 0.042;
  assert.ok(share > 1.05 && share < 1.18, `this sleeve is ${share.toFixed(2)} times as thick as the gear page's forearm`);
  for (const grown of altimeter.getWorldScale(new THREE.Vector3()).toArray()) assert.ok(Math.abs(grown - share) < 1e-9, `the altimeter is ${grown} times the gear page's size`);
  // And that size fits, measured on what is drawn: the band goes round the sleeve, not through the arm and
  // not free of it. From the forearm's bone, the round part of the band (under the arm and at its sides) is
  // one ring round that bone; it lies outside the middle of the sleeve's cloth under it and inside the
  // cloth's loosest fold, and most of that cloth is inside it. (The sleeve is loose and hangs to one side,
  // so some of its folds do come through the band.)
  {
    const along = wrist.clone().sub(elbow).normalize();
    const out = backOfHand.clone().addScaledVector(along, -backOfHand.dot(along)).normalize();
    const across = new THREE.Vector3().crossVectors(along, out);
    const about = (p) => {
      const d = p.clone().sub(wrist);
      return { t: d.dot(along), r: Math.hypot(d.dot(across), d.dot(out)), turn: Math.abs(Math.atan2(d.dot(across), d.dot(out))) * 180 / Math.PI };
    };
    const bands = [];
    altimeter.traverse((o) => {
      if (!o.isMesh) return;
      const places = o.geometry.getAttribute('position');
      const points = Array.from({ length: places.count }, (_, i) => about(new THREE.Vector3().fromBufferAttribute(places, i).applyMatrix4(o.matrixWorld)));
      if (points.some((p) => p.turn > 170)) bands.push(points);
    });
    assert.equal(bands.length, 1, 'one piece of the altimeter goes round the arm: its band');
    const round = bands[0].filter((p) => p.turn > 70).map((p) => p.r);
    const [inner, outer] = [Math.min(...round), Math.max(...round)];
    const [from, to] = [Math.min(...bands[0].map((p) => p.t)), Math.max(...bands[0].map((p) => p.t))];
    const suit = jumper.meshes.suit;
    const cloth = [];
    const drawn = new THREE.Vector3();
    for (let i = 0; i < suit.geometry.getAttribute('position').count; i += 1) {
      const p = about(suit.getVertexPosition(i, drawn).applyMatrix4(suit.matrixWorld));
      if (drawn.x > 0.25 && p.r < 0.09 && p.t >= from && p.t <= to) cloth.push(p);
    }
    const radii = cloth.map((p) => p.r).sort((a, b) => a - b);
    const [middle, loosest] = [radii[Math.floor(radii.length / 2)], radii.at(-1)];
    const beside = cloth.filter((p) => p.turn > 70);
    const through = beside.filter((p) => p.r > outer).length / beside.length;
    const mm = (x) => (x * 1000).toFixed(1);
    assert.ok(outer - inner < 0.006, `the band's round part lies ${mm(inner)} to ${mm(outer)} mm from the forearm's bone: it is not a ring round that bone`);
    assert.ok(cloth.length > 30 && inner > middle + 0.003 && outer < loosest - 0.003 && through < 0.4,
      `the band lies ${mm(inner)} to ${mm(outer)} mm from the forearm's bone; the ${cloth.length} points of the sleeve under it: middle ${mm(middle)}, loosest ${mm(loosest)} mm, ${(through * 100).toFixed(0)}% of them through the band`);
  }
  const thick = buildJumper(meta, bin);
  thick.meta = { ...meta, sleeve: { ...meta.sleeve, mean: 0.06, p80: 0.07 } };
  const large = wearAltimeter({ jumper: thick, built: buildRig(), palm: makeAfterPose(thick).palm });
  thick.root.updateMatrixWorld(true);
  for (const grown of large.getWorldScale(new THREE.Vector3()).toArray()) assert.ok(Math.abs(grown - 1.18) < 1e-9, `on a thick sleeve the altimeter is ${grown} times the gear page's size`);
});

test('3D jumper: every point of the person is held fully by its bones, its pictures lie where they were painted, and its suit is the drawing\'s green', () => {
  const jumper = buildJumper(meta, bin);
  assert.deepEqual(Object.keys(jumper.meshes).sort(), ['brows', 'eyes', 'shoes', 'skin', 'suit']);
  for (const [name, mesh] of Object.entries(jumper.meshes)) {
    const [bones, shares, position, uv] = ['skinIndex', 'skinWeight', 'position', 'uv'].map((attribute) => mesh.geometry.getAttribute(attribute));
    assert.ok(position.count >= 30, name);
    assert.ok(mesh.isSkinnedMesh && mesh.skeleton === jumper.skeleton && mesh.frustumCulled === false, `the ${name} moves with the bones, and is drawn wherever they take it`);
    let worst = 0;
    for (let i = 0; i < position.count; i += 1) {
      worst = Math.max(worst, Math.abs(shares.getX(i) + shares.getY(i) + shares.getZ(i) + shares.getW(i) - 1));
      if (Math.max(bones.getX(i), bones.getY(i), bones.getZ(i), bones.getW(i)) >= meta.bones.length) assert.fail(`a point of the ${name} is held by a bone that is not there`);
    }
    // (A point held more or less than once in all is pulled out of the body as soon as a bone moves.)
    assert.ok(worst < 0.02, `a point of the ${name} is held ${worst.toFixed(3)} too much or too little`);
    // Its shape is whole: as many points and triangles as the data file says, every triangle made of
    // points that are there, every point inside the person's own size (a student of 1.76 m standing
    // with the arms out), and on every point a direction for the light to fall on.
    const baked = meta.meshes[name].attributes;
    assert.equal(position.count, baked.position.count / 3, `the ${name}'s points`);
    const index = mesh.geometry.index;
    assert.ok(index && index.count === baked.index.count && index.count % 3 === 0, `the ${name} has its ${baked.index.count / 3} triangles`);
    let last = 0;
    for (let i = 0; i < index.count; i += 1) last = Math.max(last, index.getX(i));
    assert.equal(last, position.count - 1, `the ${name}'s triangles are made of its own points`);
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      if (!(Math.abs(x) <= 0.6 && y >= -0.02 && y <= meta.height + 0.001 && z >= -0.12 && z <= 0.4)) assert.fail(`a point of the ${name} is at ${[x, y, z]}, outside the person`);
    }
    const normal = mesh.geometry.getAttribute('normal');
    assert.ok(normal && normal.count === position.count, `the ${name} has a direction for the light on every point`);
    let unlit = 0;
    for (let i = 0; i < normal.count; i += 1) if (Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) > 0.01) unlit += 1;
    assert.ok(unlit <= 5, `${unlit} points of the ${name} have no such direction`); // (three of the suit's have none: only flat, empty triangles meet there)
    if (!['skin', 'eyes', 'brows'].includes(name)) continue;
    // Where on its picture each point is: from 0 to 1 across and up, and spread over the picture.
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < uv.count; i += 1) [low, high] = [Math.min(low, uv.getX(i), uv.getY(i)), Math.max(high, uv.getX(i), uv.getY(i))];
    assert.ok(low >= 0 && high <= 1 && high - low > 0.2, `the ${name}'s picture coordinates run from ${low} to ${high}`);
  }
  // The person stands 1.76 m tall on the ground: the top of the head, and the soles of the shoes.
  const boxOf = (name) => { jumper.meshes[name].geometry.computeBoundingBox(); return jumper.meshes[name].geometry.boundingBox; };
  assert.ok(meta.height === 1.76 && Math.abs(boxOf('skin').max.y - 1.76) < 0.001, `the top of the head is at ${boxOf('skin').max.y}`);
  assert.ok(boxOf('shoes').min.y > -0.02 && boxOf('shoes').min.y < 0.005, `the soles are at ${boxOf('shoes').min.y}`);
  // The suit: green, the owner's choice of 2026-12-23, and near the drawing's own suit colour, so that
  // the change from the drawing to the 3D jumper is not a jump.
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const suit = rgb(DEFAULT_COLORS.suit);
  assert.ok(suit[1] > suit[0] + 40 && suit[1] > suit[2] + 30, `the suit is green: ${DEFAULT_COLORS.suit}`);
  const drawing = rgb(/\.ff-jumper\{[^}]*--suit:(#[0-9A-Fa-f]{6})/.exec(read('css/freefall.css'))[1]);
  suit.forEach((n, i) => assert.ok(Math.abs(n - drawing[i]) <= 24, `the 3D suit ${suit} is near the drawing's ${drawing}`));
  assert.equal(`#${jumper.meshes.suit.material.color.getHexString()}`, DEFAULT_COLORS.suit);
  assert.equal(`#${buildJumper(meta, bin, {}, { suit: '#aa2222' }).meshes.suit.material.color.getHexString()}`, '#aa2222', 'and a page may ask for another');
});

test('3D jumper: the rig keeps its shape, and each leg strap stays on its own leg', () => {
  const fit = makeFit(meta.rigFit);
  const { dy, dz, s } = fit.params;
  assert.equal(s, 1, 'the rig at the gear page\'s own size');
  // Moved up and forward by what the data file says: that is where the bake pressed the suit under it.
  // (That it then lies on the body is measured on the drawn points, in a test below.)
  assert.deepEqual([dy, dz], [meta.rigFit.dy, meta.rigFit.dz]);
  // How wide the leg straps open is not a number of its own: the gear page's ring (73 mm) grows to this
  // body's thigh plus 6 mm for the suit's cloth. It never gets tighter than the gear page has it, and
  // never more than 1.45 times as wide.
  const { legK, ...measured } = meta.rigFit;
  const opening = (r) => makeFit({ ...measured, thigh: { ...measured.thigh, r } }).params.legK;
  assert.ok(Math.abs(opening(measured.thigh.r) - (measured.thigh.r + 0.006) / 0.073) < 1e-12);
  assert.ok(Math.abs(opening(measured.thigh.r) - legK) < 0.00006, 'and that is the opening the data file holds');
  assert.deepEqual([opening(0.05), opening(0.0665), opening(0.1), opening(0.14)], [1, 1, 1.45, 1.45], 'within its limits');
  assert.ok(opening(0.068) > 1.01 && opening(0.0995) < 1.449, 'and between them it follows the thigh');
  assert.equal(fit.params.legK, legK, 'the page uses the opening from the data file');
  for (const part of ['harness', 'container', 'threeRings', 'reserveHandle']) {
    for (const p of [[0.11, 1.44, 0.1], [-0.2, 1.0, -0.15], [0, 1.3, 0.12]]) {
      const q = fit.point(part, p);
      assert.deepEqual(q.map((x) => +x.toFixed(9)), [p[0], p[1] + dy, p[2] + dz].map((x) => +x.toFixed(9)), `${part} is only moved`);
    }
  }
  // Round the thigh the strap opens wider, and between the legs it never crosses the body's middle.
  for (let i = 0; i < 400; i += 1) {
    const side = i % 2 ? 1 : -1;
    const angle = (i / 400) * 2 * Math.PI;
    const radius = 0.073 + (i % 5) * 0.006;
    const p = [side * (0.098 + radius * Math.cos(angle)), 0.78 + (i % 7) * 0.012, 0.003 + radius * Math.sin(angle)];
    const q = fit.point('legStraps', p);
    assert.ok(q[0] * side >= 0.004 - 1e-9, `a ${side > 0 ? 'left' : 'right'} strap point stays on its side: ${q[0]}`);
    assert.equal(q[1], p[1] + dy);
  }
  // Opened wider: the gear page's strap ring (73 mm) goes round this body's thigh with 6 mm for the suit's
  // cloth, not through the leg. (The half of the ring that faces away from the other leg; between the
  // legs the strap is squeezed flat, see above.)
  const { thigh } = fit.params;
  assert.ok(thigh.r > 0.073 + 0.01, 'this body\'s thigh is thicker than the gear page\'s strap ring is wide');
  for (let degree = -90; degree <= 90; degree += 5) {
    for (const y of [0.78, 0.82, 0.86]) {
      const q = fit.point('legStraps', [0.098 + 0.073 * Math.cos((degree * Math.PI) / 180), y, 0.003 + 0.073 * Math.sin((degree * Math.PI) / 180)]);
      const from = Math.hypot(q[0] - thigh.c[0], q[2] - thigh.c[1]);
      assert.ok(Math.abs(from - (thigh.r + 0.006)) < 0.0005, `at ${degree} degrees and height ${y}, the strap is ${(from * 1000).toFixed(1)} mm from the thigh's middle; the thigh is ${(thigh.r * 1000).toFixed(1)} mm thick`);
    }
  }
  const hip = [0.14, 0.97, 0.02];
  assert.deepEqual(fit.point('legStraps', hip), [hip[0], hip[1] + dy, hip[2] + dz], 'at the hip junction the strap is where the harness is');
  // The same on both sides.
  const [l, r] = [fit.point('legStraps', [0.03, 0.83, 0.04]), fit.point('legStraps', [-0.03, 0.83, 0.04])];
  assert.deepEqual([l[0], l[1], l[2]].map((x) => +x.toFixed(9)), [-r[0], r[1], r[2]].map((x) => +x.toFixed(9)));
});

/**
 * Where each piece of the gear page's rig ended up in the worn meshes. wearRig() fills them piece by
 * piece, in the gear page's own order, so a piece is the next run of points of one of them.
 * @returns {{id: string, o: object, mesh: object, first: number, count: number, own: number[][]}[]} id: the
 *   part's; o: the gear page's mesh; mesh, first, count: the run; own: its points as the gear page has them.
 */
function wornPieces(worn, built, fit) {
  const filled = new Map(worn.group.children.map((mesh) => [mesh, 0]));
  const v = new THREE.Vector3();
  const pieces = [];
  for (const id of RIG_PARTS) {
    built.parts[id].traverse((o) => {
      if (!o.isMesh) return;
      const at = o.geometry.getAttribute('position');
      const own = Array.from({ length: at.count }, (_, i) => v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).toArray());
      const placed = own.map((p) => fit.point(id, p).map(Math.fround));
      const holds = (mesh) => {
        const [p, first] = [mesh.geometry.getAttribute('position'), filled.get(mesh)];
        return first + at.count <= p.count && placed.every((q, i) => p.getX(first + i) === q[0] && p.getY(first + i) === q[1] && p.getZ(first + i) === q[2]);
      };
      const meshes = worn.group.children.filter(holds);
      assert.equal(meshes.length, 1, `a piece of ${id} is found once among the worn meshes`);
      pieces.push({ id, o, mesh: meshes[0], first: filled.get(meshes[0]), count: at.count, own });
      filled.set(meshes[0], filled.get(meshes[0]) + at.count);
    });
  }
  for (const [mesh, count] of filled) assert.equal(count, mesh.geometry.getAttribute('position').count, 'and nothing else is worn');
  return pieces;
}
const BONES = meta.bones.map((b) => b.name);
/** The bones that hold a piece's i-th point: a Map from each bone's name to its share (all of them: 1). */
function heldBy({ mesh, first }, i) {
  const [bones, shares] = [mesh.geometry.getAttribute('skinIndex'), mesh.geometry.getAttribute('skinWeight')];
  const held = new Map();
  for (const part of ['getX', 'getY', 'getZ', 'getW']) {
    const [name, share] = [BONES[bones[part](first + i)], shares[part](first + i)];
    if (share > 0) held.set(name, (held.get(name) ?? 0) + share);
  }
  return held;
}
/** How differently two points are held: 0 the same way, 2 by other bones altogether. */
function heldApart(a, b) {
  let apart = 0;
  for (const name of new Set([...a.keys(), ...b.keys()])) apart += Math.abs((a.get(name) ?? 0) - (b.get(name) ?? 0));
  return apart;
}

test('3D jumper: every piece of the rig keeps its look, and is held by the bones that belong under it', async () => {
  const jumper = buildJumper(meta, bin);
  const built = buildRig();
  const worn = await wearRig({ jumper, built });
  const pieces = wornPieces(worn, built, makeFit(meta.rigFit));
  assert.ok(pieces.length >= 100);
  for (const piece of pieces) piece.held = Array.from({ length: piece.count }, (_, i) => heldBy(piece, i));

  // Pieces are drawn together only when they look the same: each keeps its colour and its finish, and
  // what is see-through (the window over the reserve pin) stays so.
  const lookOf = (m) => ({ colour: m.color.getHexString(), roughness: m.roughness, metalness: m.metalness, transparent: m.transparent, opacity: m.opacity, side: m.side });
  for (const piece of pieces) assert.deepEqual(lookOf(piece.mesh.material), lookOf(piece.o.material), `a piece of ${piece.id}`);
  assert.ok(pieces.some((piece) => piece.o.material.transparent && piece.mesh.material.opacity < 1));
  assert.ok(new Set(pieces.map((piece) => piece.mesh.material.color.getHexString())).size >= 8, 'the rig has its colours');

  // The rig stays with the trunk: it does not follow the arms, the neck or the head (a 3-ring release
  // that moved with the upper arm would be pulled out of shape). Round the legs, the thighs hold it too.
  const TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03'];
  const may = new Set([...TRUNK, 'thigh_l', 'thigh_r']);
  const used = new Set(pieces.flatMap((piece) => piece.held.flatMap((held) => [...held.keys()])));
  assert.deepEqual([...used].filter((name) => !may.has(name)), [], 'no part of the rig is held by any other bone');
  for (const name of may) assert.ok(used.has(name), `${name} holds some of it`);

  // The pack lies on the back. Its points are held by the trunk alone, and by the place of the back right
  // under them, however far out they are: two points over the same place are held the same way. (Held by
  // whatever cloth is nearest, the pack's outer face would not move with its inner one.)
  const columns = new Map();
  for (const piece of pieces.filter((p) => PACK_PARTS.includes(p.id))) {
    piece.own.forEach(([x, y, z], i) => {
      const others = [...piece.held[i].keys()].filter((name) => !TRUNK.includes(name));
      if (others.length) assert.fail(`a point of ${piece.id} is held by ${others}`);
      const key = `${x.toFixed(4)},${y.toFixed(4)}`;
      const column = columns.get(key) ?? columns.set(key, { low: null, high: null }).get(key);
      if (!column.low || z < column.low.z) column.low = { z, held: piece.held[i] };
      if (!column.high || z > column.high.z) column.high = { z, held: piece.held[i] };
    });
  }
  const deep = [...columns.values()].filter(({ low, high }) => high.z - low.z > 0.03);
  assert.ok(deep.length >= 100, `${deep.length} places of the back with pack points more than 3 cm apart over them`);
  const apart = Math.max(...deep.map(({ low, high }) => heldApart(low.held, high.held)));
  assert.ok(apart < 0.15, `over one place of the back, the pack's points are held ${apart.toFixed(3)} apart`);
  // And the pack bends with the back: its low end is held by the hips, its top by the chest, and what lies
  // between by the bones between. (Held as one stiff board, it would stand off the back in an arch.)
  const heldBetween = (from, to) => {
    const sum = Object.fromEntries(TRUNK.map((name) => [name, 0]));
    let count = 0;
    for (const piece of pieces.filter((p) => PACK_PARTS.includes(p.id))) {
      piece.own.forEach(([, y], i) => {
        if (y < from || y >= to) return;
        count += 1;
        for (const [name, part] of piece.held[i]) sum[name] += part;
      });
    }
    assert.ok(count >= 1000, `${count} points of the pack between ${from} m and ${to} m up`);
    return Object.fromEntries(TRUNK.map((name) => [name, +(sum[name] / count).toFixed(3)]));
  };
  const [packLow, packMiddle, packTop] = [heldBetween(0, 1.0), heldBetween(1.05, 1.15), heldBetween(1.35, 9)];
  assert.ok(packLow.pelvis > 0.5 && packLow.spine_03 < 0.05, `the pack's low end is held ${JSON.stringify(packLow)}`);
  assert.ok(packMiddle.spine_01 + packMiddle.spine_02 > 0.6, `the pack's middle is held ${JSON.stringify(packMiddle)}`);
  assert.ok(packTop.spine_03 > 0.95 && packTop.pelvis < 0.01, `the pack's top is held ${JSON.stringify(packTop)}`);

  // A leg strap goes round its own leg: that thigh holds it, and the other leg does not move it.
  const legOf = (name) => (/^(thigh|calf|foot|ball)_l$/.test(name) ? 1 : /^(thigh|calf|foot|ball)_r$/.test(name) ? -1 : 0);
  for (const side of [1, -1]) { // the body's left is at +x
    const straps = pieces.filter((piece) => piece.id === 'legStraps' && Math.sign(piece.own.reduce((sum, p) => sum + p[0], 0)) === side);
    assert.ok(straps.length >= 3);
    let [own, other] = [0, 0];
    for (const piece of straps) for (const held of piece.held) for (const [name, share] of held) {
      if (legOf(name) === side) own = Math.max(own, share);
      if (legOf(name) === -side) other = Math.max(other, share);
    }
    assert.ok(own > 0.9, 'round the thigh, the strap is the thigh\'s');
    assert.ok(other < 0.1, `the other leg holds a point of the ${side > 0 ? 'left' : 'right'} leg strap by ${other.toFixed(3)}`);
  }

  // A small hard piece (a ring, a buckle, a pin, a handle) keeps its shape: all of it is held the same way.
  // Webbing is not: a leg strap bends with the leg it goes round.
  const across = (piece) => new THREE.Box3().setFromPoints(piece.own.map((p) => new THREE.Vector3(...p))).getSize(new THREE.Vector3()).length();
  const ways = (piece) => new Set(piece.held.map((held) => JSON.stringify([...held].sort()))).size;
  const isHard = (piece) => piece.o.material.roughness < 0.6 && !piece.o.material.transparent; // the gear page's metal and hard plastic
  const hard = pieces.filter((piece) => isHard(piece) && across(piece) < 0.12);
  assert.ok(hard.length >= 30);
  for (const id of ['threeRings', 'legStraps', 'chestStrap', 'harness', 'mlwAdjusters', 'reservePin', 'mainPin']) assert.ok(hard.some((piece) => piece.id === id), `${id} has such pieces`);
  for (const piece of hard) assert.equal(ways(piece), 1, `a hard piece of ${piece.id}, ${(across(piece) * 100).toFixed(1)} cm across, would bend`);
  const webbing = pieces.filter((piece) => piece.id === 'legStraps' && !isHard(piece));
  assert.ok(webbing.length >= 6);
  for (const piece of webbing) assert.ok(ways(piece) > 1, `a leg strap's webbing, ${(across(piece) * 100).toFixed(1)} cm long, would be stiff`);
  // And a hard piece on the pack (the main pin, the pilot chute's handle) stays where it is on the pack:
  // it is held as the pack's cloth over the same place of the back is.
  const soft = pieces.filter((piece) => PACK_PARTS.includes(piece.id) && !hard.includes(piece));
  let compared = 0;
  for (const piece of hard.filter((p) => PACK_PARTS.includes(p.id))) {
    const middle = [0, 1].map((axis) => piece.own.reduce((sum, p) => sum + p[axis], 0) / piece.count);
    let nearest = { far: Infinity, held: null };
    for (const other of soft) other.own.forEach((p, i) => { const far = Math.hypot(p[0] - middle[0], p[1] - middle[1]); if (far < nearest.far) nearest = { far, held: other.held[i] }; });
    if (nearest.far > 0.02) continue;
    compared += 1;
    const off = heldApart(piece.held[0], nearest.held);
    assert.ok(off < 0.15, `a hard piece of ${piece.id} is held ${off.toFixed(3)} apart from the pack under it`);
  }
  assert.ok(compared >= 10);

  // What the gear page may bring later, tried on a rig changed for this test. A piece that differs from
  // another only in being see-through is still drawn apart from it; and a hard piece too long to be one
  // stiff thing (a cable, a housing) bends with the body as the webbing it lies on does.
  const later = buildRig();
  const meshesOf = (part) => { const list = []; part.traverse((o) => { if (o.isMesh) list.push(o); }); return list; };
  const cover = meshesOf(later.parts.riserCovers)[0];
  cover.material = Object.assign(cover.material.clone(), { transparent: true, opacity: 0.5 });
  const cables = meshesOf(later.parts.legStraps).filter((o) => o.material.roughness > 0.6);
  for (const o of cables) o.material = Object.assign(o.material.clone(), { roughness: 0.3, metalness: 0.45 });
  const again = wornPieces(await wearRig({ jumper: buildJumper(meta, bin), built: later }), later, makeFit(meta.rigFit));
  for (const piece of again) {
    assert.deepEqual(lookOf(piece.mesh.material), lookOf(piece.o.material), `a piece of ${piece.id}, on the changed rig`);
    piece.held = Array.from({ length: piece.count }, (_, i) => heldBy(piece, i));
  }
  const long = again.filter((piece) => cables.includes(piece.o) && across(piece) > 0.2);
  assert.ok(long.length >= 4);
  for (const piece of long) assert.ok(ways(piece) > 1, `a hard piece ${(across(piece) * 100).toFixed(0)} cm long would be stiff`);
});

/** The suit's points, sorted into cells of 3 cm to find the one nearest a place: answers [how far it is, which point]. (The test's own search, not the page's.) */
function nearestOnSuit(suit) {
  const at = suit.geometry.getAttribute('position');
  const cellOf = (x) => Math.floor(x / 0.03);
  const cells = new Map();
  for (let i = 0; i < at.count; i += 1) {
    const key = `${cellOf(at.getX(i))},${cellOf(at.getY(i))},${cellOf(at.getZ(i))}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  return (p) => {
    let [far, which] = [Infinity, -1];
    for (let dx = -2; dx <= 2; dx += 1) for (let dy = -2; dy <= 2; dy += 1) for (let dz = -2; dz <= 2; dz += 1) {
      for (const i of cells.get(`${cellOf(p.x) + dx},${cellOf(p.y) + dy},${cellOf(p.z) + dz}`) ?? []) {
        const d = Math.hypot(at.getX(i) - p.x, at.getY(i) - p.y, at.getZ(i) - p.z);
        if (d < far) [far, which] = [d, i];
      }
    }
    return [far, which];
  };
}

test('3D jumper: the skin, the suit and the gear are drawn where the bones carry them, standing and in the air', async () => {
  // The tests of the body's positions read its bones. What a visitor sees are the points of the skin, the
  // suit and the gear, which the 3D library moves with the bones that hold them. Here those drawn points
  // are measured: the library's own sum for each point (SkinnedMesh.getVertexPosition works out on this
  // computer what the library's drawing program works out on the graphics chip) against a sum made here
  // from the data file alone, in which each bone is found by the name the data gives it and carries the
  // point from that bone's own resting place. (Skin not fastened where the bones are, bones counted in
  // another order than the data counts them, a body or a rig drawn beside its bones: all of these once
  // passed every test, because the bones themselves were right.)
  const jumper = buildJumper(meta, bin);
  const built = buildRig();
  const worn = await wearRig({ jumper, built });
  const poser = createPoser(jumper, makeAfterPose(jumper));
  const B = jumper.bones;
  /**
   * What is known of a mesh's points without the library: where each rests, which bones hold it, and by
   * what share. The person's are read here from the data file itself (places are whole numbers of a
   * tenth of a millimetre, shares are bytes of 255). The rig is put on by the page, so its points are
   * taken as they were worn: that those are the right bones is measured in the tests above, and by the
   * cloth under the gear, further down.
   */
  const fromFile = (name) => {
    const a = meta.meshes[name].attributes;
    const [place, bones, shares] = [array(a.position), array(a.skinIndex), array(a.skinWeight)];
    assert.ok(shares instanceof Uint8Array && a.position.div === 10000, name);
    return { count: place.length / 3, place: (i, k) => Math.fround(place[i * 3 + k] / a.position.div), bone: (i, k) => bones[i * 4 + k], share: (i, k) => shares[i * 4 + k] / 255 };
  };
  const asWorn = (mesh) => {
    const [place, bones, shares] = ['position', 'skinIndex', 'skinWeight'].map((name) => mesh.geometry.getAttribute(name));
    return { count: place.count, place: (i, k) => place.getComponent(i, k), bone: (i, k) => bones.getComponent(i, k), share: (i, k) => shares.getComponent(i, k) };
  };
  const shown = [
    ...Object.entries(jumper.meshes).map(([name, mesh]) => ({ name: `the ${name}`, mesh, known: fromFile(name) })),
    ...worn.group.children.map((mesh, i) => ({ name: `the rig (mesh ${i + 1} of ${worn.group.children.length})`, mesh, known: asWorn(mesh) })),
  ];
  const restOf = meta.bones.map((bone) => new THREE.Vector3(...bone.head));
  const [drawn, told, rest, carried] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  /** Where the library draws a mesh's i-th point. */
  const drawnAt = (mesh, i, target) => mesh.getVertexPosition(i, target).applyMatrix4(mesh.matrixWorld);
  /** Where that point is by what is known of it, with the bones as they are now. (`rest` is then its resting place.) */
  const toldAt = (known, i) => {
    rest.set(known.place(i, 0), known.place(i, 1), known.place(i, 2));
    told.set(0, 0, 0);
    for (let k = 0; k < 4; k += 1) {
      const [bone, share] = [known.bone(i, k), known.share(i, k)];
      if (share) told.addScaledVector(carried.copy(rest).sub(restOf[bone]).applyMatrix4(B[meta.bones[bone].name].matrixWorld), share);
    }
    return told;
  };
  /**
   * Every point of the person and of the rig: the farthest that one is drawn from where the data has it
   * (off) and from its resting place (fromRest), and how many have left that place by more than 10 cm.
   */
  const measured = () => {
    const all = { points: 0, left: 0, off: 0, fromRest: 0, worst: '' };
    for (const { name, mesh, known } of shown) {
      const count = mesh.geometry.getAttribute('position').count;
      assert.equal(count, known.count, name);
      for (let i = 0; i < count; i += 1) {
        const off = drawnAt(mesh, i, drawn).distanceTo(toldAt(known, i));
        if (!(off <= all.off)) Object.assign(all, { off, worst: name }); // (also a point that is nowhere, were there one)
        const fromRest = drawn.distanceTo(rest);
        if (!(fromRest <= all.fromRest)) all.fromRest = fromRest;
        if (fromRest > 0.1) all.left += 1;
      }
      all.points += count;
    }
    return all;
  };

  // Standing, as the person was baked and the rig was put on: every point is drawn at its own resting place.
  jumper.root.updateMatrixWorld(true);
  const standing = measured();
  assert.ok(standing.points > 150_000, `${standing.points} points are measured: all of the person and of the rig`);
  assert.ok(standing.off < 1e-6 && standing.fromRest < 1e-6, `standing, a point of ${standing.worst} is drawn ${standing.off} m from where the data has it, and one ${standing.fromRest} m from its resting place`);
  // Three points to follow: the top of the head, and the tip of each shoe.
  const [skin, shoes] = [jumper.meshes.skin, jumper.meshes.shoes].map((mesh) => mesh.geometry.getAttribute('position'));
  const best = (at, better) => { let found = -1; for (let i = 0; i < at.count; i += 1) if (better(i, found)) found = i; return found; };
  const tipOf = (side) => best(shoes, (i, found) => shoes.getX(i) * side > 0 && (found < 0 || shoes.getZ(i) > shoes.getZ(found)));
  const followed = [
    ['the top of the head', jumper.meshes.skin, best(skin, (i, found) => found < 0 || skin.getY(i) > skin.getY(found)), B.head, 0.149],
    ['the tip of the left shoe', jumper.meshes.shoes, tipOf(1), B.foot_l, 0.221],
    ['the tip of the right shoe', jumper.meshes.shoes, tipOf(-1), B.foot_r, 0.221],
  ];
  const fromItsBone = ([, mesh, i, bone]) => drawnAt(mesh, i, drawn).distanceTo(bone.getWorldPosition(carried));
  for (const point of followed) assert.ok(Math.abs(fromItsBone(point) - point[4]) < 0.005, `standing, ${point[0]} is ${(fromItsBone(point) * 100).toFixed(1)} cm from its bone`);

  // In the air: every point is drawn where the bones that hold it have carried it, and the head's skin
  // goes with the head, each shoe with its foot.
  for (const pose of [{ legs: 0, arms: 0, arch: 0, turn: 0, look: 0 }, { legs: 1, arms: -1, arch: 1, turn: 1, look: 1 }, { legs: -1, arms: 1, arch: -1, turn: -1, look: -1 }, { legs: 0.4, arms: -0.7, arch: 0.2, turn: 0.5, look: 1 }]) {
    const what = JSON.stringify(pose);
    poser.pose(pose);
    jumper.root.updateMatrixWorld(true);
    const flying = measured();
    assert.ok(flying.off < 1e-6, `${what}: a point of ${flying.worst} is drawn ${flying.off} m from where its bones carry it`);
    assert.ok(flying.left > flying.points / 2, `${what}: the body has left its standing place (${flying.left} of ${flying.points} points)`);
    for (const point of followed) assert.ok(Math.abs(fromItsBone(point) - point[4]) < 0.005, `${what}: ${point[0]} is ${(fromItsBone(point) * 100).toFixed(1)} cm from its bone`);
  }

  // The rig lies on the body. Standing (a point's resting place is where it is drawn then, see above): the
  // pack's face lies on the suit's back, up the middle of it...
  const pieces = wornPieces(worn, built, makeFit(meta.rigFit));
  const suit = jumper.meshes.suit;
  const cloth = suit.geometry.getAttribute('position');
  const of = (...ids) => pieces.filter((piece) => ids.includes(piece.id));
  const restAt = (piece, i, target) => target.fromBufferAttribute(piece.mesh.geometry.getAttribute('position'), piece.first + i);
  for (const height of [1.05, 1.15, 1.25, 1.35, 1.45]) {
    // (The pack's face toward the body is flat from side to side: its points nearest the body at this height.)
    let [face, back] = [-Infinity, Infinity];
    for (const piece of of('container')) for (let i = 0; i < piece.count; i += 1) if (Math.abs(restAt(piece, i, drawn).y - height) < 0.02) face = Math.max(face, drawn.z);
    for (let i = 0; i < cloth.count; i += 1) if (Math.abs(cloth.getX(i)) < 0.02 && Math.abs(cloth.getY(i) - height) < 0.02) back = Math.min(back, cloth.getZ(i));
    assert.ok(Math.abs(back - face) < 0.01, `${height} m up, the pack's face is ${((back - face) * 100).toFixed(1)} cm off the suit's back`);
  }
  // ...and its harness goes over the shoulders on the suit: it neither floats above them nor cuts into them.
  const over = new THREE.Vector3(0, -Infinity, 0);
  for (const piece of of('harness')) for (let i = 0; i < piece.count; i += 1) if (restAt(piece, i, drawn).y > over.y) over.copy(drawn);
  let shoulder = -Infinity;
  for (let i = 0; i < cloth.count; i += 1) if (Math.abs(cloth.getX(i) - over.x) < 0.02 && Math.abs(cloth.getZ(i) - over.z) < 0.02) shoulder = Math.max(shoulder, cloth.getY(i));
  assert.ok(over.y - shoulder > 0.015 && over.y - shoulder < 0.04, `the harness's highest webbing is ${((over.y - shoulder) * 100).toFixed(1)} cm above the suit's shoulder under it`);

  // In the air the gear stays on the cloth under it: the pack on the back, the chest strap on the chest,
  // the 3-ring releases before the shoulders, each leg strap round its own thigh. Points of each, with
  // the suit's point nearest to them when standing: in every position the two stay as far apart as
  // then, within a centimetre. (The rig stays with the trunk and its own thigh. So the cloth it is
  // measured against must be the trunk's and that thigh's too: the pack is taken below the collar, which
  // goes with the neck, and a leg strap away from the body's middle, where the nearest cloth can be the
  // other leg's.)
  const nearest = nearestOnSuit(suit);
  const pairs = [];
  const pair = (what, ids, every, keep = () => true) => {
    const before = pairs.length;
    for (const piece of of(...ids)) for (let i = 0; i < piece.count; i += every) {
      const [far, on] = nearest(restAt(piece, i, drawn));
      if (on >= 0 && keep(drawn, far)) pairs.push({ what, mesh: piece.mesh, i: piece.first + i, on, far });
    }
    return pairs.length - before;
  };
  const counts = [
    pair('the pack\'s face', ['container'], 1, (p, far) => far < 0.02 && p.y < 1.45),
    pair('the chest strap', ['chestStrap'], 3),
    pair('a 3-ring release', ['threeRings'], 25),
    pair('a leg strap', ['legStraps'], 5, (p) => Math.abs(p.x) > 0.03),
  ];
  assert.ok(counts.every((count) => count >= 100), `points followed: ${counts}`);
  const values = (group) => [0, ...CONTROLS.filter((c) => c.group === group).map((c) => c.value)];
  let positions = 0;
  for (const legs of values('legs')) for (const arms of values('arms')) for (const arch of values('arch')) for (const turn of values('turn')) {
    poser.pose({ legs, arms, arch, turn, look: turn });
    jumper.root.updateMatrixWorld(true);
    for (const { what, mesh, i, on, far } of pairs) {
      const now = drawnAt(mesh, i, drawn).distanceTo(drawnAt(suit, on, told));
      assert.ok(Math.abs(now - far) < 0.01, `legs ${legs} arms ${arms} arch ${arch} turn ${turn}: a point of ${what} is ${(now * 100).toFixed(1)} cm from the cloth under it (standing: ${(far * 100).toFixed(1)})`);
    }
    positions += 1;
  }
  assert.equal(positions, 81);
});

test('3D jumper: its body takes every position the buttons can ask for', () => {
  const jumper = buildSkeleton(meta);
  const poser = createPoser(jumper, makeAfterPose(jumper));
  const values = (group) => [0, ...CONTROLS.filter((c) => c.group === group).map((c) => c.value)];
  let count = 0;
  for (const legs of values('legs')) for (const arms of values('arms')) for (const arch of values('arch')) for (const turn of values('turn')) {
    for (const look of turn ? [0, turn] : [0]) {
      const { worst, errors } = poser.pose({ legs, arms, arch, turn, look });
      assert.ok(worst < 0.5, `legs ${legs} arms ${arms} arch ${arch} turn ${turn} look ${look}: ${JSON.stringify(errors)}`);
      count += 1;
    }
  }
  assert.equal(count, 135);
  // And positions on the way from one to another.
  for (const pose of [{ legs: 0.4, arms: -0.7, arch: 0.2, turn: 0.5, look: 1 }, { legs: -0.3, arms: 0.9, arch: -0.6, turn: -0.2, look: -0.4 }]) assert.ok(poser.pose(pose).worst < 0.5);
});

test('3D jumper: in every position each part of the body is where the drawing has it, measured on the bones themselves', () => {
  // The test above reads the poser's own report: how well it did what it meant to do. Here the poser is
  // asked nothing. Its bones are measured against the drawing's own points (figure.js buildModel).
  const jumper = buildSkeleton(meta);
  const poser = createPoser(jumper, makeAfterPose(jumper));
  const B = jumper.bones;
  const degrees = (a, b) => (a.angleTo(b) * 180) / Math.PI;
  const toward = (from, to) => to.clone().sub(from).normalize();
  const placeOf = (bone) => bone.getWorldPosition(new THREE.Vector3());
  /** A direction of the standing body (it faces +z, its head is at +y, its left at +x), where a bone has carried it. */
  const carried = (bone, direction) => direction.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()));
  /** The part of a direction that lies across a line. */
  const across = (direction, line) => direction.clone().addScaledVector(line, -direction.dot(line)).normalize();
  const [LEFT, FRONT, BACK] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
  const standing = (from, to) => toward(jumper.rest[from], jumper.rest[to]); // a limb of the standing body
  const inMetres = (p) => new THREE.Vector3(p[0], p[1], p[2]).multiplyScalar(1.76 / 92); // the drawing's 92 units are 1.76 m
  /** A step in centimetres: toward the head, up out of the back, and to the jumper's right. */
  const cm = (forward, up, right) => new THREE.Vector3(forward, up, right).multiplyScalar(0.01);
  /** How far one bone is turned against another, in degrees. */
  const turned = (a, b) => { const q = a.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(b.getWorldQuaternion(new THREE.Quaternion())); return (2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180) / Math.PI; };
  const values = (group) => [0, ...CONTROLS.filter((c) => c.group === group).map((c) => c.value)];
  const poses = [];
  for (const legs of values('legs')) for (const arms of values('arms')) for (const arch of values('arch')) for (const turn of values('turn')) {
    for (const look of turn ? [0, turn] : [0]) poses.push({ legs, arms, arch, turn, look });
  }
  assert.equal(poses.length, 135);
  poses.push({ legs: 0.4, arms: -0.7, arch: 0.2, turn: 0.5, look: 1 }, { legs: -0.3, arms: 0.9, arch: -0.6, turn: -0.2, look: -0.4 }); // on the way from one to another
  const folded = { elbow: 0, knee: 0 };
  for (const pose of poses) {
    const what = JSON.stringify(pose);
    poser.pose(pose);
    const drawn = buildModel(pose); // its points are [forward, up, right]: the posed body's x, y and z
    const point = (part, i) => inMetres(drawn[part].points[i]);
    const line = (part) => toward(point(part, 0), point(part, 1));
    const [hips, belly, chest] = [0, 1, 2].map((i) => point('spine', i));

    // The trunk. The hips are at the drawing's hips: the point midway between the two hip joints.
    const midway = placeOf(B.thigh_l).add(placeOf(B.thigh_r)).multiplyScalar(0.5);
    assert.ok(midway.distanceTo(hips) < 1e-6, `${what}: the hips are ${(midway.distanceTo(hips) * 100).toFixed(1)} cm from the drawing's`);
    // It runs from the hips to the shoulders as the drawing's back does: level at the hips, rising to the shoulders.
    const back = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01'].map((name) => placeOf(B[name]));
    const run = degrees(toward(back[0], back[4]), toward(hips, chest));
    assert.ok(run < 2.5, `${what}: the trunk runs ${run.toFixed(1)} degrees off the drawing's back`);
    const [low, high] = [degrees(toward(back[0], back[1]), toward(hips, belly)), degrees(toward(back[3], back[4]), toward(belly, chest))];
    assert.ok(low < 7 && high < 10.5, `${what}: the trunk's low end lies ${low.toFixed(1)} degrees off the start of the drawing's curve, its high end ${high.toFixed(1)} off the curve's end`);
    for (const name of ['pelvis', 'spine_01', 'spine_02', 'spine_03']) {
      // Neither twisted nor rolled: its left side is to the jumper's left (-z), and its belly faces the earth.
      assert.ok(carried(B[name], LEFT).z < -0.9999, `${what}: ${name} is rolled or twisted`);
      assert.ok(carried(B[name], FRONT).y < -0.6, `${what}: the front of ${name} does not face the earth`);
    }
    // The neck goes on from the top of the trunk to the head exactly as the drawing's does.
    const neck = degrees(toward(placeOf(B.neck_01), placeOf(B.head)), toward(chest, point('head', 0)));
    assert.ok(neck < 0.01, `${what}: the neck points ${neck.toFixed(2)} degrees off the drawing's`);
    // And the head's joint is where the drawing's head is, but for this person's build: the joint is at
    // the base of the skull, 5 cm under the middle of the drawn head and 2 cm behind it, in every position.
    const head = placeOf(B.head).distanceTo(point('head', 0).add(cm(-1.9, -5, 0)));
    assert.ok(head < 0.025, `${what}: the head's joint is ${(head * 100).toFixed(1)} cm from where this person's is under the drawing's head`);

    for (const [s, S, side] of [['l', 'L', -1], ['r', 'R', 1]]) {
      const [shoulder, elbow, wrist, hip, knee, ankle] = [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, `thigh_${s}`, `calf_${s}`, `foot_${s}`].map((name) => placeOf(B[name]));
      // Each limb points exactly as the drawing's line does.
      for (const [name, from, to, part] of [['upper arm', shoulder, elbow, 'upperArm'], ['forearm', elbow, wrist, 'forearm'], ['thigh', hip, knee, 'thigh'], ['shin', knee, ankle, 'shin']]) {
        const off = degrees(toward(from, to), line(part + S));
        assert.ok(off < 0.01, `${what}: the ${S} ${name} points ${off.toFixed(2)} degrees off the drawing's`);
      }
      // Its joints are where the drawing's are, but for this person's own build, which is the same in every
      // position. The drawing is made of lines: its shoulders lie on the line of its back, where a
      // person's shoulder joints lie 6.5 cm in front of it (toward the earth, here); this person's hips
      // are 3 cm wider than the drawing's; and its limbs are not exactly as long as the drawing's lines,
      // which is what moves elbow, wrist and ankle about with the limb's direction. Each row: the joint,
      // the drawing's point, the build's step from it in cm (toward the head, up, outward), and how far
      // from there the joint may be, in cm. (Measured against the drawing's point alone, with room for the
      // build, shoulders 13 cm out of place and a head 8 cm out of place once passed.)
      for (const [name, at, part, i, build, most] of [
        ['shoulder', shoulder, 'upperArm', 0, [0, -6.5, 1], 3.5], ['elbow', elbow, 'upperArm', 1, [-3, -7.2, -4], 6], ['wrist', wrist, 'forearm', 1, [-2.4, -7.1, -4], 6],
        ['hip', hip, 'thigh', 0, [0, 0, 1.5], 0.2], ['knee', knee, 'thigh', 1, [-0.2, 0, 1.55], 0.3], ['ankle', ankle, 'shin', 1, [-0.5, 0.65, 1.65], 1.5]]) {
        const far = at.distanceTo(point(part + S, i).add(cm(build[0], build[1], build[2] * side))) * 100;
        assert.ok(far < most, `${what}: the ${S} ${name} is ${far.toFixed(1)} cm from where this person's is beside the drawing's (${most} cm at most)`);
      }
      // The collarbone gives a little with the arm, and no more: it is never turned more than 15 degrees
      // on the chest (turned further, the shoulder stands up beside the helmet, or out of the back).
      const given = turned(B.spine_03, B[`clavicle_${s}`]);
      assert.ok(given < 15, `${what}: the ${S} collarbone is turned ${given.toFixed(1)} degrees on the chest`);
      // And no limb is stretched: each is as long as when the person stands.
      for (const [limb, from, to] of [['upper arm', `upperarm_${s}`, `lowerarm_${s}`], ['forearm', `lowerarm_${s}`, `hand_${s}`], ['thigh', `thigh_${s}`, `calf_${s}`], ['shin', `calf_${s}`, `foot_${s}`]]) {
        const [now, standingLong] = [placeOf(B[from]).distanceTo(placeOf(B[to])), jumper.rest[from].distanceTo(jumper.rest[to])];
        assert.ok(Math.abs(now - standingLong) < 1e-6, `${what}: the ${S} ${limb} is ${(now * 100).toFixed(2)} cm long, standing ${(standingLong * 100).toFixed(2)}`);
      }
      // The right arm and leg are on the jumper's right (+z), the left ones on its left.
      assert.ok(shoulder.z * side > 0.1 && hip.z * side > 0.05, `${what}: the ${S} shoulder and hip are on the wrong side`);
      // No part of a leg is turned over: its left side stays to the jumper's left.
      for (const name of ['thigh', 'calf', 'foot']) assert.ok(carried(B[`${name}_${s}`], LEFT).z < -0.8, `${what}: the ${S} ${name} is turned over`);
      // The knee folds as a knee does, the shin toward the back of the thigh, and the elbow as an elbow
      // does, the forearm toward the front of the upper arm. (A limb rolled half a turn about its own
      // length still points the same way: its joint then folds the wrong way round.)
      const [upperArm, forearm, thigh, shin] = [toward(shoulder, elbow), toward(elbow, wrist), toward(hip, knee), toward(knee, ankle)];
      if (degrees(thigh, shin) > 10) {
        const backOfThigh = carried(B[`thigh_${s}`], across(BACK, standing(`thigh_${s}`, `calf_${s}`)));
        assert.ok(across(shin, thigh).dot(backOfThigh) > 0.9, `${what}: the ${S} knee folds the wrong way`);
        folded.knee += 1;
      }
      if (degrees(upperArm, forearm) > 10) {
        const frontOfArm = carried(B[`upperarm_${s}`], across(FRONT, standing(`upperarm_${s}`, `lowerarm_${s}`)));
        assert.ok(across(forearm, upperArm).dot(frontOfArm) > 0.9, `${what}: the ${S} elbow folds the wrong way`);
        folded.elbow += 1;
      }
    }
  }
  assert.ok(folded.elbow === 2 * poses.length && folded.knee >= poses.length, `the joints were measured where they fold: ${JSON.stringify(folded)} in ${poses.length} positions`);
});

test('3D jumper: its feet, its hands and its head are turned as the drawing has them', () => {
  const jumper = buildSkeleton(meta);
  const extras = makeAfterPose(jumper);
  const poser = createPoser(jumper, extras);
  const B = jumper.bones;
  const degrees = (a, b) => (a.angleTo(b) * 180) / Math.PI;
  const toward = (from, to) => to.clone().sub(from).normalize();
  const placeOf = (bone) => bone.getWorldPosition(new THREE.Vector3());
  // Every bone rests unturned (body.js), so a direction of the standing body, turned as a bone is turned
  // now, is where that bone has carried it. The standing body faces +z, its head is at +y, its left at +x.
  const carried = (bone, x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()));
  const values = (group) => [0, ...CONTROLS.filter((c) => c.group === group).map((c) => c.value)];
  /** How one bone is turned against another: by how many degrees, and about which line. */
  const turnBetween = (a, b) => {
    const q = b.getWorldQuaternion(new THREE.Quaternion()).multiply(a.getWorldQuaternion(new THREE.Quaternion()).invert());
    return { by: (2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180) / Math.PI, about: new THREE.Vector3(q.x, q.y, q.z).normalize() };
  };
  const hinged = { elbow: 0, knee: 0 };
  let count = 0;
  for (const legs of values('legs')) for (const arms of values('arms')) for (const arch of values('arch')) for (const turn of values('turn')) {
    for (const look of turn ? [0, turn] : [0, 1, -1]) {
      const pose = { legs, arms, arch, turn, look };
      const what = JSON.stringify(pose);
      poser.pose(pose);
      for (const s of ['l', 'r']) {
        // The arm bends at the elbow, and the leg at the knee, as a hinge does: neither half is rolled
        // about its own length against the other (the sleeve, or the trouser leg, would be wrung).
        for (const [joint, upper, lower, end] of [['elbow', `upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], ['knee', `thigh_${s}`, `calf_${s}`, `foot_${s}`]]) {
          const across = new THREE.Vector3().crossVectors(toward(placeOf(B[upper]), placeOf(B[lower])), toward(placeOf(B[lower]), placeOf(B[end])));
          const bend = turnBetween(B[upper], B[lower]);
          if (bend.by < 10 || across.length() < 0.2) continue; // (a straight limb has no hinge line to measure)
          const off = Math.min(degrees(bend.about, across), 180 - degrees(bend.about, across));
          assert.ok(off < 0.5, `${what}: the ${s} ${joint} turns ${bend.by.toFixed(0)} degrees about a line ${off.toFixed(1)} degrees off its hinge`);
          hinged[joint] += 1;
        }
        // The forearm turns with the hand, so the sleeve is not wrung at the wrist: what lies on the back
        // of the wrist (the altimeter, on the left) stays on the side of the back of the hand.
        const back = extras.palm[s].clone().negate();
        const [onWrist, onHand] = [B[`lowerarm_twist_${s}`], B[`hand_${s}`]].map((bone) => back.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion())));
        assert.ok(degrees(onWrist, onHand) < 8, `${what}: the back of the ${s} wrist is ${degrees(onWrist, onHand).toFixed(1)} degrees from the back of the hand`);
      }
      // The drawing's own points, [forward, up, right]: the posed body's x, y and z.
      const drawn = buildModel(pose);
      const line = (part) => toward(...drawn[part].points.map((p) => new THREE.Vector3(...p)));
      for (const [s, S] of [['l', 'L'], ['r', 'R']]) {
        // Toes pointed: the foot runs from the ankle to the toes as the drawing's does, and is not rolled
        // (across, it stays square to the plane the leg bends in).
        const foot = B[`foot_${s}`];
        const toes = foot.localToWorld(jumper.joints[`${s}-toe-2-4`].clone().sub(jumper.rest[`foot_${s}`]));
        assert.ok(degrees(toward(placeOf(foot), toes), line(`foot${S}`)) < 0.01, `${what}: the ${S} foot`);
        const bendsIn = new THREE.Vector3().crossVectors(line(`shin${S}`), line(`foot${S}`)).normalize();
        // (Its right side lies along the line the ankle bends about, shin x foot. The other way round, the foot would be turned over.)
        assert.ok(carried(foot, -1, 0, 0).dot(bendsIn) > Math.cos((8 * Math.PI) / 180), `${what}: the ${S} foot is rolled`);
        // The hand goes on along the forearm, its palm to the earth.
        const hand = B[`hand_${s}`];
        assert.ok(degrees(toward(placeOf(hand), placeOf(B[`middle_01_${s}`])), line(`forearm${S}`)) < 0.01, `${what}: the ${S} hand`);
        const palm = extras.palm[s].clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
        assert.ok(palm.y < -0.97, `${what}: the ${S} palm faces ${palm.toArray().map((x) => x.toFixed(2))}`);
        // The hand is open, as the owner saw it and approved it: each finger runs on from the hand, a
        // little toward the palm (1 to 9 degrees off the line from the wrist to its knuckle), neither
        // back over the hand nor closed to a claw. The thumb stands off the hand as the bake has it.
        for (const finger of ['index', 'middle', 'ring', 'pinky']) {
          const [knuckle, last] = [placeOf(B[`${finger}_01_${s}`]), placeOf(B[`${finger}_03_${s}`])];
          const [along, runs] = [toward(placeOf(hand), knuckle), toward(knuckle, last)];
          const [bent, inward] = [degrees(along, runs), runs.dot(palm) > along.dot(palm)];
          assert.ok(bent < 12 && inward, `${what}: the ${S} ${finger} finger is bent ${bent.toFixed(1)} degrees ${inward ? 'toward the palm' : 'back over the hand'}`);
        }
        const thumb = toward(placeOf(B[`thumb_01_${s}`]), placeOf(B[`thumb_03_${s}`]));
        const baked = toward(jumper.rest[`thumb_01_${s}`], jumper.rest[`thumb_03_${s}`]).applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
        assert.ok(degrees(thumb, baked) < 8, `${what}: the ${S} thumb is ${degrees(thumb, baked).toFixed(1)} degrees from where the bake has it`);
      }
      // The head: seen from above its face is where the drawing's visor is; it points a little under the
      // horizon, and it is level (it never leans to a shoulder).
      const face = carried(B.head, 0, 0, 1);
      const visor = toward(new THREE.Vector3(...drawn.head.points[0]), new THREE.Vector3(...drawn.visor.points[0]));
      assert.ok(degrees(new THREE.Vector3(face.x, 0, face.z), new THREE.Vector3(visor.x, 0, visor.z)) < 0.01, `${what}: the face is not where the visor is`);
      assert.ok(Math.abs(face.y + Math.sin((FACE_DROP * Math.PI) / 180)) < 1e-6, `${what}: the face points ${face.y} down`);
      assert.ok(Math.abs(carried(B.head, 1, 0, 0).y) < 1e-6, `${what}: the head leans`);
      count += 1;
    }
  }
  assert.equal(count, 189);
  assert.equal(FACE_DROP, 15, 'the face points 15 degrees under the horizon');
  assert.ok(hinged.elbow === 2 * 189 && hinged.knee >= 189, `the hinges were measured: ${JSON.stringify(hinged)}`);
  // Looking right is to the jumper's own right (+z once posed), and well round.
  poser.pose({ legs: 0, arms: 0, arch: 0, turn: 1, look: 1 });
  assert.ok(carried(B.head, 0, 0, 1).z > 0.8);
  poser.pose({ legs: 0, arms: 0, arch: 0, turn: -1, look: -1 });
  assert.ok(carried(B.head, 0, 0, 1).z < -0.8);
});

test('3D jumper: the joints are where the drawing has them, in metres', () => {
  const model = buildModel({ legs: 1, arms: -1, arch: 1, turn: 1, look: 1 });
  const t = targets({ legs: 1, arms: -1, arch: 1, turn: 1, look: 1 });
  const near = (v, p) => assert.ok(v.distanceTo(new THREE.Vector3(p[0] * METRE, p[1] * METRE, p[2] * METRE)) < 1e-9);
  near(t.hips, model.spine.points[0]);
  near(t.chest, model.spine.points[2]);
  near(t.side.R.elbow, model.upperArmR.points[1]);
  near(t.side.L.knee, model.thighL.points[1]);
  // The feet too: the toes are pointed in the drawing itself, and the 3D person takes them from it.
  for (const side of ['R', 'L']) {
    near(t.side[side].ankle, model[`foot${side}`].points[0]);
    near(t.side[side].toe, model[`foot${side}`].points[1]);
  }
  assert.ok(Math.abs(92 * METRE - 1.76) < 1e-12, 'the drawing\'s 92 units are the 3D student\'s 1.76 m');
});

test('3D jumper: it is turned, placed and looked at exactly as the drawing is', () => {
  const points = [[10, 2, 3], [-4, 7, -6], [1, -9, 5], [0, 0, 12]];
  const [size, small] = [1.9, COMPASS.size];
  const views = [{ heading: 0, tilt: 0, rock: 0 }, { heading: 37, tilt: 0, rock: 0, x: 30, y: -50 }, { heading: -120, tilt: 6, rock: -4, x: -110, y: 75 }, { heading: 250, tilt: -5, rock: 9, x: 5, y: 5 }];
  // From exactly the side, and from the small height the 3D jumper is shown at.
  for (const above of [0, 10, 18]) {
    const side = sideCamera(SCENE, above);
    const top = topCamera(COMPASS.radius);
    for (const view of views) {
      const q = turnOf(view);
      const drawing = (camera) => projectModel({ part: { points } }, { heading: view.heading, tilt: view.tilt, roll: view.rock, camera, above }).part.points;
      const [drawnSide, drawnTop] = [drawing('side'), drawing('top')];
      const spot = new THREE.Vector3(...spotOf(view, above));
      points.forEach((p, i) => {
        // The scene's own units: X to the screen's right, Y up, Z to the viewer.
        const s = new THREE.Vector3(...p).multiplyScalar(size).applyQuaternion(q).add(spot).project(side);
        const want = { x: (view.x ?? 0) + drawnSide[i].x * size, y: (view.y ?? 0) + drawnSide[i].y * size };
        assert.ok(Math.abs(s.x * SCENE.width / 2 - want.x) < 1e-9 && Math.abs(-s.y * SCENE.height / 2 - want.y) < 1e-9, `side view from ${above} degrees above, ${JSON.stringify(view)}`);
        const c = new THREE.Vector3(...p).multiplyScalar(small).applyQuaternion(q).project(top);
        assert.ok(Math.abs(c.x * COMPASS.radius - drawnTop[i].x * small) < 1e-9 && Math.abs(-c.y * COMPASS.radius - drawnTop[i].y * small) < 1e-9, `view from above, ${JSON.stringify(view)}`);
        // Front to back, the body is far inside what each camera draws (-1 nearest, 1 farthest): no part of it is cut away.
        assert.ok(Math.abs(s.z) < 0.5 && Math.abs(c.z) < 0.5, `depth from the side ${s.z}, from above ${c.z}`);
      });
    }
  }
  // While the 3D jumper shows, the air dots flow round the drawing's shape seen from the same height.
  assert.match(read('js/freefall/view.js'), /this\.figure\.update\(pose, \{ \.\.\.view, x, y, above: this\.three\?\.above \?\? 0 \}\)/);
  assert.match(read('js/freefall/3d/scene.js'), /above: ABOVE,/);
  // And the drawing does show itself from that height when asked: its side view, never the compass's.
  const turning = { ...NEUTRAL, turn: 1, look: 1 };
  const lean = { heading: 40, tilt: 6, rock: 4 };
  const fromAbove = figureMarkup('side', size, turning, { ...lean, above: 10 });
  assert.notEqual(fromAbove, figureMarkup('side', size, turning, lean));
  const head = projectModel(buildModel(turning), { heading: 40, tilt: 6, roll: 4, camera: 'side', above: 10 }).head.points[0];
  assert.ok(fromAbove.includes(`cx="${head.x.toFixed(1)}" cy="${head.y.toFixed(1)}"`), 'the head is where the view from ten degrees above has it');
  assert.equal(figureMarkup('top', small, turning, { ...lean, above: 10 }), figureMarkup('top', small, turning, lean));
});

/**
 * A device whose frame takes costOf(level, time) ms plays the scene and follows the watch's advice, as
 * the scene does (scene.js watchSpeed).
 * tick: the screen's own pace (ms); a frame is shown at the first tick after its work is done.
 * from, well: what the page remembers of an earlier visit (the picture to start from; that it was drawn well).
 * @returns {{at: number, frames: number, level: object|'off', lasting: boolean}[]} Each step of the picture:
 *   when, after how many frames, what to, and whether the page would remember it.
 */
function slowDevice(costOf, { seconds = 60, tick = 1000 / 60, from = { ratio: 2, compass: true }, well = false } = {}) {
  const watch = createSpeedWatch({ well });
  let level = from;
  const steps = [];
  let frames = 0;
  for (let time = 0; time < seconds * 1000;) {
    time = Math.ceil((time + costOf(level, time)) / tick - 1e-9) * tick;
    frames += 1;
    const usual = watch.frame(time);
    if (usual === null) continue;
    const { level: next, lasting } = watch.judge(usual, level);
    if (next === null) return [...steps, { at: time, frames, level: 'off', lasting }];
    if (next !== level) steps.push({ at: time, frames, level: next, lasting });
    level = next;
  }
  return steps;
}

test('3D jumper: a slow device gets a lighter picture within seconds, and the drawing back if that is not enough', () => {
  const full = { ratio: 2, compass: true };
  const [noCompass, lightest] = [{ ratio: 2, compass: false }, { ratio: 1, compass: false }];
  assert.equal(stepDown(16.7, full), full, 'smooth: nothing changes');
  assert.equal(stepDown(33.4, full), full, '30 frames a second (a phone saving power) is not slow');
  assert.equal(stepDown(39, full), full);
  assert.deepEqual(stepDown(41.7, full), noCompass, '24 frames a second is');
  assert.deepEqual(slowDevice(() => 8), []);
  assert.deepEqual(slowDevice(() => 20), [], 'every second tick of the screen: 30 frames a second');
  assert.deepEqual(slowDevice(() => 8, { tick: 1000 / 30 }), [], 'a screen held at 30');
  assert.deepEqual(slowDevice(() => 8, { tick: 1000 / 120 }), []);

  // Each step only as far as needed, and soon. The compass goes first: it is the jumper drawn a second
  // time, and its drawing takes its place with the least to miss.
  const compass = slowDevice((l) => (l.compass ? 50 : 20));
  assert.deepEqual(compass.map((s) => s.level), [noCompass]);
  assert.ok(compass[0].at < 2500, `the compass's drawing is back after ${compass[0].at} ms`);
  const both = slowDevice((l) => (l.compass ? 70 : l.ratio > 1 ? 45 : 25));
  assert.deepEqual(both.map((s) => s.level), [noCompass, lightest]);
  assert.ok(both[1].at < 5000);
  const held = slowDevice((l) => (l.compass ? 70 : l.ratio > 1 ? 55 : 45));
  assert.deepEqual(held.at(-1).level, lightest, '20 frames a second are kept: slower than wished, but it moves');
  const off = slowDevice((l) => (l.compass ? 110 : l.ratio > 1 ? 90 : 75));
  assert.deepEqual(off.map((s) => s.level), [noCompass, lightest, 'off']);
  assert.ok(off[2].at < 8000, `the drawing is back after ${off[2].at} ms`);
  // A screen with one pixel for each of the page's has no pixels to give up.
  assert.equal(stepDown(45, lightest), lightest, 'on the lightest picture, 20 frames a second are kept as they are');
  assert.deepEqual(stepDown(45, { ratio: 1, compass: true }), { ratio: 1, compass: false });
  assert.equal(stepDown(70, { ratio: 1, compass: false }), null);
  assert.equal(stepDown(70, { ratio: 0.8, compass: false }), null, 'nor has a page zoomed out');

  // Far too slow: all the way down at once, then the drawing.
  const hopeless = slowDevice(() => 300);
  assert.deepEqual(hopeless.map((s) => s.level), [lightest, 'off']);
  assert.ok(hopeless[1].at < 6500);
  const frozen = slowDevice(() => 2000);
  assert.equal(frozen.at(-1).level, 'off');
  assert.ok(frozen.at(-1).frames <= 8, 'a device that takes seconds a frame is not made to draw many');
  // None of these devices ever drew the picture well: each step is worth remembering for the next visit.
  for (const steps of [compass, both, held, off, hopeless, frozen]) assert.ok(steps.length >= 1 && steps.every((s) => s.lasting === true), JSON.stringify(steps));

  // Real frames are not evenly timed. 30 frames a second with times that are off by up to 3 ms either
  // way (far more than the browser's frame times are) is still never taken for slow, in two minutes of play.
  let seed = 4321;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let run = 0; run < 40; run += 1) {
    const watch = createSpeedWatch();
    let level = full;
    for (let i = 1; i <= 120 * 30; i += 1) {
      const usual = watch.frame(i * (1000 / 30) + (random() * 2 - 1) * 3);
      if (usual !== null) level = watch.judge(usual, level).level;
    }
    assert.equal(level, full, `run ${run}`);
  }

  // What is not a slow device: the first frames, one hitch, and the time away in another tab.
  const watch = createSpeedWatch();
  const verdicts = [];
  let time = 0;
  const play = (frames, gap) => { for (let i = 0; i < frames; i += 1) { time += gap; const m = watch.frame(time); if (m !== null) verdicts.push(m); } };
  play(2, 240); // pictures going to the graphics chip
  play(40, 1000 / 60);
  play(1, 750); // one hitch
  play(200, 1000 / 60);
  watch.reset();
  time += 60_000; // a minute in another tab
  play(200, 1000 / 60);
  assert.ok(verdicts.length >= 3 && verdicts.every((m) => Math.abs(m - 1000 / 60) < 0.01), JSON.stringify(verdicts)); // a verdict about every 1.7 s of play
  assert.ok(SPEED.warmUp + SPEED.window <= 2000, 'a verdict within two seconds');
  assert.ok(SPEED.slow > 1000 / 30 + 6 && SPEED.slow < 50 - 6 && SPEED.tooSlow > 50 + 6 && SPEED.tooSlow < 1000 / 15 - 6, 'the lines lie well between the paces a screen can show');

  // The time given to the watch is the one the browser gave the frame, not the clock after the drawing.
  const scene = read('js/freefall/3d/scene.js');
  assert.match(scene, /const usual = speed\.frame\(time\);/);
  assert.match(scene, /if \(show\(\)\) watchSpeed\(moving, time\);/);
  assert.match(read('js/freefall/main.js'), /view\.draw\(\{ pose: shown, state, dt: moving \? dt : 0, now \}\);/);

  // A level is only used if it is a real one.
  assert.deepEqual(keptLevel({ ratio: 1, compass: false }), { ratio: 1, compass: false });
  for (const junk of [null, undefined, 'off', 3, {}, { ratio: 'x', compass: true }, { ratio: 99, compass: true }, { ratio: 1 }]) assert.equal(keptLevel(junk), null);
});

test('3D jumper: a device that proved slow is remembered, for this release and a day at most', () => {
  const [hour, day] = [60 * 60 * 1000, 24 * 60 * 60 * 1000];
  const [now, release] = [1_800_000_000_000, '?v=2026-12-23.1'];
  const off = rememberLevel('off', release, now);
  assert.equal(recallLevel(off, release, now + 3 * hour), 'off', 'too slow: not asked again on the next visit that day');
  assert.equal(recallLevel(off, release, now + 23 * hour), 'off');
  const lighter = rememberLevel({ ratio: 1, compass: false }, release, now);
  assert.deepEqual(recallLevel(lighter, release, now + hour), { ratio: 1, compass: false }, 'a lighter picture: the next visit starts from it');
  assert.equal(recallLevel(off, '?v=2026-12-30.1', now + hour), null, 'a new release of the page gets a new try');
  // No measure can tell a device that is too slow from one that was busy for some seconds, so the
  // memory is short: the next day every device gets a new try.
  assert.equal(KEPT_DAYS, 1);
  assert.equal(recallLevel(off, release, now + 25 * hour), null, 'the next day: a new try, also for a device that was only busy');
  assert.equal(recallLevel(lighter, release, now + 25 * hour), null);
  assert.equal(recallLevel(off, release, now + (KEPT_DAYS + 1) * day), null);
  assert.equal(recallLevel(off, release, now - 3 * day), null, 'a time in the future is not believed');
  assert.equal(recallLevel(off, release, now - 1000), 'off', 'a clock a second behind is');
  for (const junk of [null, undefined, '', 'off', '{', '[]', '3', 'null', JSON.stringify({ release, at: 'x', level: 'off' }), JSON.stringify({ release, at: now, level: 7 }), JSON.stringify({ release, at: now })]) {
    assert.equal(recallLevel(junk, release, now), null, String(junk));
  }
  assert.equal(KEPT_KEY, 'qp.freefall3d');

  // That the device drew its picture well is kept with the level, and counts as long as the level does.
  const nothing = { level: null, well: false, at: null };
  assert.equal(rememberLevel('off', release, now), JSON.stringify({ release, at: now, level: 'off' }), 'the text the page wrote before is the text it writes now');
  const well = rememberLevel(null, release, now, true);
  assert.deepEqual(recallDevice(well, release, now + hour), { level: null, well: true, at: now }, 'the whole picture, drawn well');
  assert.equal(recallLevel(well, release, now + hour), null);
  const lighterWell = rememberLevel({ ratio: 1, compass: false }, release, now, true);
  assert.deepEqual(recallDevice(lighterWell, release, now + 23 * hour), { level: { ratio: 1, compass: false }, well: true, at: now });
  assert.deepEqual(recallDevice(lighter, release, now + hour), { level: { ratio: 1, compass: false }, well: false, at: now });
  assert.deepEqual(recallDevice(off, release, now + hour), { level: 'off', well: false, at: now });
  assert.deepEqual(recallDevice(rememberLevel('off', release, now, true), release, now + hour), { level: 'off', well: false, at: now }, 'a device that is off did not draw well');
  for (const gone of [[well, release, now + 25 * hour], [well, '?v=2026-12-30.1', now + hour], [well, release, now - 3 * day], [null, release, now], ['{', release, now], [JSON.stringify({ release, level: null, well: true }), release, now]]) {
    assert.deepEqual(recallDevice(...gone), nothing, String(gone[0]));
  }
  assert.deepEqual(recallDevice(JSON.stringify({ release, at: now, level: null, well: 'yes' }), release, now), { level: null, well: false, at: now }, 'only a plain yes counts');
  assert.deepEqual(recallDevice(null), nothing);
});

test('3D jumper: the page asks the browser for one frame at a time, whatever is pressed between two frames', () => {
  // The simulator's loop as main.js has it: frame() draws and, while the scene runs, asks for the next
  // frame; Pause stops asking, Play asks again.
  const browser = { queue: [], requestAnimationFrame(fn) { this.queue.push(fn); return this.queue.length; } };
  /** The browser draws a frame: every function asked for since the last one runs, with the same time. */
  const screenFrame = (time) => browser.queue.splice(0).forEach((fn) => fn(time));
  let paused = false;
  const drawn = [];
  const nextFrame = frameAsker((now) => frame(now), browser);
  function frame(now) {
    drawn.push(now);
    if (!paused) nextFrame();
  }
  const setPaused = (next) => { paused = next; if (!paused) nextFrame(); };
  nextFrame();
  nextFrame();
  assert.equal(browser.queue.length, 1, 'asked twice before a frame: one frame is on its way');
  screenFrame(16);
  screenFrame(32);
  assert.deepEqual(drawn, [16, 32], 'one frame of the page for each frame of the screen');
  // Pause and Play between two frames (two quick taps on a phone that is slow to answer).
  setPaused(true);
  setPaused(false);
  assert.equal(browser.queue.length, 1, 'still one frame on its way');
  for (const time of [48, 64, 80]) screenFrame(time);
  assert.deepEqual(drawn, [16, 32, 48, 64, 80], 'and still one frame of the page for each frame of the screen');
  // Paused: the frame on its way is drawn, and no other follows until Play.
  setPaused(true);
  screenFrame(96);
  screenFrame(112);
  assert.deepEqual(drawn.slice(5), [96]);
  assert.equal(browser.queue.length, 0);
  setPaused(false);
  setPaused(true);
  setPaused(false);
  screenFrame(128);
  screenFrame(144);
  assert.deepEqual(drawn.slice(6), [128, 144]);
  // A frame that fails does not stop the asking for good: the next Play asks again.
  const failing = frameAsker(() => { throw new Error('a frame failed'); }, browser);
  browser.queue.length = 0;
  failing();
  assert.throws(() => screenFrame(160), /a frame failed/);
  failing();
  assert.equal(browser.queue.length, 1);
  // main.js asks only through this: at its three places, and nowhere straight from the browser.
  const main = read('js/freefall/main.js');
  assert.ok(!/requestAnimationFrame/.test(main), 'main.js does not ask the browser itself');
  assert.match(main, /const nextFrame = frameAsker\(\(now\) => frame\(now\)\);/);
  assert.equal(main.match(/nextFrame\(\);/g).length, 3, 'after a frame of a running scene, on Play, and at the start');
  assert.match(main, /\n    if \(moving\) nextFrame\(\);\n  \}\n/);
  assert.match(main, /\n    last = null;\n    if \(!paused\) nextFrame\(\);\n  \};\n/);
  assert.match(main, /\n  frame\(performance\.now\(\), true\);\n  if \(!paused\) nextFrame\(\);\n/);
});

/**
 * Frames played into a speed watch: each step is a gap in ms, [gap, how many of them], or 'reset' (the
 * scene stood still or was out of sight). Answers every verdict the watch gave, with the frame it came at.
 */
function playedInto(watch, steps, from = 0) {
  const verdicts = [];
  let [time, frames] = [from, 0];
  watch.frame(time);
  for (const step of steps) {
    if (step === 'reset') { watch.reset(); time += 1000; watch.frame(time); continue; }
    const [gap, times] = Array.isArray(step) ? step : [step, 1];
    for (let i = 0; i < times; i += 1) {
      time += gap;
      frames += 1;
      const usual = watch.frame(time);
      if (usual !== null) verdicts.push({ usual, frames });
    }
  }
  return { verdicts, time };
}
const played = (...steps) => playedInto(createSpeedWatch(), steps).verdicts;
/**
 * The same frames, and every verdict taken to the watch's judge() as the scene does. Answers each change
 * of the picture (what to, after how many frames, whether the page would remember it), and whether the
 * watch has seen the device draw well by the end.
 * from, well: what the page remembers of an earlier visit.
 */
function playedThrough(steps, { from = { ratio: 2, compass: true }, well = false } = {}) {
  const watch = createSpeedWatch({ well });
  const changes = [];
  let level = from;
  let [time, frames] = [0, 0];
  watch.frame(time);
  for (const step of steps) {
    if (step === 'reset') { watch.reset(); time += 1000; watch.frame(time); continue; }
    const [gap, times] = Array.isArray(step) ? step : [step, 1];
    for (let i = 0; i < times && level !== null; i += 1) {
      time += gap;
      frames += 1;
      const usual = watch.frame(time);
      if (usual === null) continue;
      const { level: next, lasting } = watch.judge(usual, level);
      if (next !== level) changes.push({ level: next ?? 'off', lasting, frames });
      level = next;
    }
  }
  return { changes, well: watch.well };
}

test('3D jumper: a few long frames are a bad moment, not a slow device', () => {
  const fast = 1000 / 60;
  const full = { ratio: 2, compass: true };
  const [noCompass, lightest] = [{ ratio: 2, compass: false }, { ratio: 1, compass: false }];
  /** Nothing changes, and by the end the watch has seen the device draw well (so it went on measuring). */
  const nothing = (steps, what, options) => {
    const { changes, well } = playedThrough(steps, options);
    assert.deepEqual(changes, [], what);
    assert.equal(well, true, `${what}: the watch went on measuring`);
  };
  // What a step down costs on a device that has not yet drawn well: it is kept for the day, and from the
  // lightest picture the next one is the drawing. So it takes more than a hitch.
  // The first frames of a movement, however long: pictures and programs still going to the graphics chip.
  nothing([600, 600, [fast, 400]], 'two long frames at the start');
  nothing([1100, 1100, [fast, 400]], 'two very long frames at the start');
  nothing([3000, [fast, 400]], 'one frame of seconds at the start');
  // In the middle of smooth play, before the device's first verdict: once a quick frame has been counted,
  // long frames after it are a freeze, not the device's pace. (The reviewer's cases: each of them once
  // cost a good device its compass and its pixels for the day, or the whole 3D jumper.)
  nothing([[fast, 60], 600, 600, [fast, 400]], 'two long frames a second into the first measure');
  nothing([[fast, 40], 1100, 1100, [fast, 400]], 'two very long frames 0.67 s into the first measure');
  nothing([[fast, 35], 1100, 1100, [fast, 400]], 'the same, 0.58 s into it');
  nothing([[fast, 31], 1000, 1000, [fast, 400]], 'two frames of a second, right after the first counted frame');
  nothing([[fast, 31], 1000, 1000, [fast, 32], 1000, 1000, [fast, 400]], 'and twice over');
  nothing([[fast, 31], 1000, 1000, [fast, 400]], 'the same on a device that starts from the lightest picture it needed', { from: lightest });
  nothing([[fast, 31], 2000, 2000, [fast, 400]], 'two frames of two seconds');
  nothing([[fast, 31], 700, 700, 700, [fast, 400]], 'three long frames');
  nothing([[fast, 31], 501, 501, 501, 501, [fast, 400]], 'four frames of half a second');
  // After the device's first verdict.
  nothing([[fast, 300], 600, 600, 600, 600, [fast, 400]], 'four long frames in a row on a device that drew smoothly');
  nothing([[fast, 300], 2500, 2500, [fast, 400]], 'five seconds lost on a device that drew smoothly');
  nothing([600, fast, 600, fast, 600, fast, 600, [fast, 400]], 'long frames with normal ones between');
  nothing([450, 450, 450, 450, [fast, 400]], 'frames of nearly half a second');
  nothing([5000, [fast, 400]], 'one freeze of five seconds');
  // The computer slept with the page on screen (no word from the browser), and woke up slowly.
  nothing([[fast, 300], 3_600_000, 700, [fast, 400]], 'an hour away, then one long frame');
  nothing([3_600_000, 700, 700, [fast, 400]], 'an hour away before the first verdict, then two long frames');
  nothing([[fast, 300], 3_600_000, 3000, 2000, 1000, [fast, 400]], 'an hour away, then a slow wake');
  nothing([[fast, 300], 3_600_000, 3_600_000, 7000, [fast, 400]], 'away again and again, on a device that drew smoothly');
  // What the scene forgets when it stood still is forgotten: two long frames with a pause between are not two in a row.
  nothing([fast, [fast, 35], 2500, 'reset', [fast, 35], 2500, [fast, 400]], 'a long frame, a rest, a long frame');
  nothing([fast, [fast, 35], 1500, 'reset', [fast, 35], 600, 600, [fast, 400]], 'a long frame, a rest, two shorter ones');
  // (25 frames of 20 ms are the warm-up to the millisecond: the frame after them is the first one counted.)
  nothing([[20, 25], 2500, 'reset', [20, 25], 2500, [fast, 400]], 'a long frame, a rest, and the first frame counted after it is long too');
  // Nor are two long frames with a normal one between them.
  nothing([[20, 25], 1100, 20, 1100, [fast, 400]], 'two very long frames with a normal one between');
  // And the two seconds are counted from the first long frame of the run, not from an earlier one.
  nothing([[20, 25], 900, 20, 600, 600, [fast, 400]], 'a long frame, a normal one, then two long ones of 1.2 s together');
  nothing([[20, 25], 2500, 'reset', [20, 25], 600, 600, [fast, 400]], 'a long frame, a rest, then two long ones of 1.2 s together');
  // What the page remembers counts too: a device that drew its picture well on an earlier visit is busy,
  // not slow, also when the trouble comes before this visit's first verdict.
  nothing([2000, 2000, 2000, [fast, 400]], 'frames of seconds from the very start, on a device the page saw draw well', { well: true });
  nothing([6000, 6000, [fast, 400]], 'two freezes of six seconds from the very start, on such a device', { well: true });

  // A device that is hopeless is still found at once, and is not made to draw the six frames of a verdict:
  // nothing but long frames, one after the other, from the start of a measure.
  assert.deepEqual(played(2000, 2000, 2000), [{ usual: Infinity, frames: 3 }], 'two seconds a frame: the first is the warm-up, the next two settle it');
  assert.deepEqual(played(700, 700, 700, 700), [{ usual: Infinity, frames: 4 }], 'three long frames in a row that took two seconds');
  assert.deepEqual(played(700, 700, 700), [], 'less than two seconds of them is not enough');
  assert.deepEqual(played(6000, 6000), [{ usual: Infinity, frames: 2 }], 'frames too long to be frames, twice in a row');
  assert.deepEqual(played(6000, fast, 6000, [fast, 20]), [], 'but not with a normal frame between');
  assert.deepEqual(playedThrough([2000, 2000, 2000]).changes, [{ level: lightest, lasting: true, frames: 3 }], 'all the way down at once, and remembered');
  assert.deepEqual(playedThrough([[2000, 7]]).changes.at(-1), { level: 'off', lasting: true, frames: 7 }, 'and the drawing is back after seven frames in all');
  // A hopeless device whose frames are uneven is found by its usual frame, a few frames later.
  assert.deepEqual(playedThrough([600, 450, 600, 600, 600, 600, 600]).changes, [{ level: lightest, lasting: true, frames: 7 }]);
  // The price of finding it at once: a device that has never drawn well and freezes for three frames of
  // a second right as the jumper first moves shows nothing but long frames too, and no measure can tell
  // it from a hopeless one. It gets the lightest picture, for that day.
  assert.deepEqual(playedThrough([[fast, 20], 1000, 1000, 1000, [fast, 400]]).changes, [{ level: lightest, lasting: true, frames: 23 }]);

  // A device that drew well and then becomes very slow for good is busy: it is helped one step at a time,
  // each after two slow verdicts, and nothing of it is remembered. Its frames of more than half a second
  // are verdicts at once, so it does not draw six of them for each.
  for (const [cost, within] of [[600, 25_000], [1000, 30_000], [2000, 50_000]]) {
    const { changes } = playedThrough([[fast, 300], [cost, 60]]);
    assert.deepEqual(changes.map((c) => [c.level, c.lasting]), [[noCompass, false], [lightest, false], ['off', false]], `${cost} ms a frame after a smooth start`);
    const ms = changes.map((c) => (c.frames - 300) * cost);
    assert.ok(ms[2] <= within, `${cost} ms a frame: the drawing is back after ${ms[2]} ms (steps after ${ms})`);
    assert.ok(ms[0] >= 2 * SPEED.stalled, `${cost} ms a frame: the first step takes two verdicts (${ms[0]} ms)`);
  }
  assert.ok(SPEED.stalls >= 2 && SPEED.stalled >= 2 * SPEED.stall && SPEED.away > SPEED.stalled, 'one long frame alone never settles anything');
  assert.deepEqual(playedThrough([[fast, 300]]).changes, []);
  // The picture a visit starts from is never changed itself: each step down is a new one.
  assert.deepEqual(playedThrough([[2000, 7]], { from: full }).changes.at(-1), { level: 'off', lasting: true, frames: 7 });
  assert.deepEqual(full, { ratio: 2, compass: true }, 'the picture handed in is as it was');
});

test('3D jumper: a device that drew the picture well is only busy when it gets slow: it steps down late, one step at a time, for this visit', () => {
  const full = { ratio: 2, compass: true };
  const [noCompass, lightest] = [{ ratio: 2, compass: false }, { ratio: 1, compass: false }];
  const window = SPEED.warmUp + SPEED.window;
  assert.equal(SPEED.twice, 2);

  // The rule itself (judge), verdict by verdict.
  const watch = createSpeedWatch();
  assert.equal(watch.well, false, 'a new watch has seen nothing yet');
  assert.equal(watch.judge(1000 / 60, full).level, full, 'drawn well: the same picture (the very same object: the scene compares)');
  assert.equal(watch.well, true);
  assert.deepEqual(watch.judge(150, full), { level: full, lasting: false }, 'one slow measure: nothing yet');
  assert.deepEqual(watch.judge(1000 / 60, full), { level: full, lasting: false }, 'a good one between');
  assert.deepEqual(watch.judge(150, full), { level: full, lasting: false }, 'starts the count again');
  assert.deepEqual(watch.judge(150, full), { level: noCompass, lasting: false }, 'two in a row: one step, and nothing to remember');
  assert.deepEqual(watch.judge(900, noCompass), { level: noCompass, lasting: false }, 'the count starts again after a step');
  watch.reset(); // the scene stood still between two movements: the two measures are still one after the other
  assert.deepEqual(watch.judge(900, noCompass), { level: lightest, lasting: false }, 'one step at a time, however slow the frames');
  assert.deepEqual(watch.judge(Infinity, lightest), { level: lightest, lasting: false });
  assert.deepEqual(watch.judge(Infinity, lightest), { level: null, lasting: false }, 'the drawing is back, for this visit');
  assert.equal(watch.well, true, 'slow verdicts do not take back that it drew well');
  // A device that never drew the picture well is taken at its word, and that is worth remembering.
  assert.deepEqual(createSpeedWatch().judge(150, full), { level: lightest, lasting: true }, 'far too slow: all the way down at once');
  assert.deepEqual(createSpeedWatch().judge(Infinity, lightest), { level: null, lasting: true });
  const weak = createSpeedWatch();
  assert.deepEqual(weak.judge(50, full), { level: noCompass, lasting: true });
  assert.deepEqual(weak.judge(45, noCompass), { level: lightest, lasting: true });
  assert.equal(weak.well, false, 'it has not drawn any picture well yet');
  assert.deepEqual(weak.judge(45, lightest), { level: lightest, lasting: false }, '20 frames a second on the lightest picture are kept: that picture it can draw');
  assert.equal(weak.well, true);
  assert.deepEqual(weak.judge(70, lightest), { level: lightest, lasting: false }, 'so one slow measure no longer ends it');
  assert.deepEqual(weak.judge(70, lightest), { level: null, lasting: false }, 'two do, for this visit: the page keeps the lightest picture for the next one');
  // Only judge() says that a device drew well: frames alone, with no verdict taken to it, do not.
  const unasked = createSpeedWatch();
  assert.ok(playedInto(unasked, [[1000 / 60, 200]]).verdicts.length >= 1);
  assert.equal(unasked.well, false);
  // What the page remembers of an earlier visit: such a device starts as one that drew well.
  const known = createSpeedWatch({ well: true });
  assert.equal(known.well, true);
  assert.deepEqual(known.judge(150, full), { level: full, lasting: false }, 'slow at its first measure: busy, nothing yet');
  assert.deepEqual(known.judge(Infinity, full), { level: noCompass, lasting: false }, 'two in a row: one step, however slow, and nothing to remember');
  assert.equal(createSpeedWatch({}).well, false);
  assert.equal(createSpeedWatch({ well: undefined }).well, false);

  // A device that draws smoothly for five seconds, is then kept busy (every frame takes `cost` ms) for
  // `ms`, and is free again. The spell begins at every point of the watch's window.
  const spell = (cost, ms, start, options) => slowDevice((level, time) => (time >= start && time < start + ms ? cost : 8), options);
  // (A spell that begins as a measure's warm-up ends is slow for all that measure counts, 1.2 s, and the
  // next measure takes 1.7 s more: a step takes 2.9 s of slow frames at the very least.)
  const starts = Array.from({ length: 70 }, (_, i) => 5000 + i * 25);
  for (const start of starts) {
    for (const [cost, ms] of [[45, 2400], [60, 2400], [150, 2400], [600, 3000], [2000, 3000]]) {
      assert.deepEqual(spell(cost, ms, start), [], `${ms} ms of ${cost} ms frames from ${start}: less than two measures, nothing changes`);
    }
    // The reviewer's spells: 24 and 34 frames of 150 ms once cost this device the compass and its pixels, or 3D for the day.
    for (const frames of [24, 34]) {
      const steps = spell(150, frames * 150, start);
      assert.ok(steps.length <= 1 && steps.every((s) => !s.lasting && s.level.compass === false && s.level.ratio === 2), `${frames} frames of 150 ms from ${start}: ${JSON.stringify(steps)}`);
    }
  }
  // Busy for good: the compass's drawing first, then fewer pixels, then the whole drawing; each after two
  // measures, and none of it is remembered.
  for (const cost of [50, 70, 150, 600]) {
    const steps = spell(cost, Infinity, 5000);
    const want = cost > SPEED.tooSlow ? [noCompass, lightest, 'off'] : [noCompass, lightest];
    assert.deepEqual(steps.map((s) => s.level), want, `${cost} ms a frame`);
    assert.ok(steps.every((s) => s.lasting === false), `${cost} ms a frame: nothing is remembered`);
    steps.forEach((s, i) => assert.ok(s.at - 5000 >= (i + 1) * SPEED.twice * window - 1e-6, `${cost} ms a frame: step ${i + 1} comes after ${s.at - 5000} ms`));
  }
  const busy = spell(150, Infinity, 5000);
  assert.ok(busy[0].at - 5000 < 6000 && busy[2].at - 5000 < 15_000, `a device that stays slow is still helped within seconds: ${busy.map((s) => Math.round(s.at - 5000))}`);
  // On a device that starts from a remembered lighter picture and draws it well, the same holds.
  const kept = slowDevice((level, time) => (time >= 5000 ? 150 : 8), { from: lightest });
  assert.deepEqual(kept.map((s) => [s.level, s.lasting]), [['off', false]]);

  // A device the page saw draw well on an earlier visit, busy at the very start of this one (the reviewer's
  // second visit: a reload while the phone is still busy). Busy for 3.8 s: without what the page remembers
  // that is a slow device, and the 3D jumper is gone for the day.
  const reload = (options) => slowDevice((level, time) => (time < 3800 ? 150 : 8), options);
  assert.deepEqual(reload().map((s) => [s.level, s.lasting]), [[lightest, true], ['off', true]], 'a first visit that starts like this is taken for a slow device');
  const remembered = reload({ well: true });
  assert.ok(remembered.length <= 1 && remembered.every((s) => !s.lasting && s.level.compass === false && s.level.ratio === 2), `remembered as drawing well: ${JSON.stringify(remembered)}`);
  assert.deepEqual(slowDevice((level, time) => (time < 2400 ? 150 : 8), { well: true }), [], 'and 2.4 s of it change nothing');
  // Busy for good from the very start: one step at a time, each after two measures, nothing remembered.
  const stuck = slowDevice(() => 150, { well: true });
  assert.deepEqual(stuck.map((s) => [s.level, s.lasting]), [[noCompass, false], [lightest, false], ['off', false]]);
  stuck.forEach((s, i) => assert.ok(s.at >= (i + 1) * SPEED.twice * window - 1e-6, `step ${i + 1} after ${s.at} ms`));
  // The same from a lighter picture it was remembered to draw well.
  assert.deepEqual(slowDevice(() => 150, { well: true, from: lightest }).map((s) => [s.level, s.lasting]), [['off', false]]);
});

test('3D jumper: the baked files are whole', () => {
  for (const file of ['jumper.json', 'jumper.bin', 'skin.jpg', 'eye.jpg', 'brow.png', 'CREDITS.txt']) assert.ok(existsSync(path(`data/jumper/${file}`)), file);
  assert.deepEqual(Object.keys(meta.meshes).sort(), ['brows', 'eyes', 'shoes', 'skin', 'suit']);
  const names = meta.bones.map((b) => b.name);
  assert.equal(new Set(names).size, names.length);
  meta.bones.forEach((b, i) => assert.ok(b.parent < i, `${b.name} comes after its parent`));
  // The two data files are one bake's: the size and the bake's name stand in both.
  assert.deepEqual(meta.file, { bytes: bin.length, id: fileId(bin) });
  assert.match(meta.file.id, /^[0-9a-f]{8}$/);
  for (const [name, mesh] of Object.entries(meta.meshes)) {
    for (const [key, a] of Object.entries(mesh.attributes)) {
      assert.ok(a.offset % 4 === 0 && a.offset >= HEADER && a.offset + a.count * TYPES[a.type].BYTES_PER_ELEMENT <= bin.length, `${name}.${key} lies inside the file`);
      // A divisor that is not a whole number would be a rounded one: that once put the face's picture on wrong.
      if (a.div !== undefined) assert.ok(Number.isInteger(a.div) && a.div > 1, `${name}.${key} div`);
    }
    assert.equal(mesh.attributes.position.count, mesh.vertices * 3);
    assert.equal(mesh.attributes.index.count, mesh.triangles * 3);
    assert.ok(array(mesh.attributes.index).every((i) => i < mesh.vertices), `${name}: every corner is a vertex it has`);
    assert.ok(array(mesh.attributes.skinIndex).every((b) => b < meta.bones.length), `${name}: every bone exists`);
    const weights = array(mesh.attributes.skinWeight);
    for (let i = 0; i < mesh.vertices; i += 1) assert.equal(weights[i * 4] + weights[i * 4 + 1] + weights[i * 4 + 2] + weights[i * 4 + 3], 255, `${name}: vertex ${i} is fully held`);
  }
  for (const name of ['skin', 'eyes', 'brows']) {
    const uv = array(meta.meshes[name].attributes.uv);
    assert.equal(meta.meshes[name].attributes.uv.div, 65535);
    assert.ok(uv.length === meta.meshes[name].vertices * 2);
  }
  const { rigFit, head } = meta;
  assert.ok(rigFit.thigh.r > 0.073 && rigFit.legK >= 1, 'the leg straps open for this body\'s thighs');
  assert.ok(head.chin.rest[0] < head.eye[1] - 0.09 && head.chin.rest[1] > 0.1, 'the chin cup rests on the chin, not on the throat');
  // Room to grow is not free: these load on every first visit.
  assert.ok(statSync(path('data/jumper/jumper.bin.gz')).size < 330_000, 'jumper.bin.gz');
  assert.ok(statSync(path('data/jumper/skin.jpg')).size < 110_000, 'skin.jpg');
});

test('3D jumper: its numbers are packed to travel small, and open to the same numbers', async () => {
  // Any list survives the packing, whatever its numbers: steps that wrap round, negative ones, both sizes.
  let seed = 12345;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (const Type of [Int8Array, Uint8Array, Int16Array, Uint16Array]) {
    const span = Type.BYTES_PER_ELEMENT === 2 ? 65536 : 256;
    const least = Type.name.startsWith('Int') ? -span / 2 : 0;
    for (const itemSize of [1, 2, 3, 4]) {
      for (const pack of ['delta', 'plain']) {
        const list = Type.from({ length: itemSize * 50 }, (_, i) => (i < 4 ? [least, least + span - 1, 0, least][i] : least + random(span)));
        const bytes = packArray(list, itemSize, pack);
        assert.equal(bytes.length, list.byteLength);
        const moved = new Uint8Array(bytes.length + 8); // not at the file's start
        moved.set(bytes, 8);
        assert.deepEqual(unpackArray(moved, { type: Type.name, offset: 8, count: list.length, itemSize, pack }), list, `${Type.name} x${itemSize} ${pack}`);
      }
    }
  }
  // Triangle corners: vertices numbered as the triangles first use them.
  const corners = [];
  for (let top = 0; corners.length < 3000;) {
    if (!top || random(3) === 0) { corners.push(top); top += 1; } else corners.push(top - 1 - random(Math.min(top, 400)));
  }
  const index = Uint16Array.from(corners);
  assert.deepEqual(unpackArray(packArray(index, 3, 'corner'), { type: 'Uint16Array', offset: 0, count: index.length, itemSize: 3, pack: 'corner' }), index);
  assert.throws(() => packArray(Uint16Array.from([0, 2, 1]), 3, 'corner'), /order/);
  assert.throws(() => packArray(new Float32Array(3), 3, 'plain'));
  assert.throws(() => unpackArray(new Uint8Array(10), { type: 'Int16Array', offset: 4, count: 6, itemSize: 3, pack: 'delta' }), /short/);

  // The two files on the site hold the same numbers; the page opens the compressed one.
  const gz = new Uint8Array(readFileSync(path('data/jumper/jumper.bin.gz')));
  assert.ok(isGzip(gz) && !isGzip(bin));
  assert.deepEqual(new Uint8Array(gunzipSync(gz)), bin, 'jumper.bin.gz is jumper.bin, compressed');
  assert.deepEqual([...bin.subarray(0, 4)], [...MAGIC]);
  assert.deepEqual(await openFile(gz), bin, 'opened as the page opens it');
  assert.deepEqual(await openFile(bin), bin, 'and as it is, when a server opened it on the way');
  await assert.rejects(openFile(new Uint8Array([1, 2, 3, 4, 5])), /not what was expected/);
  await assert.rejects(openFile(Uint8Array.from([...MAGIC, 1, 2])), /not what was expected/, 'a file cut off inside its header');
  await assert.rejects(openFile(Uint8Array.from([0x51, 0x50, 0x4a, 0x31, 0, 0, 0, 0, 0])), /not what was expected/, 'a file of the format before this one');
  // jumper.json and the file must be one bake's: a browser can hold one of them from before an update.
  assert.equal(HEADER, MAGIC.length + 4);
  checkPair(meta, bin);
  const other = bin.slice();
  other[MAGIC.length] ^= 1;
  assert.throws(() => checkPair(meta, other), /not from the same bake/, 'another bake of the same size');
  assert.throws(() => checkPair(meta, bin.subarray(0, bin.length - 4)), /not from the same bake/, 'a file that was cut off');
  assert.throws(() => checkPair({ ...meta, file: undefined }, bin), /not from the same bake/);
  assert.throws(() => buildJumper({ ...meta, file: { ...meta.file, id: '00000000' } }, bin), /not from the same bake/, 'the body is not built from two files that do not belong together');
  for (const mesh of Object.values(meta.meshes)) {
    for (const [key, a] of Object.entries(mesh.attributes)) assert.equal(a.pack, key === 'index' ? 'corner' : ['position', 'uv', 'normal'].includes(key) ? 'delta' : 'plain', key);
  }
  const body = read('js/freefall/3d/body.js');
  assert.match(body, /typeof DecompressionStream === 'function' \? 'jumper\.bin\.gz' : 'jumper\.bin'/, 'a browser that cannot open gzip gets the plain file');
  // The bake uses this same packing code, not a copy of it.
  assert.ok(!/DataView|new (Int16|Uint16|Int8)Array\(bin/.test(body), 'body.js reads the file only through pack.js');
});

test('3D jumper: the suit\'s author is credited where the licence asks for it', () => {
  const credits = read('data/jumper/CREDITS.txt');
  assert.match(credits, /Elvaerwyn/);
  assert.match(credits, /CC-BY/);
  for (const locale of ['pt_BR', 'en_US']) {
    const text = JSON.parse(read(`i18n/${locale}.json`)).freefall.how.credit;
    assert.match(text, /Elvaerwyn/, locale);
    assert.match(text, /CC BY/, locale);
    assert.match(text, /MakeHuman/, locale);
  }
  for (const page of ['freefall.html', 'en/freefall-simulator.html']) assert.match(read(page), /data-i18n-rich="freefall\.how\.credit">[^<]*Elvaerwyn/, `${page} shows the credit without scripts too`);
});
