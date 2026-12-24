/**
 * The 3D library for tests: the real one (js/vendor), with a renderer that needs no graphics chip. The
 * renderer notes what the scene asks of it, so that a test can tell what the canvas would show (which
 * frame, where on the canvas, cut by what, through which camera, with the jumper placed how), and it
 * fails where the test tells it to. tests/freefall3d-scene.test.js puts this file in the place of
 * js/gear3d/three.js.
 *
 * What it copies from the real renderer (three.js r187), because the scene relies on it: the library
 * listens for a lost context itself and then draws nothing, without a word; a context lost on purpose
 * tells its listeners later, not at once; dispose() takes the library's own listener away; a canvas of a
 * new size is empty and draws over all of itself; clear() wipes colour and depth, inside the cut (the
 * scissor) while one is set; render() wipes first unless autoClear is off; a program that cannot be made
 * is reported only while debug.checkShaderErrors is on; the chip hands out its errors one at a time; an
 * object that is not visible is not drawn, and neither is anything under it.
 *
 * What it does not do: no shape, colour or light is drawn, and no program is compiled. What the picture
 * looks like is for the eye, and for the browser checks, to say.
 */
export * from '../../js/vendor/three-0.187.0.min.js';
import { Texture, NoToneMapping } from '../../js/vendor/three-0.187.0.min.js';

/**
 * What a test sets and reads.
 * - Faults: noWebGL, renderThrows, sizeThrows, shaderFails, outOfMemory, otherErrors (how many other errors
 *   the chip reports before "out of memory"), disposeThrows, compileMs, compileNeverEnds.
 * - Notes: renderers (every one made), log, and `frame`: the page's frame number, which the test counts
 *   up, so that the canvas can say which frame it shows.
 */
export const chip = {};

/** A graphics chip with nothing wrong and nothing noted. */
export function newChip(faults = {}) {
  for (const key of Object.keys(chip)) delete chip[key];
  return Object.assign(chip, { renderers: [], log: [], frame: 0, ...faults });
}
newChip();

class Context {
  constructor() {
    Object.assign(this, { lost: false, NO_ERROR: 0, INVALID_OPERATION: 0x0502, OUT_OF_MEMORY: 0x0505 });
  }

  isContextLost() { return this.lost; }

  /** One error for each call, oldest first, as a real chip hands them out. */
  getError() {
    if (chip.otherErrors > 0) {
      chip.otherErrors -= 1;
      return this.INVALID_OPERATION;
    }
    if (!chip.outOfMemory) return this.NO_ERROR;
    chip.outOfMemory = false;
    return this.OUT_OF_MEMORY;
  }

  getProgramInfoLog() { return 'a stand-in log'; }
}

/**
 * The meshes of a scene that the library would draw through a camera. As the library does (its
 * projectObject): an object that is not visible is left out with everything under it; a mesh on none of
 * the camera's layers, or whose material is not visible, is left out alone. (What lies outside the
 * camera's view is not left out here: where the jumper is on the canvas is for the tests to measure.)
 */
function drawnOf(scene, camera) {
  const meshes = [];
  const walk = (object) => {
    if (object.visible === false) return;
    if ((object.isMesh || object.isLine || object.isPoints) && object.layers.test(camera.layers) && object.material.visible !== false) meshes.push(object);
    for (const child of object.children) walk(child);
  };
  walk(scene);
  return meshes;
}

export class WebGLRenderer {
  constructor(options) {
    if (chip.noWebGL) throw new Error('Error creating WebGL context.');
    const { canvas } = options;
    Object.assign(this, {
      canvas,
      /** What the scene asked for when it made the renderer, and the colour it wipes the canvas to. */
      options,
      clearColor: null,
      context: new Context(),
      debug: { checkShaderErrors: true, onShaderError: null },
      autoClear: true,
      toneMapping: NoToneMapping,
      toneMappingExposure: 1,
      /**
       * What the canvas shows: null is an empty canvas. Otherwise the page's frame it was drawn for, and
       * the pictures it is made of: `side` (the jumper from the side), `disc` (the compass's place wiped
       * clear) and `top` (the jumper from above, in the compass), each as render() notes them; and
       * `holes`: every part of the canvas wiped empty again after the side view was drawn.
       */
      content: null,
      /** Where on the canvas is drawn, and what cuts it, as last set: [left, bottom, width, height] in the page's pixels. */
      viewport: [0, 0, canvas.width, canvas.height],
      scissor: [0, 0, canvas.width, canvas.height], // (as in the library: the canvas as it was made, until the scene sets a cut of its own)
      scissorTest: false,
      /** Whether something drawn since the depths were last wiped can still hide what is drawn next. */
      depthUsed: false,
      disposed: false,
      /** The library's own note that the context is lost (set by its own listener). */
      knowsLost: false,
      counts: { canvases: 0, side: 0, compass: 0, afterDispose: 0 },
      size: null,
    });
    // The library listens first, and asks the browser to give the context back later.
    this.ownLost = (event) => {
      event.preventDefault();
      this.knowsLost = true;
    };
    canvas.addEventListener('webglcontextlost', this.ownLost);
    chip.renderers.push(this);
  }

  getContext() { return this.context; }

  forceContextLoss() {
    this.context.lost = true;
    setTimeout(() => this.canvas.dispatch('webglcontextlost'), 0); // the browser tells later
  }

  dispose() {
    if (chip.disposeThrows) throw new Error('dispose() failed (the test asked for it)');
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.ownLost);
  }

  setClearColor(color, alpha) { this.clearColor = [color, alpha]; }

  setDrawingBufferSize(width, height, ratio) {
    if (chip.sizeThrows) throw new Error('The canvas could not be sized (the test asked for it).');
    this.size = [width, height, ratio];
    Object.assign(this.canvas, { width: Math.floor(width * ratio), height: Math.floor(height * ratio) });
    this.viewport = [0, 0, width, height];
    this.content = null; // a canvas of a new size is empty
    this.depthUsed = false;
    this.counts.canvases += 1;
  }

  setScissorTest(on) { this.scissorTest = on; }

  setViewport(left, bottom, width, height) { this.viewport = [left, bottom, width, height]; }

  setScissor(left, bottom, width, height) { this.scissor = [left, bottom, width, height]; }

  clear() {
    if (!this.scissorTest) this.content = null;
    else this.content?.holes.push([...this.scissor]); // (inside a cut, that part of the canvas is wiped, colours and all)
    this.depthUsed = false;
  }

  clearDepth() { this.depthUsed = false; }

  render(scene, camera) {
    if (this.disposed) this.counts.afterDispose += 1;
    if (chip.renderThrows) throw new Error('The graphics chip gave up (the test asked for it).');
    if (this.knowsLost || this.context.lost) return; // nothing is drawn on a lost context, and nothing is said
    if (this.autoClear) this.clear();
    if (chip.shaderFails && this.debug.checkShaderErrors) this.debug.onShaderError?.(this.context, {}, {}, {});
    const jumper = Boolean(scene.environment); // the world with the jumper in it; the other scene is the compass's disc
    const fromAbove = camera.up.z === -1;
    /** This picture: where it goes on the canvas, what cuts it, what is in it, and which of its meshes the library would draw. */
    const pass = { scene, camera, viewport: [...this.viewport], clip: this.scissorTest ? [...this.scissor] : null, drawn: drawnOf(scene, camera) };
    if (jumper) {
      const root = scene.children.find((child) => child.name === 'jumper');
      const skinned = root.children.find((child) => child.isSkinnedMesh);
      Object.assign(pass, {
        /** The jumper as it is turned, sized and placed for this picture (it is placed anew for the next one). */
        root: { matrix: root.matrixWorld.clone(), quaternion: root.quaternion.clone(), position: root.position.clone(), scale: root.scale.clone() },
        /** The body's position as this picture has it: each bone's turn and place against the bone it hangs from. */
        bones: new Map(skinned.skeleton.bones.map((bone) => [bone.name, { quaternion: bone.quaternion.clone(), position: bone.position.clone() }])),
        /** Nothing drawn before can hide this picture's jumper. */
        depthFresh: !this.depthUsed,
      });
      this.depthUsed = true;
    }
    if (jumper && !fromAbove) {
      const { root } = pass;
      this.content = {
        frame: chip.frame,
        size: this.size.join('x'),
        placed: [...root.quaternion.toArray(), ...root.position.toArray(), root.scale.x].map((n) => n.toFixed(4)).join(','),
        compass: 'untouched',
        /** What the side view was drawn onto: an older picture left on the canvas would show through. */
        onto: this.content ? 'an older picture' : 'an empty canvas',
        side: pass,
        disc: null,
        top: null,
        holes: [],
      };
      this.counts.side += 1;
    } else if (!jumper && fromAbove) {
      if (this.content) Object.assign(this.content, { compass: 'cleared', disc: pass });
    } else if (jumper && fromAbove) {
      if (this.content) Object.assign(this.content, { compass: '3d', top: pass });
      this.counts.compass += 1;
    }
  }

  compileAsync() {
    chip.log.push('compile');
    return new Promise((resolve) => {
      if (!chip.compileNeverEnds) setTimeout(resolve, chip.compileMs ?? 0);
    });
  }
}

/** The sky's light needs the graphics chip too: here it is an empty picture. */
export class PMREMGenerator {
  fromScene() { return { texture: new Texture() }; }

  dispose() {}
}
