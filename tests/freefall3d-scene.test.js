// The freefall simulator's 3D scene (js/freefall/3d/scene.js) and the view that shows it, run as they are
// on a stand-in page and a stand-in graphics chip (tests/support/): what the canvas would show, when the
// drawing steps aside for it, and that the drawing is back whenever the 3D picture cannot be trusted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { readFileSync } from 'node:fs';
import { installPage } from './support/fake-page.js';
import * as THREE from './support/three-without-chip.js';
import { chip, newChip } from './support/three-without-chip.js';

// The scene asks for the 3D library by its place in the site (js/gear3d/three.js); here that address is
// answered with the stand-in. This needs Node's registerHooks (Node 22.15 or later). Without it none of
// these tests can run: they are skipped, and one test fails to say so (a run that checks nothing of the
// scene must not look like a run that found nothing wrong).
const canRun = typeof nodeModule.registerHooks === 'function';
const skip = canRun ? false : 'needs a newer Node (module.registerHooks)';
test('3D scene: this Node can run the scene\'s tests', () => {
  assert.ok(canRun, `The 3D scene's tests need Node 22.15 or later (this is ${process.version}): none of them ran.`);
});
const STAND_IN = new URL('./support/three-without-chip.js', import.meta.url).href;
if (canRun) {
  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      const found = nextResolve(specifier, context);
      return found.url.split('?')[0].endsWith('/js/gear3d/three.js') ? { ...found, url: STAND_IN, shortCircuit: true } : found;
    },
  });
}

// One clock for the page: what performance.now() answers is the time of the page's latest frame, so that
// the frame the view draws with no time of its own (the first one, as the jumper shows) fits in with the
// frames a test hands out. (With the computer's own clock in between, the speed watch was given times that
// went backward, and a test of it passed for the wrong reason.)
const pageClock = { now: null };
{
  const real = performance.now.bind(performance);
  Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: () => (pageClock.now ? pageClock.now() : real()) });
}

let page = installPage(); // the scripts look for a page when they are loaded
/** The release the scene believes it belongs to (the page's import map gives the real one its "?v="). */
const RELEASE = '?v=2026-01-02.3';
const { createScene3d } = canRun ? await import(`../js/freefall/3d/scene.js${RELEASE}`) : {};
const { turnOf, createPoser } = canRun ? await import('../js/freefall/3d/pose.js') : {};
const { buildJumper, makeAfterPose } = canRun ? await import('../js/freefall/3d/body.js') : {};
const { FreefallView, SCENE, COMPASS } = await import('../js/freefall/view.js');
const sim = await import('../js/freefall/sim.js');
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const FRAME = 1000 / 60;
/** Waits until met() holds. A wait that never ends fails its test, instead of holding up every test after it. */
async function until(met, what, most = 10_000) {
  const end = Date.now() + most;
  while (!met()) {
    assert.ok(Date.now() < end, `still waiting after ${most} ms: ${what}`);
    await sleep(2);
  }
}
const programsAsked = () => until(() => chip.log.includes('compile'), 'the scene asks the graphics chip for its programs');

/**
 * The page's own measures, as the visitor sees them (view.js and figure.js; the owner chose them): the
 * drawing is 92 units tall and drawn 1.9 times that in the scene and 0.53 times in the compass; the 3D
 * person is 1.76 m tall; the side view looks down by 10 degrees; the compass's ring is 80 units across
 * and lies 10 units from the scene's top and right edges.
 */
const DRAWN = { tall: 92, metres: 1.76, inScene: 1.9, inCompass: 0.53, above: 10, ring: 80, margin: 10 };
/** Where a point of the world shows on the canvas in one of its pictures: the page's pixels from the canvas's top left. depth: -1 nearest, 1 farthest that is drawn. */
function shownAt(pass, point, height) {
  const p = point.clone().project(pass.camera);
  const [left, bottom, w, h] = pass.viewport;
  return { x: left + ((p.x + 1) / 2) * w, y: height - (bottom + ((p.y + 1) / 2) * h), depth: p.z };
}
/**
 * A second body of the same person, posed here by the page's position alone: what the scene's bones are
 * compared with. (It is posed by the same code as the scene's; that this code puts every limb where the
 * drawing has it is measured against the drawing itself in tests/freefall3d.test.js.)
 */
let twin = null;
function twinPosed(pose) {
  if (!twin) {
    const at = (name) => new URL(`../data/jumper/${name}`, import.meta.url);
    const jumper = buildJumper(JSON.parse(readFileSync(at('jumper.json'), 'utf8')), new Uint8Array(readFileSync(at('jumper.bin'))));
    twin = { jumper, poser: createPoser(jumper, makeAfterPose(jumper)) };
  }
  twin.poser.pose(pose);
  return twin.jumper.bones;
}
const degreesApart = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180) / Math.PI;
/**
 * What of the jumper the library would draw in one picture (the stand-in notes it as the library decides
 * it: whatever is switched off is left out with everything under it): the person's meshes, how many of
 * the rig's, and the gear worn on the head and the wrist.
 */
function jumperDrawn(pass) {
  return {
    person: pass.drawn.filter((o) => o.isSkinnedMesh && o.parent?.name === 'jumper').map((o) => o.name).sort().join(' '),
    rig: pass.drawn.filter((o) => o.parent?.name === 'rig').length,
    worn: [...new Set(pass.drawn.map((o) => o.userData.part).filter(Boolean))].sort().join(' '),
  };
}

/**
 * What the canvas shows, measured: the jumper where the drawing has it, as large, turned the same way and
 * in the page's position; seen from the side over the whole scene, and from above inside the compass.
 */
function assertPicture(world, what, { compass = true } = {}) {
  const { content, size: [W, H] } = world.renderer;
  // The frame the page is at now. The scene draws again only when the picture changes enough to see, so
  // the canvas may be behind the page by a hair (`hair` scene units, or degrees), never by more.
  const { pose, view } = world.view.frame3d;
  const hair = 0.02;
  const px = W / SCENE.width;
  const near = (a, b, text, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${what}: ${text}: ${a}, not ${b}`);
  const metre = (pass) => new THREE.Vector3(1, 0, 0).applyMatrix4(pass.root.matrix).distanceTo(new THREE.Vector3().applyMatrix4(pass.root.matrix));
  const { side, disc, top } = content;

  // From the side: over the whole canvas, which was wiped empty first, with nothing cut away.
  assert.equal(content.onto, 'an empty canvas', `${what}: the frame before is wiped away first`);
  assert.deepEqual(side.viewport, [0, 0, W, H], `${what}: the side view covers the whole scene`);
  assert.equal(side.clip, null, `${what}: and nothing of it is cut away`);
  assert.equal(side.depthFresh, true, what);
  assert.deepEqual(content.holes, [], `${what}: nothing of the picture is wiped away again after it was drawn`);
  // The camera sees the scene's own units, the whole scene, from the angle the owner chose.
  near(side.camera.right - side.camera.left, SCENE.width, 'the side view\'s width');
  near(side.camera.top - side.camera.bottom, SCENE.height, 'the side view\'s height');
  const looks = side.camera.getWorldDirection(new THREE.Vector3());
  near((Math.asin(-looks.y) * 180) / Math.PI, DRAWN.above, 'degrees the side view looks down by');
  near(looks.x, 0, 'the side view looks straight across');
  assert.ok(looks.z < 0, what);
  // The middle of the body shows where the drawing has it: (x, y) from the scene's middle, y downward.
  const middle = shownAt(side, side.root.position, H);
  near(middle.x, (view.x + SCENE.width / 2) * px, 'the jumper\'s place across the canvas', hair * px);
  near(middle.y, (view.y + SCENE.height / 2) * px, 'the jumper\'s place down the canvas', hair * px);
  // As large as the drawing, and turned as the drawing is.
  near(metre(side) * DRAWN.metres, DRAWN.inScene * DRAWN.tall, 'the jumper\'s height in the scene\'s units');
  assert.ok(degreesApart(side.root.quaternion, turnOf(view)) < hair, `${what}: the jumper is turned as the drawing is`);

  // In the page's position, in each of the two pictures as it was drawn: every bone as a body posed
  // here, by that position alone, has it.
  const posed = twinPosed(pose);
  const rigMeshes = side.scene.children.find((child) => child.name === 'jumper').children.find((child) => child.name === 'rig').children.length;
  assert.ok(rigMeshes >= 5, what);
  for (const [which, pass] of [['side view', side], ['compass', top]]) {
    if (!pass) continue;
    // All of the jumper is drawn in it: the person, every mesh of the rig, and the gear on the head and the wrist.
    assert.deepEqual(jumperDrawn(pass), { person: 'brows eyes shoes skin suit', rig: rigMeshes, worn: 'altimeter goggles helmet radio' }, `${what}: in the ${which}, the whole jumper is drawn`);
    assert.ok(pass.bones.size > 50 && Object.keys(posed).every((name) => pass.bones.has(name)), what);
    for (const [name, bone] of Object.entries(posed)) {
      const apart = degreesApart(pass.bones.get(name).quaternion, bone.quaternion);
      assert.ok(apart < 0.2, `${what}: in the ${which}, the bone ${name} is ${apart.toFixed(2)} degrees from the page's position`);
    }
    near(pass.bones.get('pelvis').position.distanceTo(posed.pelvis.position), 0, `the hips' place in the body (${which})`, 1e-3);
  }
  // All of the body lies inside what the camera draws, front to back: no hand or foot is cut off.
  const jumper = side.scene.children.find((child) => child.name === 'jumper');
  const bones = Object.fromEntries(jumper.children.find((child) => child.isSkinnedMesh).skeleton.bones.map((bone) => [bone.name, bone]));
  jumper.updateMatrixWorld(true);
  const toBody = jumper.matrixWorld.clone().invert();
  const ends = ['head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'pelvis'].map((name) => bones[name].getWorldPosition(new THREE.Vector3()).applyMatrix4(toBody));
  for (const pass of [side, top].filter(Boolean)) {
    for (const end of ends) assert.ok(Math.abs(shownAt(pass, end.clone().applyMatrix4(pass.root.matrix), H).depth) < 0.9, `${what}: every end of the body is within the camera's depth`);
  }

  // The compass: its square on the canvas, wiped clear (the jumper passes behind the compass as the
  // drawing does), and the jumper from above put into it.
  const ring = [W - (DRAWN.margin + DRAWN.ring) * px, H - (DRAWN.margin + DRAWN.ring) * px, DRAWN.ring * px, DRAWN.ring * px];
  assert.ok(disc, `${what}: the compass's place is wiped clear`);
  for (const pass of [disc, top].filter(Boolean)) {
    pass.viewport.forEach((n, i) => near(n, ring[i], `the compass's square on the canvas (${['left', 'bottom', 'width', 'height'][i]})`));
    assert.deepEqual(pass.clip, pass.viewport, `${what}: nothing is drawn outside the compass's square`);
    near(pass.camera.right - pass.camera.left, DRAWN.ring, 'the compass\'s width in its own units');
    near(pass.camera.top - pass.camera.bottom, DRAWN.ring, 'the compass\'s height in its own units');
    const down = pass.camera.getWorldDirection(new THREE.Vector3());
    near(down.y, -1, 'the compass is seen from straight above');
    const [right, viewer] = [new THREE.Vector3(1, 0, 0).project(pass.camera), new THREE.Vector3(0, 0, 1).project(pass.camera)];
    assert.ok(right.x > 0 && Math.abs(right.y) < 1e-9 && viewer.y < 0 && Math.abs(viewer.x) < 1e-9, `${what}: in the compass, the viewer's side is at the bottom`);
  }
  const wipe = disc.scene.children[0];
  assert.ok(wipe.material.blending === THREE.NoBlending && wipe.material.opacity === 0 && wipe.material.depthTest === false && wipe.material.depthWrite === false, `${what}: the disc wipes to see-through, whatever is there`);
  assert.equal(wipe.material.color.getHex(), 0x000000, `${what}: see-through is no colour at all (any colour would be added to the page behind)`);
  assert.equal(wipe.material.side, THREE.DoubleSide, `${what}: the disc is drawn whichever way it faces`);
  wipe.geometry.computeBoundingSphere();
  near(wipe.geometry.boundingSphere.radius, COMPASS.radius, 'the wiped disc\'s radius', 1e-3);
  // All of the disc: its triangles together cover the circle (a 64-sided one, a hair smaller).
  const [corner, list] = [wipe.geometry.getAttribute('position'), wipe.geometry.index];
  let area = 0;
  for (let i = 0; i < list.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(corner, list.getX(i + k)));
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  near(area / (Math.PI * COMPASS.radius ** 2), 1, 'the share of the compass\'s circle that is wiped', 0.01);
  assert.equal(Boolean(top), compass, `${what}: the jumper from above is ${compass ? '' : 'not '}drawn`);
  if (top) {
    assert.equal(top.depthFresh, true, `${what}: the side view's jumper cannot hide the compass's`);
    const at = shownAt(top, top.root.position, H);
    near(at.x, W - (DRAWN.margin + DRAWN.ring / 2) * px, 'the compass jumper\'s place across the canvas');
    near(at.y, (DRAWN.margin + DRAWN.ring / 2) * px, 'the compass jumper\'s place down the canvas');
    near(metre(top) * DRAWN.metres, DRAWN.inCompass * DRAWN.tall, 'the jumper\'s height in the compass');
    assert.ok(degreesApart(top.root.quaternion, turnOf(view)) < hair, `${what}: in the compass the jumper is turned as the drawing is`);
  }
}

/**
 * A new page with the simulator's view on it and nothing of the 3D jumper loaded: the drawing shows.
 * @param {object} [faults] What is wrong with the page or the graphics chip (see tests/support/).
 */
function newWorld(faults = {}) {
  newChip(faults);
  page = installPage(faults);
  const here = page;
  const view = Object.assign(Object.create(FreefallView.prototype), {
    scene: here.host,
    over: here.over,
    figure: { update() {}, capsules: () => [] },
    topFigure: { update() {} },
    dots: [],
    dotNodes: [],
    bounds: { left: -200, top: -130, width: 400, height: 260 },
    three: null,
    frame3d: null,
  });
  const world = {
    page: here,
    view,
    /** Every level the page was told to remember, in order. */
    levels: [],
    /** What the page was told about the device drawing well: true (it did), false (it then stayed busy to the end). */
    wells: [],
    pose: { ...sim.NEUTRAL },
    now: { shown: { ...sim.NEUTRAL, look: 0 }, state: sim.createState() },
    clock: 1000,
    /** What the page's clock says when it is read: the latest frame's time, unless a test sets it apart. */
    clockNow: null,
    last: null,
    /** What the 3D scene was given at each of the page's frames. */
    frames: new Map(),
    get renderer() { return chip.renderers.at(-1); },
    /** One frame of the page, as main.js draws it. gap: ms since the frame before. moving false: paused. */
    frame(gap = FRAME, { moving = true } = {}) {
      world.clock += gap;
      const dt = sim.frameSeconds(world.last, world.clock, !moving);
      world.last = moving ? world.clock : null;
      world.now = sim.advance(world.now, world.pose, dt, moving);
      chip.frame += 1;
      view.draw({ pose: world.now.shown, state: world.now.state, dt: moving ? dt : 0, now: world.clock });
      world.frames.set(chip.frame, view.frame3d);
    },
    frames_(count, gap = FRAME) { for (let i = 0; i < count; i += 1) world.frame(gap); },
    /** A button of the page. */
    press(id) { world.pose = sim.toggle(world.pose, id); },
    /** The page asks for the 3D jumper, as main.js does. */
    load(options = {}) {
      return view.load3d({ onLevel: (level) => world.levels.push(level), onWell: (well) => world.wells.push(well), from: async () => ({ createScene3d }), ...options });
    },
    observer(kind) { return here.observers.filter((o) => o.kind === kind).at(-1); },
    resize(width, height) {
      Object.assign(here.host, { clientWidth: width, clientHeight: height });
      world.observer('ResizeObserver').fire([{}]);
    },
    /** The scene's box comes into sight, or goes out of it. */
    sight(visible) { world.observer('IntersectionObserver').fire([{ isIntersecting: visible }]); },
    /** The graphics context is lost; told: whether the browser also says so (it does, a little later). */
    loseContext({ told = true } = {}) {
      world.renderer.context.lost = true;
      if (told) world.renderer.canvas.dispatch('webglcontextlost');
    },
    order() { return here.host.children.map((child) => child.name).join(' '); },
    classes() { return [...here.host.classes].sort().join(' '); },
  };
  pageClock.now = () => (world.clockNow ? world.clockNow() : world.clock);
  return world;
}

/** A page where the 3D jumper shows. */
async function shownWorld(faults = {}, options = {}) {
  const world = newWorld(faults);
  world.frame(0, { moving: false }); // main.js draws the page's first frame before anything else
  await world.load(options);
  return world;
}

/** The rule: while the drawing is hidden, the canvas in its place shows the frame the page is at. */
function assertShown(world, what, { compass = true, size = null } = {}) {
  assert.equal(world.classes(), compass ? 'is-3d is-3d-compass' : 'is-3d', `${what}: the drawing steps aside${compass ? '' : ', but not the compass\'s'}`);
  assert.equal(world.order(), 'drawing canvas over', `${what}: one canvas, between the drawing and the layer with the compass's label`);
  assert.ok(world.view.three, what);
  const { content, disposed } = world.renderer;
  assert.equal(disposed, false, what);
  assert.ok(content, `${what}: the canvas is not empty`);
  assert.equal(content.compass, compass ? '3d' : 'cleared', `${what}: the compass on the canvas`);
  if (size) assert.equal(content.size, size, what);
  assertPicture(world, what, { compass });
}

/** The drawing shows, and nothing of the 3D scene is left. */
function assertGone(world, what, { disposed = true } = {}) {
  assert.equal(world.classes(), '', `${what}: the drawing shows`);
  assert.equal(world.view.three, null, what);
  assert.equal(world.order(), 'drawing over', `${what}: the canvas is out of the page`);
  const renderer = world.renderer;
  if (renderer) {
    assert.equal(renderer.context.lost, true, `${what}: the graphics memory is given back`);
    if (disposed) {
      assert.equal(renderer.disposed, true, what);
      assert.equal(renderer.canvas.count(), 0, `${what}: nothing listens on the canvas`);
    }
  }
  const { window, document, queries, observers } = world.page;
  assert.equal(window.count(), 0, `${what}: nothing listens on the window`);
  assert.equal(document.count(), 0, `${what}: nothing listens on the document`);
  assert.equal(queries.reduce((sum, query) => sum + query.count(), 0), 0, `${what}: nothing listens for the screen's pixels`);
  assert.equal(observers.filter((o) => o.connected).length, 0, `${what}: no observer is left`);
}

/** Runs fn with the console's errors and notes kept out of the test's output; answers how many errors there were. */
async function quietly(fn) {
  const [error, info] = [console.error, console.info];
  let errors = 0;
  console.error = () => { errors += 1; };
  console.info = () => {};
  try {
    await fn();
  } finally {
    Object.assign(console, { error, info });
  }
  return errors;
}

/** The page goes on drawing its frames, and nothing is thrown at it. */
function assertGoesOn(world) {
  world.press('legsTuck');
  world.frames_(5);
  assert.equal(world.renderer?.counts.afterDispose ?? 0, 0, 'nothing is drawn on a scene that has ended');
}

test('3D scene: the drawing shows until the 3D jumper is ready, then the canvas shows the same frame in its place', { skip }, async () => {
  const world = newWorld({ compileMs: 20 });
  world.press('legsStretch');
  world.frame(0, { moving: false });
  assert.equal(world.classes(), '');
  const loading = world.load();
  await programsAsked();
  // The jumper is being made: its canvas is in the page already (hidden by freefall.css until the class
  // is set), and the drawing still shows.
  assert.equal(world.classes(), '', 'while the jumper is being made, the drawing shows');
  assert.equal(world.order(), 'drawing canvas over');
  const three = await loading;
  assert.equal(world.view.three, three);
  assertShown(world, 'ready', { size: '400x260x2' });
  assert.equal(world.renderer.canvas.className, 'ff-3d');
  assert.equal(world.renderer.canvas.attributes['aria-hidden'], 'true');
  assert.equal(three.above, 10, 'the side view looks down by the ten degrees the owner chose');
  assert.ok(three.stats.triangles > 150_000 && three.stats.rig.triangles > 100_000, 'the person and the gear page\'s whole rig are in the picture');
  // Every file of the jumper is asked for with this release's "?v=": a new release is not answered from an old copy.
  const asked = [...world.page.fetched, ...world.page.pictures].map((address) => address.split('/').pop()).sort();
  assert.deepEqual(asked, ['brow.png', 'eye.jpg', 'jumper.bin.gz', 'jumper.json', 'skin.jpg'].map((file) => file + RELEASE));
  assert.equal(world.levels.length, 0);
  assert.equal(chip.renderers.length, 1);
});

test('3D scene: a moving jumper is drawn once a frame; one that holds still, or is out of sight, is not drawn', { skip }, async () => {
  const world = await shownWorld();
  const { counts } = world.renderer;
  const drawn = () => [counts.side, counts.compass];
  const first = drawn();
  assert.deepEqual(first, [2, 2], 'so far: the frame drawn unseen as a proof, and the first one shown; each from the side, and from above in the compass');
  world.frames_(30);
  assert.deepEqual(drawn(), first, 'at rest nothing is drawn again');
  world.press('legsStretch');
  world.frames_(30);
  assert.deepEqual(drawn(), [first[0] + 30, first[1] + 30], 'moving: one picture a frame');
  assertShown(world, 'moving');
  const moved = world.renderer.content.placed;
  world.frames_(30);
  assert.notEqual(world.renderer.content.placed, moved, 'the jumper is placed where the page says, frame by frame');

  // Out of sight (scrolled away): nothing is drawn, whatever the jumper does.
  world.sight(false);
  const before = drawn();
  world.frames_(30);
  assert.deepEqual(drawn(), before, 'out of sight nothing is drawn');
  world.sight(true);
  assert.deepEqual(drawn(), [before[0] + 1, before[1] + 1], 'back in sight: drawn at once');
  assertShown(world, 'back in sight');

  // The browser may hand over several notes at once: the last one says how things are now.
  world.observer('IntersectionObserver').fire([{ isIntersecting: true }, { isIntersecting: false }]);
  const hidden = drawn();
  world.frames_(5);
  assert.deepEqual(drawn(), hidden, 'two notes at once, the last one "out of sight": nothing is drawn');
  world.observer('IntersectionObserver').fire([{ isIntersecting: false }, { isIntersecting: true }]);
  assert.deepEqual(drawn(), [hidden[0] + 1, hidden[1] + 1], 'two notes at once, the last one "in sight": drawn at once');
  assertShown(world, 'in sight by the last of two notes');

  // Paused and out of sight, a button is pressed: no frame follows the return, so the return itself draws.
  world.sight(false);
  world.press('armsBack');
  world.frame(700, { moving: false });
  world.sight(true);
  assertShown(world, 'back in sight while paused');

  // Back from another tab, and from the browser's page cache: drawn again, once each.
  const away = drawn();
  world.page.document.hidden = true;
  world.page.document.dispatch('visibilitychange');
  assert.deepEqual(drawn(), away, 'nothing is drawn for a hidden tab');
  world.page.document.hidden = false;
  world.page.document.dispatch('visibilitychange');
  assert.deepEqual(drawn(), [away[0] + 1, away[1] + 1], 'back from another tab');
  world.page.window.dispatch('pageshow');
  assert.deepEqual(drawn(), [away[0] + 2, away[1] + 2], 'back from the page cache');
  assertShown(world, 'back in the tab');
  assert.equal(world.levels.length, 0, 'none of this says anything about the device\'s speed');
});

test('3D scene: the canvas follows its box and the screen\'s pixels', { skip }, async () => {
  const world = await shownWorld();
  const { window } = world.page;
  assertShown(world, 'at first', { size: '400x260x2' });
  // At rest no frame follows a change that would draw the new canvas: the change itself does.
  world.resize(320, 208);
  assertShown(world, 'a smaller box', { size: '320x208x2' });
  window.devicePixelRatio = 1;
  window.dispatch('resize'); // zooming the page: the box may stay, the pixels change
  assertShown(world, 'the page zoomed out', { size: '320x208x1' });
  window.devicePixelRatio = 3;
  world.page.queries.at(-1).dispatch('change'); // the window moved to a sharper screen
  assertShown(world, 'a sharper screen: two pixels for each of the page\'s at most', { size: '320x208x2' });
  assert.equal(world.page.queries.reduce((sum, query) => sum + query.count(), 0), 1, 'and the next change of pixels is listened for');
  // The pixels can change without a word from the browser: each frame looks.
  world.press('legsStretch');
  world.frame();
  window.devicePixelRatio = 1;
  world.frame();
  assertShown(world, 'pixels changed without an event', { size: '320x208x1' });
  // Out of sight too: a canvas of a new size starts empty, and must not come back into sight empty.
  world.sight(false);
  world.resize(400, 260);
  assert.equal(world.renderer.content?.size, '400x260x1', 'a box that changes out of sight is drawn at once');
  world.sight(true);
  assertShown(world, 'back in sight after a resize', { size: '400x260x1' });
  assert.equal(world.renderer.counts.canvases, 6, 'one new canvas for the start and for each of the five changes, no more');
  world.resize(400, 260);
  assert.equal(world.renderer.counts.canvases, 6, 'and none when nothing changed');
  assert.equal(world.levels.length, 0, 'none of this says anything about the device\'s speed');
});

test('3D scene: a lost graphics context gives the drawing back, and nothing is left behind', { skip }, async () => {
  const world = await shownWorld();
  world.press('legsStretch');
  world.frames_(10);
  const errors = await quietly(() => world.loseContext());
  assertGone(world, 'a lost context');
  assert.equal(errors, 0);
  assert.deepEqual(world.levels, [], 'a lost context is not a slow device: nothing is remembered');
  assertGoesOn(world);
  await sleep(5); // (the context given back on purpose tells its listeners later: there are none)

  // The browser says nothing, but the picture can no longer be drawn: found at the next frame.
  const silent = await shownWorld();
  silent.press('legsStretch');
  silent.frames_(3);
  silent.loseContext({ told: false });
  await quietly(() => silent.frame());
  assertGone(silent, 'a context lost without a word');
  assertGoesOn(silent);
});

test('3D scene: what the browser tells a scene that has ended is ignored', { skip }, async () => {
  // Out of sight with a picture that changed, then the context is lost: the browser may still deliver
  // "back in sight", a resize, or a return to the tab that it had noted before.
  const world = await shownWorld();
  world.sight(false);
  world.press('legsStretch');
  world.frames_(5);
  const sights = world.observer('IntersectionObserver');
  const resizes = world.observer('ResizeObserver');
  const errors = await quietly(() => {
    world.loseContext();
    sights.fire([{ isIntersecting: true }]);
    Object.assign(world.page.host, { clientWidth: 300, clientHeight: 195 });
    resizes.fire([{}]);
    world.frames_(3);
  });
  assert.equal(errors, 0, 'nothing is reported');
  assert.equal(world.renderer.counts.afterDispose, 0, 'and nothing is drawn');
  assertGone(world, 'ended');
});

test('3D scene: a context lost while the jumper is being made: the drawing never steps aside', { skip }, async () => {
  const cases = [
    ['as soon as the making starts', {}, async () => { await sleep(0); }, { told: true }],
    ['as soon as the making starts, not yet told', {}, async () => { await sleep(0); }, { told: false }],
    ['while the programs are made, told by the browser', { compileNeverEnds: true }, programsAsked, { told: true }],
    ['while the programs are made, not yet told', { compileMs: 40 }, programsAsked, { told: false }],
  ];
  for (const [what, faults, until, how] of cases) {
    const world = newWorld(faults);
    world.frame(0, { moving: false });
    const loading = world.load();
    await until();
    assert.ok(world.renderer, what);
    const early = !chip.log.includes('compile');
    world.loseContext(how);
    await quietly(() => assert.rejects(loading, /graphics context was lost/, what));
    // The making stops at its next wait, told or not: a phone that took the graphics chip away is not
    // kept busy with the rest of it (the rig alone is 126 thousand points to fasten).
    if (early) assert.ok(!chip.log.includes('compile'), `${what}: the making did not go on to the programs`);
    assertGone(world, what);
    assert.deepEqual(world.levels, [], what);
    assertGoesOn(world);
  }
});

test('3D scene: made while its place is out of sight, the canvas still starts with the page\'s frame', { skip }, async () => {
  // The browser may say "out of sight" before the page gives the scene its first frame. That frame is
  // drawn all the same: the drawing has stepped aside, and the canvas in its place is never an empty one.
  const world = newWorld();
  world.press('legsTuck');
  world.frame(0, { moving: false });
  await world.load({
    from: async () => ({
      createScene3d: async (options) => {
        const three = await createScene3d(options);
        world.sight(false);
        return three;
      },
    }),
  });
  assertShown(world, 'made out of sight');
  const { counts } = world.renderer;
  const first = [counts.side, counts.compass];
  world.press('legsStretch');
  world.frames_(10);
  assert.deepEqual([counts.side, counts.compass], first, 'after that first frame, nothing is drawn while it is out of sight');
  world.sight(true);
  assertShown(world, 'in sight');
});

test('3D scene: a part of the picture that the graphics chip cannot make: never shown, or the drawing comes back', { skip }, async () => {
  // The 3D library only reports such a program and leaves those shapes out: the body would be missing.
  const never = newWorld({ shaderFails: true });
  never.frame(0, { moving: false });
  const said = await quietly(() => assert.rejects(never.load(), /could not be made on this device/));
  assert.equal(said, 1, 'said once, not for every surface');
  assertGone(never, 'found in the frame drawn before the jumper is shown');

  const later = await shownWorld();
  later.press('legsStretch');
  later.frames_(3);
  chip.shaderFails = true;
  await quietly(() => later.frame());
  assertGone(later, 'found in a later frame');
  assert.deepEqual(later.levels, []);
  assertGoesOn(later);
});

test('3D scene: a frame that fails gives the drawing back, wherever it was drawn from', { skip }, async () => {
  const cases = [
    ['in a frame of the page', (world) => world.frame()],
    ['when the box changes', (world) => world.resize(300, 195)],
    ['on the way back into sight', (world) => { world.sight(false); world.frames_(2); world.sight(true); }],
    ['on the way back from another tab', (world) => world.page.document.dispatch('visibilitychange')],
  ];
  for (const [what, act] of cases) {
    const world = await shownWorld();
    world.press('legsStretch');
    world.frames_(3);
    chip.renderThrows = true;
    const errors = await quietly(() => act(world));
    assert.ok(errors >= 1, `${what}: the failure is reported`);
    assertGone(world, what);
    chip.renderThrows = false;
    assertGoesOn(world);
  }
});

test('3D scene: where 3D cannot run, or a file does not arrive, the drawing stays', { skip }, async () => {
  const cases = [
    ['a browser without 3D', { noWebGL: true }, /WebGL/],
    ['the jumper\'s numbers do not arrive', { missing: (address) => address.includes('jumper.bin') }, /jumper\.bin/],
    ['the jumper\'s list does not arrive', { missing: (address) => address.includes('jumper.json') }, /jumper\.json/],
    ['a picture does not arrive', { noPictures: true }, /./],
    ['the graphics chip has no room', { outOfMemory: true }, /no room/],
    ['the graphics chip has no room, and says so after other errors', { outOfMemory: true, otherErrors: 5 }, /no room/],
  ];
  for (const [what, faults, why] of cases) {
    const world = newWorld(faults);
    world.frame(0, { moving: false });
    await quietly(() => assert.rejects(world.load(), why, what));
    assertGone(world, what);
    assert.deepEqual(world.levels, [], what);
    assertGoesOn(world);
  }
  // An error of another kind is not a reason to keep the 3D jumper from a device.
  const other = newWorld({ otherErrors: 3 });
  other.frame(0, { moving: false });
  await other.load();
  assertShown(other, 'errors of another kind');
});

/**
 * Plays a device whose frame takes costOf(compass in 3D?, pixels, frame number) ms, with the jumper moving.
 * @returns {{frame: number, picture: string}[]} Each change of the picture: the frame it came at, and the
 *   picture from then on ('compass x2': the whole one; 'x2': the compass's drawing is back; 'x1': fewer
 *   pixels too; 'off': the whole drawing is back).
 */
function playDevice(world, costOf, most = 400) {
  const steps = [];
  const compassIn3d = () => world.page.host.classes.has('is-3d-compass');
  const picture = () => (world.classes() ? `${compassIn3d() ? 'compass ' : ''}x${world.renderer.size[2]}` : 'off');
  world.press('legsStretch');
  for (let i = 1; i <= most && world.classes(); i += 1) {
    const before = picture();
    world.frame(costOf(compassIn3d(), world.renderer.size[2], i));
    if (picture() !== before) steps.push({ frame: i, picture: picture() });
    if (world.classes()) assertShown(world, `frame ${i}`, { compass: compassIn3d(), size: `400x260x${world.renderer.size[2]}` });
  }
  return steps;
}

test('3D scene: a slow device loses the compass first, then pixels, then gets the drawing back, and the page is told each time', { skip }, async () => {
  /** As playDevice; answers the frame number of each step the page was told to remember, and checks the canvas against what it was told. */
  const play = (world, costOf, most = 400) => {
    const steps = [];
    world.press('legsStretch');
    for (let i = 1; i <= most && world.classes(); i += 1) {
      const [compass, ratio, told] = [world.page.host.classes.has('is-3d-compass'), world.renderer.size[2], world.levels.length];
      world.frame(costOf(compass, ratio));
      if (world.levels.length > told) steps.push(i);
      if (world.classes()) assertShown(world, `frame ${i}`, { compass: world.page.host.classes.has('is-3d-compass'), size: `400x260x${world.levels.at(-1)?.ratio ?? 2}` });
    }
    return steps;
  };
  const slow = await shownWorld();
  const steps = play(slow, (compass, ratio) => (compass ? 110 : ratio > 1 ? 90 : 75));
  assert.deepEqual(slow.levels, [{ ratio: 2, compass: false }, { ratio: 1, compass: false }, 'off'], 'each step is told, so the page can remember it');
  assert.ok(steps[2] * 90 < 8000, `the drawing is back within seconds (frames ${steps})`);
  assertGone(slow, 'too slow even for the lightest picture');
  assertGoesOn(slow);

  // A device that only the compass is too much for keeps the rest: the compass's drawing shows again.
  const nearly = await shownWorld();
  play(nearly, (compass) => (compass ? 50 : 20), 300);
  assert.deepEqual(nearly.levels, [{ ratio: 2, compass: false }]);
  assertShown(nearly, 'without the compass', { compass: false, size: '400x260x2' });
  assert.equal(nearly.view.three.compass, false);
  assert.equal(nearly.renderer.counts.canvases, 1, 'giving up the compass needs no new canvas');

  // A hopeless one goes all the way at once, then off.
  const hopeless = await shownWorld();
  play(hopeless, () => 300, 60);
  assert.deepEqual(hopeless.levels, [{ ratio: 1, compass: false }, 'off']);
  assertGone(hopeless, 'hopeless');

  // On a screen with one pixel for each of the page's there are no pixels to give up.
  const plain = newWorld();
  plain.page.window.devicePixelRatio = 1;
  plain.frame(0, { moving: false });
  await plain.load();
  assertShown(plain, 'a plain screen', { size: '400x260x1' });
  plain.press('legsStretch');
  for (let i = 0; i < 300 && plain.classes(); i += 1) plain.frame(plain.page.host.classes.has('is-3d-compass') ? 110 : 75);
  assert.deepEqual(plain.levels, [{ ratio: 2, compass: false }, 'off'], 'told as "at most 2", which is what it was');
});

test('3D scene: the device\'s speed is judged by the times the browser gave its frames, not by the clock while they are drawn', { skip }, async () => {
  // The browser hands each frame its time. The clock, read while a frame is drawn, is later by whatever the
  // page did since, a different amount each time. In these tests the two are otherwise the same; here they
  // are far apart, so that it shows which of them the scene gives to its speed watch.
  // Frames a sixtieth of a second apart, on a clock that runs away (0.1 s more each frame): a fast device.
  const fast = await shownWorld();
  fast.press('legsStretch');
  fast.clockNow = () => fast.clock + chip.frame * 100;
  fast.frames_(300);
  assert.deepEqual(fast.levels, [], 'five seconds of quick frames: the whole picture stays');
  assert.deepEqual(fast.wells, [true], 'and the device is seen to draw it well');
  assertShown(fast, 'quick frames on a clock that runs away', { size: '400x260x2' });
  // Frames 110 ms apart, on a clock that stands still: a slow device, which gets its lighter picture.
  const slow = await shownWorld();
  slow.press('legsStretch');
  const stopped = slow.clock;
  slow.clockNow = () => stopped;
  for (let i = 0; i < 200 && slow.levels.length < 1; i += 1) slow.frame(110);
  assert.deepEqual(slow.levels, [{ ratio: 2, compass: false }], 'slow frames are slow, whatever the clock says');
  assert.deepEqual(slow.wells, []);
});

test('3D scene: a device that drew the picture well and then gets slow is only busy: it steps down late, and the page is told nothing to remember', { skip }, async () => {
  // Smooth for 150 frames (two and a half seconds: the watch has seen it draw well), then 150 ms a frame.
  const smooth = 150;
  const busy = await shownWorld();
  const steps = playDevice(busy, (compass, ratio, i) => (i <= smooth ? FRAME : 150), 600);
  assert.deepEqual(steps.map((s) => s.picture), ['x2', 'x1', 'off'], 'one step at a time: the compass, then the pixels, then the drawing');
  const after = steps.map((s) => (s.frame - smooth) * 150);
  assert.ok(after[0] >= 3400 && after[1] - after[0] >= 3400 && after[2] - after[1] >= 3400, `each step takes two slow measures (after ${after} ms)`);
  assert.ok(after[2] < 15_000, 'and a device that stays slow has its drawing back within seconds');
  assert.deepEqual(busy.levels, [], 'nothing is remembered: its next visit starts with the whole picture');
  assertGone(busy, 'busy for too long');
  assertGoesOn(busy);

  // A short busy spell (2.4 seconds of 150 ms frames) changes nothing at all.
  const spell = await shownWorld();
  assert.deepEqual(playDevice(spell, (compass, ratio, i) => (i > smooth && i <= smooth + 16 ? 150 : FRAME), 500), []);
  assertShown(spell, 'after a short busy spell', { size: '400x260x2' });
  assert.deepEqual(spell.levels, []);

  // A device that needed a lighter picture at first (remembered) and drew that one well is busy too when it gets slow later.
  const weak = await shownWorld();
  const later = playDevice(weak, (compass, ratio, i) => (compass ? 50 : i <= 250 ? 20 : 150), 600);
  assert.deepEqual(later.map((s) => s.picture), ['x2', 'x1', 'off']);
  assert.deepEqual(weak.levels, [{ ratio: 2, compass: false }], 'only the first step, which it needed from the start, is remembered');
});

test('3D scene: ended from outside, or by a fault it does not catch itself, the drawing is back and 3D may be asked for again', { skip }, async () => {
  const world = await shownWorld();
  world.press('legsStretch');
  world.frames_(5);
  const first = world.view.three;
  first.dispose();
  assertGone(world, 'ended from outside');
  assert.deepEqual(world.levels, [], 'nothing is remembered');
  assertGoesOn(world);
  first.dispose(); // (ending it twice does nothing more)
  assert.notEqual(await world.load(), first);
  assertShown(world, 'asked again after it was ended');

  // A page that ends the scene again while it is being told of the ending: told once, and no more.
  const again = newWorld();
  again.frame(0, { moving: false });
  const told = [];
  await again.load({
    from: async () => ({
      createScene3d: async (options) => {
        const three = await createScene3d({ ...options, onLost: (why) => { told.push(why); three.dispose(); options.onLost(why); three.dispose(); } });
        return three;
      },
    }),
  });
  again.press('legsStretch');
  again.frames_(3);
  const failures = await quietly(() => again.loseContext());
  assert.deepEqual([told, failures], [['lost'], 0], 'told once, and nothing fails');
  assertGone(again, 'ended from inside its own ending');

  // The canvas cannot be given its new size. Found by a frame of the page: the scene does not catch
  // that, the view does.
  const faulty = await shownWorld();
  const broken = faulty.view.three;
  faulty.press('legsStretch');
  faulty.frames_(3);
  chip.sizeThrows = true;
  faulty.page.window.devicePixelRatio = 1; // the next frame finds other pixels, and asks for a new canvas
  const errors = await quietly(() => faulty.frame());
  assert.equal(errors, 1, 'the fault is reported');
  assertGone(faulty, 'a fault in a frame');
  chip.sizeThrows = false;
  assertGoesOn(faulty);
  assert.notEqual(await faulty.load(), broken, 'asked again, the page gets a new scene, never the broken one');
  assertShown(faulty, 'asked again after a fault', { size: '400x260x1' });

  // Found by one of the browser's own events, with no frame of the page there to catch it (the box
  // changed, the page was zoomed, the window moved to another screen): the scene ends itself.
  for (const [how, change, size] of [
    ['the box changed', (w) => w.resize(320, 208), '320x208x2'],
    ['the page was zoomed', (w) => { w.page.window.devicePixelRatio = 1; w.page.window.dispatch('resize'); }, '400x260x1'],
    ['the window moved to another screen', (w) => { w.page.window.devicePixelRatio = 1; w.page.queries.at(-1).dispatch('change'); }, '400x260x1'],
  ]) {
    const event = await shownWorld();
    const old = event.view.three;
    event.press('legsStretch');
    event.frames_(3);
    chip.sizeThrows = true;
    const reported = await quietly(() => change(event));
    chip.sizeThrows = false;
    assert.equal(reported, 1, `${how}: the fault is reported`);
    assertGone(event, `a canvas that cannot be sized, ${how}`);
    assert.deepEqual([event.levels, event.wells], [[], []], `${how}: that says nothing about the device`);
    assertGoesOn(event);
    assert.notEqual(await event.load(), old);
    assertShown(event, `asked again after ${how}`, { size });
  }

  // The same fault at the very end of the making (the screen's pixels changed while the programs were
  // made, and the canvas cannot be sized anew): the making fails, and nothing of it is left behind.
  const late = newWorld({ compileMs: 20 });
  late.frame(0, { moving: false });
  const loading = late.load();
  await programsAsked();
  late.page.window.devicePixelRatio = 1;
  chip.sizeThrows = true;
  await quietly(() => assert.rejects(loading, /could not be sized/));
  chip.sizeThrows = false;
  assertGone(late, 'a fault as the making ends');
  assertGoesOn(late);
});

test('3D scene: frame by frame, the jumper on the canvas is where the drawing is, as large, turned the same way, in the same position', { skip }, async () => {
  const world = await shownWorld();
  assertShown(world, 'at rest');
  // Every kind of move: forward and back, a faster and a slower fall, and both turns (the head looks first).
  for (const id of ['legsStretch', 'dipRight', 'archMore', 'legsTuck', 'armsBack', 'dipLeft', 'archFlat', 'armsForward']) {
    world.press(id);
    for (let i = 1; i <= 45; i += 1) {
      world.frame();
      assertShown(world, `${id}, frame ${i}`);
    }
  }
  const { view } = world.view.frame3d;
  assert.ok(Math.abs(view.heading) > 5 && Math.abs(view.x) + Math.abs(view.y) > 20, 'by now the jumper has turned and moved away from the middle');
  // A smaller box (a phone held upright): the same picture, smaller.
  world.resize(320, 208);
  assertShown(world, 'in a smaller box', { size: '320x208x2' });
  world.frames_(10);
  assertShown(world, 'moving in a smaller box', { size: '320x208x2' });
});

test('3D scene: the picture is the baked person wearing the gear page\'s gear, lit from above, on a see-through canvas', { skip }, async () => {
  const world = await shownWorld();
  const { options, clearColor, autoClear, content, debug, toneMapping, toneMappingExposure } = world.renderer;
  assert.equal(options.canvas, world.renderer.canvas);
  assert.equal(options.alpha, true, 'the canvas is see-through: the page\'s sky and air show round the jumper');
  assert.equal(options.antialias, true, 'smooth edges');
  assert.deepEqual(clearColor, [0x000000, 0], 'wiped to see-through');
  assert.equal(autoClear, false, 'the scene wipes the canvas itself, once a frame');
  const scene = content.side.scene;
  assert.equal(content.top.scene, scene, 'the compass shows the same jumper');
  // Light: the sky all round, the sun from above and in front, and a weaker light from below.
  assert.ok(scene.environment?.isTexture && scene.environmentIntensity > 0.5);
  const lamps = scene.children.filter((child) => child.isDirectionalLight).sort((a, b) => b.intensity - a.intensity);
  assert.equal(lamps.length, 2);
  assert.ok(lamps[0].position.y > 0 && lamps[0].position.z > 0 && lamps[0].intensity > 1, 'the sun');
  assert.ok(lamps[1].position.y < 0 && lamps[1].intensity > 0 && lamps[1].intensity < lamps[0].intensity / 2, 'the light from below');
  // The look the owner saw and approved, in numbers (the stand-in draws no light: a change here needs an
  // eye on the real page). Daylight film response at its plain exposure; the sun, the light from below
  // and the sky at these strengths.
  assert.deepEqual([toneMapping, toneMappingExposure], [THREE.ACESFilmicToneMapping, 1], 'neither a black picture nor a burnt-out one');
  assert.deepEqual([lamps[0].intensity, lamps[1].intensity, scene.environmentIntensity], [2.6, 0.5, 0.85]);
  assert.deepEqual(lamps.map((lamp) => lamp.color.getHexString()), ['fff4e2', 'dfeaff'], 'a warm sun, a cool light from below');
  // A part of the picture that cannot be made is only found while the library looks for it.
  assert.equal(debug.checkShaderErrors, true, 'the library checks every program it makes');
  assert.equal(typeof debug.onShaderError, 'function');
  // The person: five meshes on one skeleton, the suit in the green the owner chose, the pictures in their own colours.
  const jumper = scene.children.find((child) => child.name === 'jumper');
  const body = Object.fromEntries(['skin', 'suit', 'shoes', 'eyes', 'brows'].map((name) => [name, jumper.children.find((child) => child.name === name)]));
  const { skeleton } = body.skin;
  for (const [name, mesh] of Object.entries(body)) assert.ok(mesh?.isSkinnedMesh && mesh.skeleton === skeleton && mesh.visible, name);
  assert.equal(body.suit.material.color.getHexString(), '2e7d4f');
  for (const name of ['skin', 'eyes', 'brows']) assert.equal(body[name].material.map?.colorSpace, THREE.SRGBColorSpace, `${name}: the picture's colours are read as colours`);
  // Each part wears its own picture.
  const pictureOn = (name) => body[name].material.map.image.address.split('/').pop();
  assert.deepEqual(['skin', 'eyes', 'brows'].map(pictureOn), ['skin.jpg', 'eye.jpg', 'brow.png'].map((picture) => picture + RELEASE));
  assert.ok(!body.suit.material.map && !body.shoes.material.map, 'suit and shoes are plain colours');
  // The gear page's rig, fastened to the same bones.
  const rig = jumper.children.find((child) => child.name === 'rig');
  assert.ok(rig.children.length >= 5 && rig.children.every((mesh) => mesh.isSkinnedMesh && mesh.skeleton === skeleton && mesh.visible));
  // Its helmet with the radio, and its goggles: on the head. Its altimeter: on the left forearm.
  const bones = Object.fromEntries(skeleton.bones.map((bone) => [bone.name, bone]));
  const partsOn = (bone) => { const parts = new Set(); bone.traverse((o) => { if (o.isMesh && o.visible && o.userData.part) parts.add(o.userData.part); }); return [...parts].sort(); };
  assert.deepEqual(partsOn(bones.head), ['goggles', 'helmet', 'radio']);
  assert.deepEqual(partsOn(bones.lowerarm_twist_l), ['altimeter']);
  assert.deepEqual(partsOn(bones.lowerarm_twist_r), [], 'and on no other arm');
  let visible = true;
  for (let o = bones.head.children.find((child) => child.name === 'headGear'); o; o = o.parent) visible &&= o.visible;
  assert.ok(visible, 'nothing above the head gear hides it');
  // The altimeter's dial: the gear page's own picture of it, copied whole onto a smaller canvas (it is a
  // few pixels across here).
  const dials = [];
  bones.lowerarm_twist_l.traverse((o) => { if (o.isMesh && o.material.map?.isCanvasTexture) dials.push(o.material.map.image); });
  assert.equal(dials.length, 1, 'one dial');
  const [dial] = dials;
  assert.equal(dial.width, 256);
  assert.equal(dial.copied.length, 1, 'the dial was drawn onto the small canvas');
  const [from, ...where] = dial.copied[0];
  assert.ok(from.width === 1024 && from.height === 1024 && from !== dial, 'from the gear page\'s own dial');
  assert.deepEqual(where, [0, 0, 256, 256], 'all of it, over all of the small canvas');
  // The scene asked the browser to tell it when its box changes size, and when it goes out of sight.
  for (const kind of ['ResizeObserver', 'IntersectionObserver']) assert.deepEqual(world.observer(kind).asked, [world.page.host], kind);
});

test('3D scene: while the jumper is made, the page has its turn again and again', { skip }, async () => {
  // Putting the rig on is 126 thousand points of work. The scene does it in small steps, and lets the
  // page draw a frame and answer a tap whenever six milliseconds of work have gone by. Here the clock
  // goes on by one millisecond each time it is read, so the count does not depend on this computer.
  const world = newWorld();
  world.frame(0, { moving: false });
  const [clockWas, timeoutWas] = [Object.getOwnPropertyDescriptor(performance, 'now'), globalThis.setTimeout];
  let [clock, turns] = [0, 0];
  Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: () => { clock += 1; return clock; } });
  globalThis.setTimeout = (fn, ms, ...more) => { if (!ms) turns += 1; return timeoutWas(fn, ms, ...more); };
  try {
    await world.load();
  } finally {
    if (clockWas) Object.defineProperty(performance, 'now', clockWas); else delete performance.now;
    globalThis.setTimeout = timeoutWas;
  }
  assertShown(world, 'made in small steps');
  assert.ok(turns >= 40, `the page had its turn ${turns} times while the jumper was made`);
});

test('3D scene: a lighter picture remembered from an earlier visit is where this one starts', { skip }, async () => {
  const world = await shownWorld({}, { level: { ratio: 1, compass: false } });
  assertShown(world, 'remembered', { compass: false, size: '400x260x1' });
  assert.equal(world.view.three.compass, false);
  assert.equal(world.renderer.counts.compass, 0, 'the jumper is not drawn a second time for the compass');
  const noCompass = await shownWorld({}, { level: { ratio: 2, compass: false } });
  assertShown(noCompass, 'remembered without the compass', { compass: false, size: '400x260x2' });
  // And from there the picture can only get lighter: the next step is the pixels.
  noCompass.press('legsStretch');
  for (let i = 0; i < 200 && noCompass.levels.length === 0; i += 1) noCompass.frame(90);
  assert.deepEqual(noCompass.levels, [{ ratio: 1, compass: false }]);
  const junk = await shownWorld({}, { level: { ratio: 'x' } });
  assertShown(junk, 'something else in the storage is no level', { size: '400x260x2' });
});

test('3D scene: frames drawn while the page is paused say nothing about the device\'s speed, and each press shows', { skip }, async () => {
  // Paused, the visitor presses buttons now and then: each press draws one frame, long after the last.
  // (A visitor who asked for reduced motion starts paused, and may use the whole page that way.)
  const world = await shownWorld();
  for (const id of ['legsStretch', 'armsBack', 'archMore', 'dipLeft', 'legsStretch', 'armsBack', 'archMore', 'dipLeft']) {
    world.press(id);
    world.frame(900, { moving: false });
    assertShown(world, `paused, ${id}`);
  }
  assert.deepEqual([world.levels, world.wells], [[], []], 'nothing was measured');
});

test('3D scene: time in which no frame was drawn is not a slow frame', { skip }, async () => {
  // Each of these is a device that never drew a measure well, so one verdict would cost it its picture
  // for the day; and each has a gap of a second and a half again and again, with one frame between.
  // None of the gaps is the device drawing slowly: nothing may be measured, nothing remembered.
  const gaps = {
    'another tab': (world) => {
      world.page.document.hidden = true;
      world.page.document.dispatch('visibilitychange');
      world.clock += 1500;
      world.page.document.hidden = false;
      world.page.document.dispatch('visibilitychange');
    },
    'the page cache': (world) => {
      world.clock += 1500;
      world.page.window.dispatch('pageshow');
    },
    'out of sight': (world) => {
      world.sight(false);
      world.clock += 1500;
      world.sight(true);
    },
    'a jumper that held still': (world) => {
      world.frame(0); // a frame of the page in which nothing moved: the picture is the one already there
      world.clock += 1500;
    },
    'a pause, with a button pressed meanwhile': (world) => {
      world.frame(1500, { moving: false }); // paused: the page only shows the position it is in...
      world.press('armsBack');
      world.frame(0, { moving: false }); // ...and the pressed button's, at once
      world.frame(); // Play: main.js gives its first frame after a pause no time step, so nothing moves in it yet
    },
    // The scene's own second safeguard. (The page never does this: its first frame after a pause moves
    // nothing, and a frame that draws nothing new already starts the watch again. Here the page goes
    // straight on after a frame it marked as not moving.)
    'a frame the page marked as not moving': (world) => {
      world.clock += 1500;
      world.press('armsBack');
      world.frame(0, { moving: false });
      world.last = world.clock - FRAME;
    },
    'a new canvas (the window\'s edge is dragged)': (world, i) => {
      world.clock += 1500;
      world.resize(...(i % 2 ? [400, 260] : [390, 254]));
    },
    'other pixels (the page is zoomed)': (world, i) => {
      world.clock += 1500;
      world.page.window.devicePixelRatio = i % 2 ? 2 : 1.5;
    },
  };
  for (const [what, gap] of Object.entries(gaps)) {
    const world = await shownWorld();
    world.press('legsStretch');
    world.frame();
    for (let i = 0; i < 8; i += 1) {
      gap(world, i);
      world.frame();
      assert.ok(world.classes().startsWith('is-3d'), `${what}, round ${i + 1}: the 3D jumper stays`);
    }
    assert.deepEqual(world.levels, [], `${what}: nothing is remembered`);
    assert.equal(world.view.three.stats.frameMs, null, `${what}: no measure was taken`);
    assert.equal(world.view.three.compass, true, what);
    // And the watch is not blind afterwards: frames that really are slow are found.
    for (let i = 0; i < 60 && world.levels.length === 0; i += 1) world.frame(90);
    assert.deepEqual(world.levels, [{ ratio: 2, compass: false }], `${what}: slow frames after it are still found`);
  }
});

test('3D scene: a device that draws the picture well is told to the page once, and such a device is only busy when it is slow on a later visit', { skip }, async () => {
  // A first visit: nothing is known. A second and a half of smooth frames, and the page is told, once.
  const first = await shownWorld();
  first.press('legsStretch');
  first.frames_(60);
  assert.deepEqual(first.wells, [], 'not before a whole measure');
  first.frames_(400);
  assert.deepEqual([first.wells, first.levels], [[true], []], 'told once, however many good measures follow');

  // A device of which nothing is known, slow from the very first frame (150 ms a frame): it is a slow
  // device, and its picture is gone for the day after some seconds.
  const unknown = await shownWorld();
  const gone = playDevice(unknown, () => 150, 300);
  assert.deepEqual(gone.map((s) => s.picture), ['x1', 'off']);
  assert.deepEqual(unknown.levels, [{ ratio: 1, compass: false }, 'off']);
  assert.deepEqual(unknown.wells, [], 'it never drew well, and is not said to have');
  const busyFor = gone[1].frame;
  assert.ok(busyFor * 150 > 3000 && busyFor * 150 < 4500, `about four seconds (${busyFor} frames)`);
  // The very same frames on a later visit of a device remembered as drawing well (a reload while the
  // phone is still busy), and quick frames after them: it loses one step at most, for this visit, and
  // nothing is remembered.
  const later = await shownWorld({}, { well: true });
  const steps = playDevice(later, (compass, ratio, i) => (i <= busyFor ? 150 : FRAME), 300);
  assert.ok(steps.length <= 1 && steps.every((s) => s.picture === 'x2'), JSON.stringify(steps));
  assert.deepEqual([later.levels, later.wells], [[], []], 'nothing new to remember, and nothing told twice');
  assertShown(later, 'busy at the start of a later visit', { compass: steps.length === 0, size: '400x260x2' });

  // Busy for good from the very start: one step at a time, each after two measures, and when its drawing
  // is back the page is told to judge its next visit afresh.
  const stuck = await shownWorld({}, { well: true });
  const down = playDevice(stuck, () => 150, 600);
  assert.deepEqual(down.map((s) => s.picture), ['x2', 'x1', 'off']);
  const at = down.map((s) => s.frame * 150);
  assert.ok(at[0] >= 3400 && at[1] - at[0] >= 3400 && at[2] - at[1] >= 3400 && at[2] < 15_000, `each step takes two slow measures (after ${at} ms)`);
  assert.deepEqual([stuck.levels, stuck.wells], [[], [false]]);
  assertGone(stuck, 'busy to the end');

  // In one visit: drew well (told), then busy to the end (told that too).
  const both = await shownWorld();
  playDevice(both, (compass, ratio, i) => (i <= 150 ? FRAME : 150), 600);
  assert.deepEqual([both.levels, both.wells], [[], [true, false]]);

  // A device that needed a lighter picture and draws that one well: the step is remembered, then the "well".
  const weak = await shownWorld();
  playDevice(weak, (compass) => (compass ? 50 : 20), 300);
  assert.deepEqual([weak.levels, weak.wells], [[{ ratio: 2, compass: false }], [true]]);
  // And a lost picture, or a scene ended from outside, says nothing about the device.
  const lost = await shownWorld({}, { well: true });
  await quietly(() => lost.loseContext());
  assert.deepEqual([lost.levels, lost.wells], [[], []]);
  const ended = await shownWorld();
  ended.press('legsStretch');
  ended.frames_(200);
  ended.view.three.dispose();
  assert.deepEqual([ended.levels, ended.wells], [[], [true]]);
});

test('3D scene: asked for twice, the page still has one 3D jumper', { skip }, async () => {
  const world = newWorld();
  world.frame(0, { moving: false });
  const [one, two] = await Promise.all([world.load(), world.load()]);
  assert.equal(one, two);
  assert.equal(await world.load(), one, 'and later it is the same one');
  assert.equal(chip.renderers.length, 1, 'one scene was made');
  assertShown(world, 'asked twice');
  // After the scene ended, the page may ask again, and gets a new one.
  await quietly(() => world.loseContext());
  assertGone(world, 'ended');
  const again = await world.load();
  assert.notEqual(again, one);
  assert.equal(chip.renderers.length, 2);
  assertShown(world, 'asked again');

  // And after a load that failed.
  const failing = newWorld({ noWebGL: true });
  failing.frame(0, { moving: false });
  await quietly(() => assert.rejects(failing.load(), /WebGL/));
  chip.noWebGL = false;
  await failing.load();
  assertShown(failing, 'asked again after a failure');
});

test('3D scene: whatever the library does when the scene ends, no dead canvas stays in the page', { skip }, async () => {
  const world = await shownWorld();
  chip.disposeThrows = true;
  const errors = await quietly(() => world.loseContext());
  assert.equal(errors, 1, 'the failure is reported');
  assertGone(world, 'the library failed to clean up', { disposed: false });
});
