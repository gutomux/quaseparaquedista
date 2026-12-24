/**
 * Putting the 3D gear page's rig (js/gear3d/model.js, built round that page's own mannequin) on
 * another body: where each of its points goes. Used twice with the same numbers: by the bake
 * (build/build.mjs, in Node), which presses the suit under the rig, and by the page (wear.js), which
 * builds the rig and fastens it to the body's bones.
 *
 * The rig keeps its shape: it is moved and sized as a whole (dy, dz, s). Only the leg straps are
 * opened wider, as a jumper does when adjusting them, to go round this body's thighs.
 */

/** The parts worn on the body's trunk and legs (the helmet, radio, goggles and altimeter are fastened to the head and wrist). */
export const RIG_PARTS = Object.freeze(['container', 'reservePinFlap', 'mainPinFlap', 'riserCovers', 'boc', 'harness', 'threeRings', 'chestStrap', 'legStraps',
  'mlwAdjusters', 'mainHandle', 'cutawayHandle', 'reserveHandle', 'mainPin', 'mainLoop', 'bridle', 'risers', 'reservePin', 'reserveLoop', 'seal', 'aad', 'rsl',
  'rslRelease', 'skyhook']);
/** The parts that are the container or lie on its back: they bend with the back as one pack. */
export const PACK_PARTS = Object.freeze(['container', 'reservePinFlap', 'mainPinFlap', 'boc', 'mainHandle', 'mainPin', 'mainLoop', 'bridle', 'reservePin', 'reserveLoop', 'seal', 'aad', 'skyhook']);

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The gear page's left leg strap: the middle of its ring (x, z) and the ring's inner radius, in that page's metres. */
const RING = Object.freeze({ cx: 0.098, cz: 0.003, r: 0.073 });
/** Between the legs: nearer the body's middle than `from` a leg strap is squeezed, and it never comes nearer than `least` (metres). */
const MIDDLE = Object.freeze({ from: 0.04, least: 0.004 });

/**
 * @param {object} o dy, dz: the rig moved up and forward (metres); s: its size; thigh: the body's LEFT thigh where
 *   the leg strap goes round it, { c: [x, z], r } in the body's metres; legK: how much wider the leg straps open
 *   (default: enough for that thigh and 6 mm of cloth).
 * @returns {{params: object, point: (part: string, p: number[]) => number[]}} point(): where a point of the rig goes.
 */
export function makeFit({ dy = 0.01, dz = 0.035, s = 1, thigh, legK }) {
  const k = legK ?? clamp((thigh.r + 0.006) / RING.r, 1, 1.45);
  const params = { dy, dz, s, legK: k, thigh };
  const base = (p) => [p[0] * s, p[1] * s + dy, p[2] * s + dz];
  function point(part, p) {
    const b = base(p);
    if (part !== 'legStraps') return b;
    const t = 1 - smooth(0.885, 0.955, p[1]); // 1 round the thigh, 0 at the hip junction
    if (t <= 0) return b;
    const side = p[0] < 0 ? -1 : 1;
    const c0 = base([RING.cx * side, p[1], RING.cz]); // the ring's own middle
    const c1 = [thigh.c[0] * side, b[1], thigh.c[1]]; // the thigh's middle
    const kk = 1 + (k - 1) * t;
    // Each strap stays on its own leg's side of the body's middle: between the legs it is squeezed flat, not crossing over.
    const own = (c0[0] + (c1[0] - c0[0]) * t + (b[0] - c0[0]) * kk) * side;
    const x = own < MIDDLE.from ? MIDDLE.least + (MIDDLE.from - MIDDLE.least) * Math.exp((own - MIDDLE.from) / (MIDDLE.from - MIDDLE.least)) : own;
    return [x * side, b[1], c0[2] + (c1[2] - c0[2]) * t + (b[2] - c0[2]) * kk];
  }
  return { params, point };
}

/**
 * A short print of each part's shape as the gear page builds it: how many points it has, and a number made
 * from where they are (to a tenth of a millimetre). The bake writes the prints of the gear it fitted the
 * person to into jumper.json, and a test compares them with the gear page as it is now: a part that
 * changed there is then noticed before it is published on a body that was baked for its old shape.
 * @param {object} THREE
 * @param {Record<string, object>} parts buildRig().parts, as built (rig.updateMatrixWorld(true) done, nothing worn yet).
 * @param {string[]} ids
 * @returns {Record<string, string>} For each part "points:number", e.g. { harness: '21434:9f3c2a1b' }.
 */
export function rigPrint(THREE, parts, ids) {
  const v = new THREE.Vector3();
  const prints = {};
  for (const id of ids) {
    let count = 0;
    let hash = 0x811c9dc5;
    parts[id].traverse((o) => {
      if (!o.isMesh) return;
      const position = o.geometry.getAttribute('position');
      count += position.count;
      for (let i = 0; i < position.count; i += 1) {
        v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
        for (const x of [v.x, v.y, v.z]) {
          let n = Math.round(x * 10000) | 0;
          for (let b = 0; b < 4; b += 1) { hash = Math.imul(hash ^ (n & 0xff), 0x01000193); n >>= 8; }
        }
      }
    });
    prints[id] = `${count}:${(hash >>> 0).toString(16).padStart(8, '0')}`;
  }
  return prints;
}

/** Points in a grid of cells, to find the ones near a place quickly: near(p, visit) calls visit(index) for every point in the 27 cells round p. */
export function gridOf(points, cell) {
  const cells = new Map();
  const key = (ix, iy, iz) => ix * 73856093 + iy * 19349663 + iz * 83492791;
  const at = (x) => Math.floor(x / cell);
  points.forEach((p, i) => {
    const k = key(at(p[0]), at(p[1]), at(p[2]));
    const list = cells.get(k);
    if (list) list.push(i);
    else cells.set(k, [i]);
  });
  return {
    near(p, visit) {
      const [ix, iy, iz] = [at(p[0]), at(p[1]), at(p[2])];
      for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) for (let dz = -1; dz <= 1; dz += 1) {
        const list = cells.get(key(ix + dx, iy + dy, iz + dz));
        if (list) for (const i of list) visit(i);
      }
    },
  };
}

/**
 * Points spread over the surface of the rig's parts (about one per `spacing` squared), still in the gear
 * page's own space: { points, hard (metal or plastic: true), part, side (+1 left, -1 right, of the leg straps; else 0) }.
 */
export function rigSurface(THREE, parts, { spacing = 0.006 } = {}) {
  const out = { points: [], hard: [], part: [], side: [] };
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const cell = spacing * spacing;
  for (const id of RIG_PARTS) {
    parts[id].traverse((o) => {
      if (!o.isMesh) return;
      const position = o.geometry.getAttribute('position');
      const index = o.geometry.index;
      const hard = o.material.roughness < 0.6 && !o.material.transparent;
      const count = index ? index.count : position.count;
      for (let i = 0; i < count; i += 3) {
        const [ia, ib, ic] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
        a.fromBufferAttribute(position, ia).applyMatrix4(o.matrixWorld);
        b.fromBufferAttribute(position, ib).applyMatrix4(o.matrixWorld);
        c.fromBufferAttribute(position, ic).applyMatrix4(o.matrixWorld);
        const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
        const n = Math.max(1, Math.min(400, Math.round(area / cell)));
        // n points spread evenly over the triangle (a square-root lattice, the same every time).
        for (let k = 0; k < n; k += 1) {
          const [u, v] = n === 1 ? [1 / 3, 1 / 3] : [((k + 0.5) / n), ((k * 0.6180339887) % 1)];
          const r = Math.sqrt(u);
          const [wa, wb, wc] = n === 1 ? [1 / 3, 1 / 3, 1 / 3] : [1 - r, r * (1 - v), r * v];
          const p = [a.x * wa + b.x * wb + c.x * wc, a.y * wa + b.y * wb + c.y * wc, a.z * wa + b.z * wb + c.z * wc];
          out.points.push(p); out.hard.push(hard); out.part.push(id);
          out.side.push(id === 'legStraps' ? (p[0] < 0 ? -1 : 1) : 0);
        }
      }
    });
  }
  return out;
}

/** The surface points of rigSurface() where the rig is worn. */
export function rigSamples(surface, fit) {
  return { ...surface, points: surface.points.map((p, i) => fit.point(surface.part[i], p)) };
}
