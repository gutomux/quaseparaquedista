/**
 * The simulator's 3D picture: the realistic jumper (body.js) wearing the 3D gear page's own rig, helmet,
 * goggles and altimeter (wear.js), drawn on a canvas over the page's scene exactly where the drawing
 * was: the same place, size and side view, and the same jumper seen from above in the compass.
 *
 * The page works without this file. view.js loads it after the page is in use (it brings the 3D
 * library and the jumper's data, a large download); until it is ready, and wherever 3D cannot run,
 * the drawing stays. The drawing is also still what the air dots flow round.
 *
 * The rule this file keeps: the drawing steps aside only for a 3D picture that is known to work, and it
 * comes back the moment that picture cannot be trusted. Whatever happens here, the simulator goes on.
 */
import * as THREE from '../../gear3d/three.js';
import { buildRig } from '../../gear3d/model.js';
import { loadJumper, makeAfterPose } from './body.js';
import { wearRig, wearHeadGear, wearAltimeter } from './wear.js';
import { createPoser, turnOf, sideCamera, topCamera, spotOf, positionOf, pictureOf, METRE } from './pose.js';
import { createSpeedWatch, keptLevel } from './speed.js';

/** The baked jumper's folder, and this release's "?v=..." (the page's import map gives this file one). */
const DATA = new URL('../../../data/jumper/', import.meta.url);
const VERSION = new URL(import.meta.url).search;

/** The sun and the light from below, as directions they come from (X to the screen's right, Y up, Z to the viewer). */
const SUN = Object.freeze({ color: '#fff4e2', strength: 2.6, from: [0.45, 1, 0.55] });
const FILL = Object.freeze({ color: '#dfeaff', strength: 0.5, from: [0.2, -1, 0.3] });
/**
 * The side view looks down on the jumper a little (degrees; `?above=` on the page's address tries another
 * angle, 0 to 30): seen exactly from the side, the far arm and leg hide behind the near ones.
 */
const ABOVE = (() => {
  const asked = Number(new URLSearchParams(globalThis.location?.search ?? '').get('above') ?? NaN);
  return asked >= 0 && asked <= 30 ? asked : 10;
})();
/** The box position at the scene's middle: the frame drawn once, unseen, before the jumper is shown. */
const REST = Object.freeze({ pose: Object.freeze({ legs: 0, arms: 0, arch: 0, turn: 0, look: 0 }), view: Object.freeze({}) });

/** Lets the page have its turn (draw a frame, answer a tap) before the work goes on. */
const breathe = () => new Promise((resolve) => { setTimeout(resolve, 0); });

/**
 * A scene's life: what must be taken back when it ends (listeners, the canvas, the graphics memory), and
 * whether it has failed. While the scene is being made, everything it waits for goes through whole(): if
 * the scene fails meanwhile (a lost graphics context), the wait ends at once with that reason, so that
 * nothing is handed out that no longer works.
 */
export function createLife() {
  const undo = [];
  let over = false;
  let reason = null;
  let giveUp;
  const failed = new Promise((_, reject) => { giveUp = reject; });
  failed.catch(() => {}); // only ever raced against
  const check = () => {
    if (reason !== null) throw new Error(reason);
    if (over) throw new Error('The 3D scene has ended.');
  };
  return {
    get over() { return over; },
    /** fn runs when the scene ends: the last one given runs first. */
    onEnd(fn) { undo.push(fn); },
    /** Something went wrong for good: the first reason is kept, and every wait in whole() ends with it. */
    fail(why) {
      if (reason !== null) return;
      reason = why;
      giveUp(new Error(why));
    },
    /** Throws when the scene has failed or ended. */
    check,
    /** The promise's value, unless the scene fails or ends first. */
    async whole(promise) {
      const value = await Promise.race([promise, failed]);
      check();
      return value;
    },
    /** Ends the scene: everything given to onEnd() runs, once, even if one of them throws. */
    end() {
      if (over) return;
      over = true;
      for (const fn of undo.splice(0).reverse()) {
        try { fn(); } catch (error) { console.error(error); }
      }
    },
  };
}

/**
 * For long work done in many small steps: awaited between the steps, it lets the page have its turn
 * whenever the work since the last turn has taken `budget` ms, and stops the work (it throws) when the
 * scene has ended meanwhile.
 */
function pacer(life, budget = 6) {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < budget) return;
    await breathe();
    life.check();
    since = performance.now();
  };
}

/** The sky as the jumper's surroundings light it: brighter above, the haze at the horizon, the ground below. */
function skyLight(renderer) {
  const sky = new THREE.Scene();
  sky.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { top: { value: new THREE.Color('#bcd9f5') }, mid: { value: new THREE.Color('#f3f7fb') }, low: { value: new THREE.Color('#aab3bd') } },
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; uniform vec3 top; uniform vec3 mid; uniform vec3 low; void main(){ float h = p.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, low, pow(-h, 0.5)); gl_FragColor = vec4(c, 1.0); }',
  })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(sky, 0.04).texture;
  pmrem.dispose();
  return texture;
}

/**
 * The gear page draws its altimeter's dial 1,024 pixels wide, for its close-ups. Here the dial is a few
 * pixels across: a small copy of the same picture goes to the graphics chip instead.
 */
function lighten(root, width = 256) {
  root.traverse((o) => {
    const map = o.isMesh ? o.material.map : null;
    if (!map?.isCanvasTexture || !(map.image?.width > width)) return;
    const small = Object.assign(document.createElement('canvas'), { width, height: Math.round((width * map.image.height) / map.image.width) });
    small.getContext('2d').drawImage(map.image, 0, 0, small.width, small.height);
    map.image = small;
    map.needsUpdate = true;
  });
}

/**
 * @param {object} o
 * @param {HTMLElement} o.host The page's scene box; the canvas goes into it, over the drawing.
 * @param {Node|null} [o.before] A child of the host that must stay above the canvas (the compass's label):
 *   the canvas is put in just before it.
 * @param {{width: number, height: number}} o.scene The scene's size in its own units (view.js SCENE).
 * @param {number} o.figureSize How big the jumper is drawn in the scene (view.js FIGURE_SIZE).
 * @param {{x: number, y: number, radius: number, size: number}} o.compass The compass: its middle in the
 *   scene, its radius, and how big the jumper is drawn in it.
 * @param {{ratio: number, compass: boolean}} [o.level] The lighter picture this device settled on earlier
 *   (see speed.js), to start from.
 * @param {boolean} [o.well] This device drew that picture well on an earlier visit: when it is slow now, it
 *   is busy (see speed.js).
 * @param {(level: {ratio: number, compass: boolean}, lasting: boolean) => void} [o.onChange] The picture
 *   stepped down. lasting: the device never drew the picture well, so the lighter one is worth remembering
 *   for its next visit (false: it was only busy, and this step is for this visit).
 * @param {() => void} [o.onWell] The device has drawn the picture it has well (told once, and not at all
 *   when `well` was given).
 * @param {(why: 'slow'|'busy'|'lost'|'ended') => void} [o.onLost] 3D stopped for good after it was shown:
 *   put the drawing back. 'slow': the device cannot draw it (worth remembering); 'busy': it could, and got
 *   too slow for it now; 'lost': the picture can no longer be drawn or trusted; 'ended': dispose() was called.
 * @returns {Promise<{draw: Function, compass: boolean, above: number, dispose: Function, stats: object}>}
 *   Only a scene that has drawn a whole frame is returned; anything else rejects, with nothing left behind.
 */
export async function createScene3d(options) {
  const canvas = document.createElement('canvas');
  canvas.className = 'ff-3d';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); // throws where 3D cannot run
  const life = createLife();
  life.onEnd(() => {
    // Losing the context on purpose gives the graphics memory back now; dispose() alone keeps it until
    // the browser collects the canvas, and the devices this happens on are the ones with least to spare.
    try { if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); } catch { /* it is gone either way */ }
    try { renderer.dispose(); } finally { canvas.remove(); } // (whatever the library does, no dead canvas stays in the page)
  });
  try {
    return await prepare(renderer, canvas, life, options);
  } catch (error) {
    // The jumper's files did not arrive, the graphics context was lost, or the scene could not be made.
    life.end();
    throw error;
  }
}

async function prepare(renderer, canvas, life, { host, before = null, scene: size, figureSize, compass, level, well = false, onChange, onWell, onLost }) {
  const started = performance.now();
  const gl = renderer.getContext();
  /** The jumper shows. Until then a failure only ends the making; from then on it gives the drawing back. */
  let shown = false;
  let stopping = false;
  function stop(why) {
    if (life.over || stopping) return;
    stopping = true; // (the page is told once, also when what it does then ends the scene again)
    try { onLost?.(why); } finally { life.end(); }
  }
  // A graphics context can be lost at any moment (the phone took the chip for something else), also
  // while the jumper is still being made: so this listens from the very start.
  const contextLost = () => (shown ? stop('lost') : life.fail('The graphics context was lost while the 3D jumper was being made.'));
  canvas.addEventListener('webglcontextlost', contextLost);
  life.onEnd(() => canvas.removeEventListener('webglcontextlost', contextLost));
  // A program the graphics chip cannot make is only reported by the 3D library, which then leaves those
  // shapes out: the body would be missing and the helmet hang in the air. Such a picture is never shown.
  let unmade = false;
  renderer.debug.onShaderError = (context, program) => {
    if (!unmade) console.error('3D jumper: the graphics chip could not make a part of the picture.', context.getProgramInfoLog(program)); // (said once: there is one program for every kind of surface)
    unmade = true;
  };
  /** Throws when what was just drawn cannot be trusted. */
  const proven = () => {
    if (unmade) throw new Error('A part of the 3D jumper could not be made on this device.');
    if (gl.isContextLost()) throw new Error('The graphics context was lost.');
  };
  /** Waits, unless the scene fails first; and never goes on with a lost context. */
  const whole = async (promise) => {
    const value = await life.whole(promise);
    if (gl.isContextLost()) throw new Error('The graphics context was lost while the 3D jumper was being made.');
    return value;
  };

  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  const world = new THREE.Scene();
  world.environment = skyLight(renderer);
  world.environmentIntensity = 0.85;
  for (const light of [SUN, FILL]) {
    const lamp = new THREE.DirectionalLight(light.color, light.strength);
    lamp.position.set(...light.from).normalize().multiplyScalar(500);
    world.add(lamp);
  }

  // The same views as the drawing: from the side (X right, Y up), and from above for the compass
  // (X right, and the viewer's side at the bottom).
  const [w, h, r] = [size.width, size.height, compass.radius];
  const side = sideCamera(size, ABOVE);
  const above = topCamera(r);

  // The jumper: the baked person, then the gear page's rig built by that page's own code and put on.
  // The page has its turn between the steps, and within the longest one, so the drawing keeps moving
  // meanwhile. (buildRig() is the gear page's own and runs in one go.)
  const jumper = await whole(loadJumper(DATA, { version: VERSION }));
  await whole(breathe());
  const built = buildRig();
  lighten(built.rig);
  await whole(breathe());
  const { afterPose, palm } = makeAfterPose(jumper);
  const worn = await whole(wearRig({ jumper, built, pause: pacer(life) }));
  await whole(breathe());
  wearHeadGear({ jumper, built });
  wearAltimeter({ jumper, built, palm });
  const poser = createPoser(jumper, { afterPose, palm });
  const root = jumper.root;
  world.add(root);

  // A flat disc as wide as the compass, seen from above, that wipes the canvas clear where it is drawn.
  const disc = new THREE.Scene();
  {
    const steps = 64;
    const corners = [0, 0, 0];
    for (let i = 0; i <= steps; i += 1) corners.push(r * Math.cos((i / steps) * 2 * Math.PI), 0, r * Math.sin((i / steps) * 2 * Math.PI));
    const flat = new THREE.BufferGeometry();
    flat.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    flat.setIndex(Array.from({ length: steps }, (_, i) => [0, i + 1, i + 2]).flat());
    disc.add(new THREE.Mesh(flat, new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0, blending: THREE.NoBlending, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
    })));
  }

  const kept = keptLevel(level);
  const state = {
    /** The most screen pixels drawn for each of the page's: 2, or fewer once the device proved slow. */
    cap: kept?.ratio ?? 2,
    /** Whether the compass shows the 3D jumper too. */
    compass: kept?.compass ?? true,
    /** The canvas as fit() last made it: the box's size in the page's pixels, and screen pixels for each. */
    width: 0, height: 0, ratio: 0,
    visible: true, last: null, posed: '', drawn: '',
  };
  /**
   * Sizes the canvas to its box and to the screen's pixels as they are now (a visitor may zoom the page,
   * or move the window to another screen).
   * @returns {boolean} Whether anything changed.
   */
  /** Screen pixels to draw for each of the page's, as the screen is now: at most 2, fewer on a slow device. */
  const ratioNow = () => Math.min(window.devicePixelRatio || 1, 2, state.cap);
  const fit = () => {
    const [width, height] = [host.clientWidth, host.clientHeight];
    const ratio = ratioNow();
    if (width === state.width && height === state.height && ratio === state.ratio) return false;
    Object.assign(state, { width, height, ratio });
    renderer.setDrawingBufferSize(width, height, ratio); // one new canvas, where setPixelRatio() and setSize() would each make one
    state.drawn = ''; // a canvas of a new size starts empty
    return true;
  };

  /** The body turned as the drawing is (pose.js turnOf), sized and placed in the scene. */
  function place(view, unit, spot) {
    turnOf(view, root.quaternion);
    root.scale.setScalar(unit / METRE);
    root.position.set(...spot);
    root.updateMatrixWorld(true);
  }

  function render() {
    const { pose, view } = state.last;
    const key = positionOf(pose);
    if (key !== state.posed) {
      poser.pose(pose);
      state.posed = key;
    }
    const [cw, ch] = [state.width, state.height];
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, cw, ch);
    renderer.clear();
    place(view, figureSize, spotOf(view, ABOVE));
    renderer.render(world, side);
    // The compass: its disc is cleared first, since the jumper passes behind it as the drawing does
    // (the page's own disc shows through there), then the jumper from above goes in.
    const px = cw / w;
    const [left, bottom, span] = [(compass.x - r + w / 2) * px, ch - (compass.y + r + h / 2) * px, 2 * r * px];
    renderer.setViewport(left, bottom, span, span);
    renderer.setScissor(left, bottom, span, span);
    renderer.setScissorTest(true);
    renderer.render(disc, above);
    if (state.compass) {
      renderer.clearDepth();
      place(view, compass.size, [0, 0, 0]);
      renderer.render(world, above);
    }
    state.drawn = pictureOf(state.last); // only now: a frame that failed half-way is not taken for drawn
  }

  /**
   * Draws the frame. If that fails, or what was drawn cannot be trusted, 3D ends and the drawing is back.
   * @returns {boolean} Whether the frame is there.
   */
  function show() {
    try {
      render();
      proven();
      return true;
    } catch (error) {
      console.error(error);
      stop('lost');
      return false;
    }
  }

  // Too slow on this device (speed.js): first the compass goes back to its drawing, then fewer pixels,
  // and if that is not enough the whole drawing comes back. The watch also says whether the device is
  // one that cannot draw the picture (the page remembers that) or one that is only busy now.
  const speed = createSpeedWatch({ well });
  let wellTold = speed.well;
  function watchSpeed(moving, time) {
    if (!moving) { speed.reset(); return; }
    const usual = speed.frame(time);
    if (usual === null) return;
    api.stats.frameMs = Math.round(usual * 10) / 10;
    const now = { ratio: state.ratio, compass: state.compass };
    const { level: next, lasting } = speed.judge(usual, now);
    if (speed.well && !wellTold) {
      wellTold = true;
      onWell?.();
    }
    if (next === null) { stop(lasting ? 'slow' : 'busy'); return; }
    if (next === now) return;
    state.compass = next.compass;
    if (next.ratio < state.ratio) state.cap = next.ratio;
    api.compass = state.compass;
    fit();
    if (show()) onChange?.({ ratio: state.cap, compass: state.compass }, lasting);
  }

  /** The box, the page's zoom or the screen changed: a canvas of the new size, and the frame again. */
  const refit = () => {
    if (life.over || !fit()) return;
    speed.reset(); // a frame that made a new canvas says nothing about the device
    if (state.last) show();
  };
  /**
   * The same for the browser's own events, where nobody else would catch a fault: a canvas that cannot
   * follow its box is a picture that cannot be trusted, and the drawing comes back.
   * @param {() => void} work
   * @returns {() => void}
   */
  const safely = (work) => () => {
    try {
      work();
    } catch (error) {
      console.error(error);
      stop('lost');
    }
  };
  // Back from another tab, or from the browser's page cache: the time away is not a slow frame, and the
  // picture is drawn again in case the browser let go of it meanwhile.
  const back = () => {
    speed.reset();
    if (!document.hidden && !life.over && state.last) show();
  };

  const api = {
    /** Whether the compass shows the 3D jumper too (false: its drawing is back there). */
    compass: state.compass,
    /** Degrees the side view looks down by; the drawing's shape for the air dots is taken at the same angle. */
    above: ABOVE,
    stats: { triangles: 0, rig: worn.stats, readyMs: 0, frameMs: null },
    /**
     * One frame. Nothing is drawn while the scene is off screen, nor when the picture would be the one
     * already there (a jumper holding still is most of a visit: no need to keep a phone's graphics chip busy).
     * @param {{pose: object, view: {heading: number, tilt: number, rock: number, x: number, y: number}, moving: boolean, time?: number}} frame
     *   time: the time the browser gave this frame (requestAnimationFrame), for the speed watch.
     */
    draw({ pose, view, moving, time = performance.now() }) {
      if (life.over) return;
      state.last = { pose, view };
      // The screen's pixels can change without a word from the browser (seen in Chrome when only the
      // pixels change, not the box): one number is looked at each frame, the events below are the rest.
      if (ratioNow() !== state.ratio) {
        refit();
        if (life.over) return;
      }
      if (!state.visible && state.drawn) return; // (the first frame is drawn even off screen: the canvas never shows empty)
      if (pictureOf(state.last) === state.drawn) {
        speed.reset(); // nothing was drawn: these frames say nothing about the device
        return;
      }
      if (show()) watchSpeed(moving, time);
    },
    /** Ends the scene. The page is told like after any other ending, so the drawing is never left hidden. */
    dispose() { stop('ended'); },
  };
  root.traverse((o) => { if (o.isMesh) api.stats.triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });

  host.insertBefore(canvas, before);
  fit();
  place(REST.view, figureSize, [0, 0, 0]);
  await whole(renderer.compileAsync(world, side));
  // One whole frame, drawn while the canvas is still hidden: the shapes and pictures go to the graphics
  // chip now, and a device that cannot draw the jumper is found out before the drawing steps aside.
  state.last = REST;
  render();
  proven();
  for (let i = 0, error = gl.getError(); i < 8 && error !== gl.NO_ERROR; i += 1, error = gl.getError()) {
    if (error === gl.OUT_OF_MEMORY) throw new Error('The graphics chip has no room for the 3D jumper.');
  }
  renderer.setScissorTest(false);
  renderer.clear();
  Object.assign(state, { last: null, drawn: '' });
  await whole(breathe());

  // From here on the scene looks after itself.
  shown = true;
  const resized = safely(refit);
  const resizes = new ResizeObserver(resized);
  resizes.observe(host);
  life.onEnd(() => resizes.disconnect());
  window.addEventListener('resize', resized); // zooming the page changes the screen's pixels, not always the box
  life.onEnd(() => window.removeEventListener('resize', resized));
  let density = null; // tells when the window moves to a screen with other pixels, or the page is zoomed
  const redense = () => {
    density?.removeEventListener('change', redensed);
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    density.addEventListener('change', redensed);
    refit();
  };
  const redensed = safely(redense);
  life.onEnd(() => density?.removeEventListener('change', redensed)); // (first: the listener goes even if the first fit below fails)
  redense(); // (not through safely: a fault here is still a making that failed, and the page is never told of a scene)
  const sights = new IntersectionObserver((entries) => {
    if (life.over) return; // (a browser may still deliver what it noted before the scene ended)
    const visible = entries[entries.length - 1].isIntersecting;
    if (visible === state.visible) return;
    state.visible = visible;
    speed.reset();
    // Back in sight: drawn again even when the picture is the one last drawn, in case the browser let
    // go of a canvas nobody could see (as on the way back from another tab).
    if (visible && state.last) show();
  });
  sights.observe(host);
  life.onEnd(() => sights.disconnect());
  document.addEventListener('visibilitychange', back);
  window.addEventListener('pageshow', back);
  life.onEnd(() => { document.removeEventListener('visibilitychange', back); window.removeEventListener('pageshow', back); });

  api.stats.readyMs = Math.round(performance.now() - started);
  return api;
}
