/**
 * The 3D rig for equipamento.html, built from simple shapes like the 3-ring guide's drawings: a
 * jumper wearing a student rig, closed, as at the start of a gear check. Its shape and harness follow
 * the UPT Vector SE as seen in UPT's 3D configurator (a reference only: nothing of it is copied):
 * a container thin at the top and deep low down, ending just above the hips, its top edge rolled
 * over; on each side a padded yoke that rises out of that top, comes over the shoulder and down the
 * chest, where it widens into the chest pad; padded hip straps and leg cuffs; adjustable main lift
 * webs; the AAD's control unit in the middle of the top.
 *
 * Every piece is tagged with its part's id (parts.js) in userData.part, so the page can name it,
 * highlight it and frame it; each part's group also says where its label goes (userData.anchor)
 * and which way it faces (userData.normal). Flaps are groups that turn on a hinge (userData.flap)
 * to show what's under them. Positions follow the CBPq AFF guide's photos (pages 18 and 19):
 * cutaway handle on the right, reserve handle on the left, BOC throw-out at the bottom right, the
 * RSL on the right riser; under the pin cover flaps, the owner's photos of real rigs.
 *
 * Units are metres; y is up and the jumper faces +z, so the jumper's right is at -x.
 */
import * as THREE from './three.js';
import { RoundedBoxGeometry } from './three.js';

/** As on the Vector SE's screenshots: white fabric with grey binding, black webbing, an orange main handle, the RSL release yellow; the jumper in a slate jumpsuit. */
const COLOR = {
  suit: '#4f5d77', skin: '#cdd5de', boots: '#2a2f36', helmet: '#ef6a22', trim: '#0f1012', goggles: '#17191c', radio: '#1b1d21', antenna: '#111214',
  fabric: '#ecebe5', flap: '#c6c9cc', binding: '#5d626a', pad: '#ecebe5', tab: '#41474f', boc: '#2b2f35',
  web: '#1d1f23', harness: '#1d1f23', keeper: '#121316', metal: '#c9d0d8', housing: '#aab1ba', red: '#d7262b', loop: '#f2efe6', bridle: '#525b68',
  hackey: '#f07c22', release: '#f5b800', skyhook: '#cf2a2f', cable: '#f0c43a', aad: '#1b1e23', seal: '#c62828', lead: '#8d949d', dial: '#f4f6f8',
  aadBody: '#8b9095', screen: '#8c9d68', aadButton: '#e2ad45', altimeter: '#1a1c20', bezel: '#2c2f35', needle: '#121316',
};

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const vec = (p) => (p.isVector3 ? p.clone() : v(...p));

/** Each piece gets a material of its own, so one part can fade while the rest stays. (A 'shell' is glossy and seen from inside too, like the helmet.) */
function material(color, kind = 'fabric') {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: kind === 'metal' || kind === 'shell' ? 0.3 : kind === 'plastic' ? 0.45 : 0.85,
    metalness: kind === 'metal' ? 0.45 : 0,
    side: kind === 'band' || kind === 'shell' ? THREE.DoubleSide : THREE.FrontSide,
  });
}
const mesh = (geometry, color, kind) => new THREE.Mesh(geometry, material(color, kind));
const at = (object, [x, y, z]) => {
  object.position.set(x, y, z);
  return object;
};

/* ---------- The body ---------- */

/** The torso: a lathe profile (radius by height), squashed front to back by DEPTH. */
const TORSO = [[0.001, 0.86], [0.14, 0.865], [0.172, 0.9], [0.178, 0.96], [0.172, 1.04], [0.165, 1.1], [0.172, 1.19],
  [0.186, 1.28], [0.195, 1.36], [0.19, 1.42], [0.165, 1.465], [0.105, 1.495], [0.065, 1.505], [0.001, 1.51]];
const DEPTH = 0.62;

export function torsoRadius(y) {
  for (let i = 1; i < TORSO.length; i++) {
    const [r0, y0] = TORSO[i - 1];
    const [r1, y1] = TORSO[i];
    if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}
/** How far in front of the body's middle the torso's surface is at x and y (behind it: the same, negative). */
export function surfaceZ(x, y) {
  const r = torsoRadius(y);
  return DEPTH * Math.sqrt(Math.max(r * r - x * x, 0));
}
/** The torso's outward direction at a point, level (an ellipse's gradient), for straps lying around it. */
function bodyOutward(p) {
  const r = Math.max(torsoRadius(Math.min(Math.max(p.y, 0.87), 1.5)), 0.05);
  return v(p.x / (r * r), 0, p.z / (DEPTH * DEPTH * r * r));
}
/** The torso's outward direction at a point on it, up or down with its slope (for the shoulders). */
function torsoNormal(p) {
  const y = Math.min(Math.max(p.y, 0.88), 1.5);
  const e = 0.012;
  const slope = (torsoRadius(y + e) - torsoRadius(y - e)) / (2 * e);
  return v(p.x, -torsoRadius(y) * slope, p.z / (DEPTH * DEPTH)).normalize();
}
/**
 * The torso's surface in the plane at `x` (across), in the direction `a` from a point in the chest
 * (y 1.4, z 0): 0 is straight up, positive towards the front, negative towards the back.
 */
function torsoAt(x, a) {
  const [dy, dz] = [Math.cos(a), Math.sin(a)];
  const inside = (t) => x * x + ((t * dz) / DEPTH) ** 2 < torsoRadius(1.4 + t * dy) ** 2;
  let [lo, hi] = [0, 0.5];
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (inside(mid)) lo = mid;
    else hi = mid;
  }
  return v(x, 1.4 + lo * dy, lo * dz);
}

/** A rounded limb (or a metal rod, with kind 'metal') from a to b. */
function limb(a, b, radius, color, kind) {
  const [pa, pb] = [vec(a), vec(b)];
  const dir = pb.clone().sub(pa);
  const piece = mesh(new THREE.CapsuleGeometry(radius, dir.length(), 6, 18), color, kind);
  piece.position.copy(pa).add(pb).multiplyScalar(0.5);
  piece.quaternion.setFromUnitVectors(v(0, 1, 0), dir.normalize());
  return piece;
}

/** The left arm's joints (the right arm mirrors it), and the left thigh's, as limbs from-to with a radius. */
const ARM = { shoulder: [0.2, 1.415, 0], elbow: [0.302, 1.148, 0.02], wrist: [0.382, 0.905, 0.07] };
export const LIMBS = Object.freeze({
  neck: [[0, 1.48, -0.005], [0, 1.565, 0.005], 0.05],
  upperArm: [ARM.shoulder, ARM.elbow, 0.052],
  forearm: [ARM.elbow, ARM.wrist, 0.042],
  thigh: [[0.095, 0.93, 0], [0.11, 0.5, 0.012], 0.072],
  shin: [[0.11, 0.5, 0.012], [0.115, 0.09, 0], 0.052],
});

/** The head: a ball, the face towards +z. */
export const HEAD = Object.freeze({ center: [0, 1.66, 0.01], radius: 0.1 });

/** How far a point is inside the jumper (torso or limbs), in metres; 0 or less when it's outside. */
export function insideJumper(p) {
  const r = torsoRadius(p.y);
  const q = Math.hypot(p.x, p.z / DEPTH);
  let deepest = r > 0 ? (r - q) * (q > 1e-6 ? Math.hypot(p.x, p.z) / q : 1) : -1;
  for (const [name, [a, b, radius]] of Object.entries(LIMBS)) {
    for (const s of name === 'neck' ? [1] : [1, -1]) {
      const [pa, pb] = [v(a[0] * s, a[1], a[2]), v(b[0] * s, b[1], b[2])];
      const ab = pb.clone().sub(pa);
      const t = Math.min(Math.max(p.clone().sub(pa).dot(ab) / ab.lengthSq(), 0), 1);
      deepest = Math.max(deepest, radius - p.distanceTo(pa.addScaledVector(ab, t)));
    }
  }
  return deepest;
}

function buildJumper() {
  const jumper = new THREE.Group();
  jumper.name = 'jumper';
  const torso = mesh(new THREE.LatheGeometry(TORSO.map(([r, y]) => new THREE.Vector2(r, y)), 48), COLOR.suit);
  torso.scale.z = DEPTH;
  jumper.add(torso, limb(...LIMBS.neck, COLOR.suit));
  // The helmet and goggles are parts of their own (helmet(), goggles()).
  jumper.add(at(mesh(new THREE.SphereGeometry(HEAD.radius, 32, 20), COLOR.skin), HEAD.center));
  for (const s of [1, -1]) {
    const m = ([x, y, z]) => [x * s, y, z];
    for (const name of ['upperArm', 'forearm', 'thigh', 'shin']) {
      const [a, b, radius] = LIMBS[name];
      jumper.add(limb(m(a), m(b), radius, COLOR.suit));
    }
    const hand = at(mesh(new THREE.SphereGeometry(0.042, 20, 14), COLOR.skin), [0.398 * s, 0.855, 0.08]);
    hand.scale.set(0.75, 1.2, 0.6);
    jumper.add(hand);
    jumper.add(at(mesh(new RoundedBoxGeometry(0.095, 0.07, 0.24, 3, 0.03), COLOR.boots), [0.115 * s, 0.035, 0.045]));
  }
  return jumper;
}

/* ---------- Shapes for the rig ---------- */

/** A value given once, or once for each point a curve goes through: its value at u (0 to 1) along the curve. */
function perPoint(curve, values, u) {
  if (!Array.isArray(values)) return values;
  const k = curve.getUtoTmapping(u) * (values.length - 1);
  const i = Math.min(Math.floor(k), values.length - 2);
  const [a, b] = [values[i], values[i + 1]];
  return a.isVector3 ? a.clone().lerp(b, k - i) : a + (b - a) * (k - i);
}
/** The way out at u along a curve: from a function of the point, or given for each point the curve goes through. */
const outwardAt = (curve, outward, u, p) => (typeof outward === 'function' ? outward(p) : perPoint(curve, outward, u)).clone();

/**
 * A strap: a flat band `width` wide and `thickness` thick along a smooth curve through `points`,
 * its flat side facing `outward` (a function of the point, for example away from the body, or one
 * direction for each point), or, for a band wrapped around a bar, its width always along `across`
 * (the bar's direction).
 */
function band(points, { width, thickness = 0.004, outward, across, closed = false, samples = 40 }) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec), closed, 'centripetal');
  const count = closed ? samples : samples + 1;
  const frames = [];
  for (let i = 0; i < count; i++) {
    const u = i / samples;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    if (across) {
      const w = across.clone().addScaledVector(t, -across.dot(t)).normalize();
      frames.push({ p, w, o: new THREE.Vector3().crossVectors(w, t).normalize() });
      continue;
    }
    const o = outwardAt(curve, outward, u, p);
    o.addScaledVector(t, -o.dot(t)).normalize();
    frames.push({ p, o, w: new THREE.Vector3().crossVectors(t, o).normalize() });
  }
  const [hw, ht] = [width / 2, thickness / 2];
  // The four sides: their normal, then two corners, in (across, out) units.
  const sides = [[[0, 1], [-1, 1], [1, 1]], [[0, -1], [1, -1], [-1, -1]], [[1, 0], [1, 1], [1, -1]], [[-1, 0], [-1, -1], [-1, 1]]];
  const position = [];
  const normal = [];
  const index = [];
  for (const [[nw, no], a, b] of sides) {
    const start = position.length / 3;
    for (const { p, o, w } of frames) {
      const n = w.clone().multiplyScalar(nw).addScaledVector(o, no);
      for (const [sw, so] of [a, b]) {
        const c = p.clone().addScaledVector(w, sw * hw).addScaledVector(o, so * ht);
        position.push(c.x, c.y, c.z);
        normal.push(n.x, n.y, n.z);
      }
    }
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const j = (i + 1) % count;
      const [a0, b0, a1, b1] = [start + 2 * i, start + 2 * i + 1, start + 2 * j, start + 2 * j + 1];
      index.push(a0, b0, a1, b0, b1, a1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}
const strap = (points, color, options) => mesh(band(points, options), color, 'band');

/**
 * A pad: like a strap, but thicker, with a rounded cross-section, closed ends and binding along both
 * edges. Its width, thickness and curl (how far back its edges bend, to wrap round the body) can be
 * given once or for each point, and `outward` as for a strap. (Drawn from both sides, so the
 * shading is right whichever way its faces wind.)
 */
function padded(points, color, { width, thickness, outward, curl = 0, closed = false, samples = 48, edges = true }) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec), closed, 'centripetal');
  const count = closed ? samples : samples + 1;
  const steps = 4; // per rounded corner
  const flat = 6; // across each broad face, so it can bend with the curl
  const m = 4 * (steps + 1) + 2 * (flat - 1);
  const position = [];
  const rims = [[], []]; // where the binding runs, along both long edges
  let rim = Infinity;
  for (let i = 0; i < count; i++) {
    const u = i / samples;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const o = outwardAt(curve, outward, u, p);
    o.addScaledVector(t, -o.dot(t)).normalize();
    const w = new THREE.Vector3().crossVectors(t, o).normalize();
    const [hw, ht, c] = [perPoint(curve, width, u) / 2, perPoint(curve, thickness, u) / 2, perPoint(curve, curl, u)];
    const r = ht * 0.95;
    rim = Math.min(rim, r * 0.62);
    const back = (a) => c * (a / hw) ** 2;
    const add = (a, b) => position.push(...p.clone().addScaledVector(w, a).addScaledVector(o, b - back(a)).toArray());
    // Round the cross-section: each rounded corner, then the broad face after it (outer face, then inner).
    for (const [cx, cy, start, face] of [[hw - r, ht - r, 0, 1], [-(hw - r), ht - r, Math.PI / 2, 0], [-(hw - r), -(ht - r), Math.PI, -1], [hw - r, -(ht - r), 1.5 * Math.PI, 0]]) {
      for (let k = 0; k <= steps; k++) {
        const angle = start + (k / steps) * (Math.PI / 2);
        add(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
      }
      for (let j = 1; face && j < flat; j++) add(face * (hw - r) * (1 - (2 * j) / flat), face * ht);
    }
    for (const [k, side] of [[0, 1], [1, -1]]) {
      const a = side * (hw - r * 0.35);
      rims[k].push(p.clone().addScaledVector(w, a).addScaledVector(o, -back(a)));
    }
  }
  const index = [];
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const i2 = (i + 1) % count;
    for (let j = 0; j < m; j++) {
      const j2 = (j + 1) % m;
      index.push(i * m + j, i2 * m + j, i * m + j2, i * m + j2, i2 * m + j, i2 * m + j2);
    }
  }
  if (!closed) {
    for (const [ends, u] of [[0, 0], [count - 1, 1]]) {
      const center = position.length / 3;
      position.push(...curve.getPointAt(u).toArray());
      for (let j = 0; j < m; j++) index.push(center, ends * m + j, ends * m + ((j + 1) % m));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const pad = mesh(geometry, color, 'band');
  if (!edges) return pad;
  const group = new THREE.Group();
  group.add(pad, ...rims.map((points) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed, 'centripetal'), samples, rim, 8, closed), COLOR.binding)));
  return group;
}

/** A round cord or cable along a smooth curve. */
function cord(points, radius, color, kind) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec), false, 'centripetal');
  return mesh(new THREE.TubeGeometry(curve, 48, radius, 10, false), color, kind);
}

/** The metal fitting at the end of a cable housing: a short closed sleeve from `end` back along the housing towards `next`. */
function housingEnd(end, next, radius = 0.0039) {
  const along = vec(next).sub(vec(end)).normalize();
  const fitting = mesh(new THREE.CylinderGeometry(radius, radius, 0.009, 20), COLOR.metal, 'metal');
  fitting.quaternion.setFromUnitVectors(v(0, 1, 0), along);
  fitting.position.copy(vec(end)).addScaledVector(along, 0.0042);
  return fitting;
}

/**
 * A part: pieces grouped and tagged with its id, with where its label goes and which way it faces,
 * and, for a small part with details to read, how close the view comes when it's chosen (`distance`, metres).
 */
function part(id, pieces, { anchor, normal, distance }) {
  const group = new THREE.Group();
  group.name = id;
  group.userData = { part: id, anchor: vec(anchor), normal: vec(normal).normalize() };
  if (distance) group.userData.distance = distance;
  for (const piece of pieces) {
    piece.traverse((o) => {
      o.userData.part = id;
    });
    group.add(piece);
  }
  return group;
}

/* ---------- Rails: laying things along a curved pad ---------- */

/**
 * The outer face of a pad, as a rail to lay things along, from its last point back to its first,
 * `lift` metres off it. `frameAt(d)` gives, d metres along it, the point (p), the way along (t),
 * the way out of the pad (n) and across (x = t × n); past either end it carries on straight.
 * `at(d, out, across)` is a point near it, `find(f, value)` where along it f(point) is value.
 */
function rail(rows, lift) {
  const back = [...rows].reverse();
  const curve = new THREE.CatmullRomCurve3(back.map(({ p, o, t }) => p.clone().addScaledVector(o, t / 2 + lift)), false, 'centripetal');
  const outs = back.map(({ o }) => o);
  const length = curve.getLength();
  const frameAt = (d) => {
    const u = Math.min(Math.max(d / length, 0), 1);
    const t = curve.getTangentAt(u);
    const p = curve.getPointAt(u).addScaledVector(t, d - u * length);
    const n = perPoint(curve, outs, u);
    n.addScaledVector(t, -n.dot(t)).normalize();
    return { p, t, n, x: new THREE.Vector3().crossVectors(t, n) };
  };
  const at = (d, out = 0, across = 0) => {
    const f = frameAt(d);
    return f.p.addScaledVector(f.n, out).addScaledVector(f.x, across);
  };
  const find = (f, value, lo = 0, hi = length) => {
    const rising = f(frameAt(hi).p) > f(frameAt(lo).p);
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (f(frameAt(mid).p) < value === rising) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  return { length, frameAt, at, find };
}

/**
 * A point given in a frame of its own (y up along a rail, z out of the pad, x across), on the rail
 * with the frame's origin d0 along it, and the rail's frame there. Below `straight` (in that y) it
 * carries on straight, as metal does where the pad swells.
 */
function onRail(face, d0, [x, y, z], straight = -Infinity) {
  const f = face.frameAt(d0 + Math.max(y, straight));
  return { p: f.p.clone().addScaledVector(f.t, Math.min(y - straight, 0)).addScaledVector(f.x, x).addScaledVector(f.n, z), f };
}

/**
 * Pieces built in a frame of their own, laid along the rail as onRail lays a point: they bend with
 * it, as a riser does over a shoulder (but carry on straight below `straight`).
 */
function layAlong(pieces, face, d0, straight) {
  const n = new THREE.Vector3();
  for (const piece of pieces) {
    piece.updateMatrix();
    const geometry = piece.geometry;
    geometry.applyMatrix4(piece.matrix);
    piece.position.set(0, 0, 0);
    piece.rotation.set(0, 0, 0);
    piece.scale.set(1, 1, 1);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      const { p, f } = onRail(face, d0, [position.getX(i), position.getY(i), position.getZ(i)], straight);
      if (normal) {
        n.copy(f.x).multiplyScalar(normal.getX(i)).addScaledVector(f.t, normal.getY(i)).addScaledVector(f.n, normal.getZ(i)).normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
      }
      position.setXYZ(i, p.x, p.y, p.z);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  return pieces;
}

/* ---------- The 3-ring releases, as on the 3-ring guide's drawings (the large ring as on the Vector SE) ---------- */

/** The 3-ring guide's drawing units (scripts/draw-tres-argolas.mjs), in metres: its large ring, radius 42, is 19 mm here. */
const U = 0.019 / 42;
/** A point given in drawing units: up from the large ring's centre, out from the riser's back (the body side), across. */
const du = (up, out, across = 0) => [across * U, up * U, out * U];
/** Below this the 3-ring release is laid straight: the large ring's lower part, where the chest pad swells under it. */
const STRAIGHT = -60 * U;

/**
 * One 3-ring release at the top of a main lift web, in its own frame (origin at the large ring's
 * centre, y up, z out from the body), with the guide's geometry: heights and widths from its front
 * view, depths from its side view. The large ring stands on the main lift web, which wraps its
 * bottom bar and goes on up behind it; the riser comes down behind its top bar and its end comes
 * through the opening, wrapped around the middle ring, which lies folded up over that bar; the small
 * ring's tab comes through the middle ring and the small ring lies folded up over the middle ring's
 * top bar; the white loop comes out from under a stitched panel on the riser, over the small ring's
 * top bar and into the riser's grommet. Nothing is linked metal to metal. The riser goes up to
 * `riserTop`. Returns the pieces by part.
 */
function threeRingRelease({ riserTop = 220 } = {}) {
  const outFromBody = () => v(0, 0, 1);
  const alongBars = v(1, 0, 0); // bands bent around a ring's bar keep their width along it
  const curve = (points) => points.map(([up, out]) => du(up, out));

  // The large ring, as on the Vector SE: a broad, flat ring, narrow at its round top and flaring down to
  // its round bottom corners, with a round opening (the riser's end comes through it) and, below the
  // crossbar under it, a slot, through which the main lift web wraps its bottom bar. Its edges are
  // rounded (the bevel adds 1.6 round each outline below) and its top leans out a little.
  const BEVEL = 1.6;
  const smooth = (right, n) => {
    const all = [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
    return new THREE.CatmullRomCurve3(all.map(([x, y]) => v(x * U, y * U, 0)), true, 'centripetal').getSpacedPoints(n).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y));
  };
  // The outline's right half, from the top down. As on the Vector SE, it is about twice as wide and tall
  // as the middle ring, and as broad all round the opening as over its top.
  const shape = new THREE.Shape(smooth([[0, 45.4], [13.5, 44.2], [24, 40], [32, 33], [38.5, 21.5], [42.5, 4], [46.5, -15.5], [51.5, -34.5], [57, -52.4],
    [60.9, -67], [62.9, -79], [61, -89.4], [54.2, -95.1], [0, -96.4]], 160));
  // The opening: a perfect circle (the owner's correction), its top just under the ring's top bar.
  const opening = Array.from({ length: 120 }, (_, i) => new THREE.Vector2(34 * U * Math.cos((i * Math.PI) / 60), (0.6 + 34 * Math.sin((i * Math.PI) / 60)) * U));
  const slot = outline(107.2, 21.2, 6.6, 6).map(([x, s]) => new THREE.Vector2(x * U, (s - 68.1) * U));
  shape.holes.push(new THREE.Path(opening), new THREE.Path(slot));
  const plate = new THREE.ExtrudeGeometry(shape, { depth: 4.4 * U, bevelEnabled: true, bevelThickness: 1.8 * U, bevelSize: BEVEL * U, bevelSegments: 4 });
  plate.translate(0, 0, -2.2 * U);
  const large = at(mesh(plate, COLOR.metal, 'metal'), du(0, 10));
  large.rotation.x = Math.atan(0.0943);

  // The main lift web's top: round the front of the large ring's bottom bar and back through the slot;
  // behind the ring it goes on up under the riser (as on the Vector SE, where it shows through the opening).
  const fold = strap(curve([[-116, -4], [-106, 3], [-100, 12], [-95, 17.5], [-87, 18.5], [-79, 18], [-74, 15], [-70, 10], [-66, 5], [-62.5, 1]]), COLOR.web,
    { width: 97 * U, thickness: 7 * U, across: alongBars });
  const behind = padded(curve([[-79, -1.5], [-60, -3], [-20, -3], [20, -3], [66, -3]]), COLOR.web,
    { width: [100, 96, 76, 68, 60].map((w) => w * U), thickness: 7 * U, outward: outFromBody, samples: 24, edges: false });

  // The riser: full width down to its taper, then its end tab behind the large ring's top bar, through
  // the opening and around the middle ring's bottom bar.
  const riser = strap(curve([[riserTop, 4], [(riserTop + 60) / 2, 4], [60, 4]]), COLOR.web,
    { width: 60 * U, thickness: 8 * U, outward: outFromBody, samples: Math.max(40, Math.round((riserTop - 60) / 5)) });
  const tab = strap(curve([[62, 4], [48, 4], [34, 5], [24, 10], [20.5, 20], [20, 27.3], [22.3, 33], [28, 35.3], [33.7, 33], [36, 27.3], [35.7, 23.3]]),
    COLOR.tab, { width: 28 * U, thickness: 7 * U, across: alongBars });
  const panel = at(mesh(new RoundedBoxGeometry(50 * U, 52 * U, 3 * U, 2, 1.5 * U), COLOR.tab), du(192, 9.5));

  // The middle and small rings, each folded up and resting on the bar below it.
  const ringAt = (center, radius, tube, lean) => {
    const piece = at(mesh(new THREE.TorusGeometry(radius * U, tube * U, 12, 48), COLOR.metal, 'metal'), du(...center));
    piece.rotation.x = -lean;
    return piece;
  };
  const middle = ringAt([56, 19.4], 28, 3.5, 0.276);
  const small = ringAt([90, 16.15], 17, 2.75, 0.307);
  // The small ring's tab: from its bartack on the riser, through the middle ring, around the small ring's bottom bar.
  const smallTab = strap(curve([[52, 8], [58, 13], [65, 17.5], [68.25, 21.55], [69.6, 24.9], [73, 26.3], [76.4, 24.9], [77.75, 21.55]]),
    COLOR.tab, { width: 15 * U, thickness: 4 * U, across: alongBars });
  // The grommet on the riser, and the loop: two strands over the small ring's top bar and into it.
  const grommet = at(mesh(new THREE.TorusGeometry(4.8 * U, 1.6 * U, 10, 24), COLOR.metal, 'metal'), du(96, 8.6));
  const strands = [-1, 1].map((side) => cord([[side * 5.5, 170, 10.5], [side * 4.5, 150, 12.6], [side * 3.2, 128, 15.4], [side * 1.6, 107, 16.6], [side * 1, 99, 14.5], [side * 0.6, 96, 10.5], [side * 0.6, 96, 5]]
    .map(([across, up, out]) => du(up, out, across)), 1.5 * U, COLOR.loop));

  return { rings: [large, middle, small, grommet, ...strands], riser: [riser, tab, panel, smallTab], fold: [fold, behind] };
}

/* ---------- The container ---------- */

/*
 * The container, measured on the UPT Vector SE's screenshots (back and side views): one container,
 * the reserve in its top part and the main in its bottom part, with no line between them on the
 * outside. Seen from behind it is a little narrower at the top and has round bottom corners; seen
 * from the side it is thin at the top, where its back rolls over to its face against the jumper's
 * back, and deepest about four-fifths of the way down, rounding off at the bottom, which sits just
 * above the hips.
 */
const REF_TOP = 1.505; // the height of y 100 on the back-view screenshot (see ref)
const EDGE = 1.492; // the back's top edge, where it rolls over
const TOP = 1.524; // the top of the container, at its face against the jumper's back
const BOTTOM = 0.995;
/** The container's face against the jumper's back, at a height: it follows the back's curve, but stands off the neck. */
const backZ = (y) => Math.min(-surfaceZ(0, y) + 0.003, -0.1);
const down = (y) => Math.min(Math.max((EDGE - y) / (EDGE - BOTTOM), 0), 1); // 0 at the top edge, 1 at the bottom
/** How far in from the straight sides a round corner of radius r is, h above where it starts. */
const roundIn = (r, h) => r - Math.sqrt(Math.max(r * r - (r - h) ** 2, 0));

/**
 * The container's depth (out from the jumper's back) at a height: as on the Vector SE's side view,
 * growing almost evenly from the top to its deepest a little above the bottom; over the top edge it
 * rolls round to the face against the jumper's back.
 */
export function depthAt(y) {
  if (y > EDGE) {
    const u = (y - EDGE) / (TOP - EDGE);
    return Math.max(depthAt(EDGE) * Math.sqrt(Math.max(1 - u * u, 0)), 0.006);
  }
  const body = 0.175 - 0.13 * Math.max((y - 1.1) / (EDGE - 1.1), 0) ** 1.3;
  const h = y - BOTTOM;
  return h < 0.075 ? body - roundIn(0.075, h) : body;
}
/** The container's width at a height: as on the back view, widening quickly below the top, then hardly at all. */
export function widthAt(y) {
  const t = down(y);
  const body = 0.3 + 0.045 * (1 - (1 - Math.min(t / 0.3, 1)) ** 2) + 0.025 * Math.min(t / 0.85, 1);
  const h = y - BOTTOM;
  return h < 0.065 ? body - 2 * roundIn(0.065, h) : body;
}

/**
 * Points measured in pixels on the Vector SE's back view (848 px wide, its middle at x 407.5; the back
 * runs from y 100 near its top to y 1045 at the bottom), as metres on our back: across, each in
 * proportion to the back's width at its height (WIDE_PX, measured on the same screenshot, row by row,
 * so the screenshot's perspective doesn't matter). The screenshot looks at the back, so its right is
 * the jumper's right (-x).
 */
const WIDE_PX = [[100, 538], [130, 544], [150, 548], [200, 564], [250, 594], [300, 605], [350, 619], [400, 630], [450, 635], [500, 639],
  [550, 641], [600, 644], [650, 648], [700, 654], [750, 660], [800, 668], [850, 677], [900, 681], [950, 665], [1000, 610], [1050, 531]];
const widePx = (py) => {
  const i = Math.min(Math.max(WIDE_PX.findIndex(([y]) => y > py), 1), WIDE_PX.length - 1);
  const [[y0, w0], [y1, w1]] = [WIDE_PX[i - 1], WIDE_PX[i]];
  return w0 + ((w1 - w0) * (py - y0)) / (y1 - y0);
};
const refY = (py) => REF_TOP - ((py - 100) * (REF_TOP - BOTTOM)) / 945;
/** Metres across per pixel, at a height of the screenshot. */
const refX = (py) => widthAt(refY(py)) / widePx(py);
const ref = ([px, py]) => [-(px - 407.5) * refX(py), refY(py)];
const cornerAt = (y) => Math.min(0.05, depthAt(y) / 2 - 0.002, widthAt(y) / 2 - 0.002);

/** Where the container's outer surface is (its z: out is -z) at a point of its back. */
export function containerSurface(x, y) {
  const [w, d, r] = [widthAt(y), depthAt(y), cornerAt(y)];
  const ax = Math.min(Math.abs(x), w / 2 - 0.001);
  const s = ax <= w / 2 - r ? d : d - r + Math.sqrt(Math.max(r * r - (ax - (w / 2 - r)) ** 2, 0));
  return backZ(y) - s;
}
/** A point `lift` metres out from the container's back at (x, y), and the way out there. */
function onBack(x, y, lift = 0) {
  const e = 0.002;
  const n = v((containerSurface(x + e, y) - containerSurface(x - e, y)) / (2 * e), (containerSurface(x, y + e) - containerSurface(x, y - e)) / (2 * e), -1).normalize();
  return { point: v(x, y, containerSurface(x, y)).addScaledVector(n, lift), normal: n };
}
const backOut = (p) => onBack(p.x, p.y).normal;

/** A rounded rectangle's outline: [x across, s out from the back], for the container's cross-sections. */
function outline(width, depth, r, perCorner = 7) {
  const corners = [[width / 2 - r, r, -Math.PI / 2], [width / 2 - r, depth - r, 0], [-width / 2 + r, depth - r, Math.PI / 2], [-width / 2 + r, r, Math.PI]];
  const points = [];
  for (const [cx, cs, start] of corners) {
    for (let k = 0; k <= perCorner; k++) {
      const a = start + (k / perCorner) * (Math.PI / 2);
      points.push([cx + r * Math.cos(a), cs + r * Math.sin(a)]);
    }
  }
  return points;
}

/** The container's shell through its cross-sections, closed at both ends. */
function containerShell() {
  const roll = [1, 0.985, 0.94, 0.86, 0.75, 0.6, 0.42, 0.22, 0].map((u) => EDGE + u * (TOP - EDGE));
  const ys = [...roll, 1.484, 1.475, 1.462, 1.445, 1.425, 1.4, 1.37, 1.335, 1.3, 1.265, 1.23, 1.19, 1.15, 1.12, 1.095, 1.072, 1.055, 1.04, 1.027, 1.016, 1.008, 1.002, 0.998, BOTTOM];
  const rings = ys.map((y) => outline(widthAt(y), depthAt(y), cornerAt(y)).map(([x, s]) => [x, y, backZ(y) - s]));
  const n = rings[0].length;
  const position = rings.flat(2);
  const faces = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [i * n + j, i * n + ((j + 1) % n), (i + 1) * n + j, (i + 1) * n + ((j + 1) % n)];
      faces.push(a, c, b, b, c, d);
    }
  }
  const cap = (k, lift) => {
    const center = position.length / 3;
    position.push(0, ys[k] + lift, rings[k].reduce((sum, p) => sum + p[2], 0) / n);
    for (let j = 0; j < n; j++) {
      const [a, b] = [k * n + j, k * n + ((j + 1) % n)];
      faces.push(...(lift > 0 ? [center, b, a] : [center, a, b]));
    }
  };
  cap(0, 0.001);
  cap(rings.length - 1, -0.006);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** A binding tape lying on the container's back, through points [x, y] of the back view (kept off its round side edges). */
const binding = (points, lift = 0.0016, width = 0.011, samples = 40) => strap(points.map(([x, y]) => {
  const edge = widthAt(y) / 2 - cornerAt(y) * 0.55;
  return onBack(Math.max(Math.min(x, edge), -edge), y, lift).point;
}), COLOR.binding, { width, thickness: 0.003, outward: backOut, samples });

/**
 * The pin cover flaps, measured on the Vector SE's back: the reserve's a long tongue from the top
 * (narrowing as it goes down, with a clear window over the pin), the main's narrow at the top and
 * wider below. Each lies `lift` metres off the back, clear of the pin and loop, hinged at its top
 * edge, or at its bottom edge if it `opensDown` (the main's, which you pull down to check the pin).
 */
export const FLAPS = Object.freeze({
  reservePinFlap: { top: refY(135), bottom: refY(470), wTop: 247 * refX(135), wBottom: 135 * refX(470), lift: 0.012, window: refY(385) },
  mainPinFlap: { top: refY(755), bottom: refY(960), wTop: 130 * refX(755), wBottom: 200 * refX(960), lift: 0.014, pin: refY(857), opensDown: true },
});
const flapHalfWidth = (f, y) => (f.wTop + ((f.wBottom - f.wTop) * (f.top - y)) / (f.top - f.bottom)) / 2;

/**
 * A patch lying over the back, `lift` metres off it, through rows (y, top to bottom) of points across
 * it (x); cells for which `open(row, column)` is true are left out.
 */
function backPatch(ys, across, lift, open = () => false) {
  const n = across(ys[0]).length;
  const position = [];
  const index = [];
  for (const y of ys) for (const x of across(y)) position.push(...onBack(x, y, lift).point.toArray());
  for (let i = 0; i < ys.length - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      if (open(i, j)) continue;
      const [a, b, c, d] = [i * n + j, i * n + j + 1, (i + 1) * n + j, (i + 1) * n + j + 1];
      index.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A flap: a patch of fabric lying over the back, its binding around its edges (along its top too, with
 * `boundTop`), hinged at its top. The reserve's has a clear window over the pin, so an instructor can
 * check the pin and the seal without opening it.
 */
function coverFlap(f, { color = COLOR.fabric, boundTop = false } = {}) {
  const win = f.window && { y: f.window + 0.008, hw: 0.023, hh: 0.026 };
  const spread = (from, to, n) => Array.from({ length: n }, (_, k) => from + ((to - from) * k) / n);
  // Rows down the flap and points across each, with the window's edges among them, so it can be left open.
  const ys = [...spread(f.top, f.bottom, 14), f.bottom, ...(win ? [win.y + win.hh, win.y - win.hh] : [])].sort((a, b) => b - a)
    .filter((y, i, all) => i === 0 || all[i - 1] - y > 1e-4);
  const across = (y) => {
    const hw = flapHalfWidth(f, y);
    return win ? [...spread(-hw, -win.hw, 3), ...spread(-win.hw, win.hw, 4), ...spread(win.hw, hw, 3), hw] : [...spread(-hw, hw, 8), hw];
  };
  const inWindow = (i, j) => Boolean(win) && j >= 3 && j < 7 && ys[i] <= win.y + win.hh + 1e-6 && ys[i + 1] >= win.y - win.hh - 1e-6;
  const pieces = [mesh(backPatch(ys, across, f.lift, inWindow), color, 'band')];
  const edge = (fromY, toY, side) => [fromY, (fromY + toY) / 2, toY].map((y) => [side * (flapHalfWidth(f, y) - 0.004), y]);
  pieces.push(binding(edge(f.top, f.bottom, -1), f.lift + 0.002), binding(edge(f.top, f.bottom, 1), f.lift + 0.002));
  pieces.push(binding([-1, 0, 1].map((k) => [k * (flapHalfWidth(f, f.bottom) - 0.004), f.bottom + 0.004]), f.lift + 0.002));
  if (boundTop) pieces.push(binding([-1, 0, 1].map((k) => [k * (flapHalfWidth(f, f.top) - 0.001), f.top - 0.003]), f.lift + 0.002));
  if (win) {
    // The window: a clear pane, with binding round it. It lets you see, and point at, what's under it.
    const glass = new THREE.Mesh(backPatch(spread(win.y + win.hh, win.y - win.hh, 4).concat(win.y - win.hh), () => spread(-win.hw, win.hw, 4).concat(win.hw), f.lift),
      new THREE.MeshStandardMaterial({ color: '#e8f0f6', roughness: 0.12, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    glass.raycast = () => {};
    const [w, top, bottom, t] = [win.hw + 0.0035, win.y + win.hh + 0.0035, win.y - win.hh - 0.0035, 0.0035];
    const side = (a, b) => binding([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], f.lift + 0.002, 0.007);
    pieces.push(glass, side([-w - t, top], [w + t, top]), side([w, top], [w, bottom]), side([w + t, bottom], [-w - t, bottom]), side([-w, bottom], [-w, top]));
  }
  // The flap turns on its hinged edge: its pieces are placed relative to the hinge.
  const hinge = onBack(0, f.opensDown ? f.bottom : f.top, f.lift).point;
  for (const piece of pieces) piece.geometry.translate(-hinge.x, -hinge.y, -hinge.z);
  return { pieces, hinge };
}

/** A frame on the container's back at a height (x = 0): its -z points out of the back, its y up along it. */
function onFace(y) {
  const { point, normal } = onBack(0, y);
  const frame = new THREE.Group();
  frame.position.copy(point);
  frame.rotation.x = Math.atan2(normal.y, -normal.z);
  frame.updateMatrix();
  return frame;
}
/** A point given in a frame's own coordinates, in the rig's. */
const inFrame = (frame, point) => v(...point).applyMatrix4(frame.matrix);

/** A grommet on the back (in a face frame), or `lift` off it on a flap: a flat metal ring round the hole a closing loop comes out of. */
function grommet(outer, inner, lift = 0) {
  const ring = at(mesh(new THREE.TorusGeometry((outer + inner) / 2, (outer - inner) / 2, 10, 36), COLOR.metal, 'metal'), [0, 0, -0.0006 - lift]);
  ring.scale.z = 0.3;
  return ring;
}
/** A closing loop standing out of its grommet (in a face frame), across `along` ('x' or 'y'): the pin goes through it the other way. */
function closingLoop(along, at0, half, height, radius) {
  const arch = [[-1, 0.0012], [-0.9, -height * 0.55], [0, -height], [0.9, -height * 0.55], [1, 0.0012]];
  return cord(arch.map(([k, z]) => (along === 'x' ? [at0[0] + k * half, at0[1], z] : [at0[0], at0[1] + k * half, z])), radius, COLOR.loop);
}

/** Pieces placed together in a frame (a group with the frame's position and turn). */
function placed(frame, pieces) {
  const group = new THREE.Group();
  group.position.copy(frame.position);
  group.rotation.copy(frame.rotation);
  group.add(...pieces);
  return group;
}

/* ---------- The harness ---------- */

/**
 * A yoke's middle line for the left side (s 1) or the right (s -1): up inside the back of the
 * container, out of its top and round over the shoulder, then down the chest, where it widens into
 * the chest pad, to just above the chest strap. Each row: the point, the way out of the pad there,
 * and the pad's width, thickness and curl. On the Vector SE's back view the yokes are the container's
 * top corners: X and the width are measured there.
 */
function yokeLine(s) {
  const X = 0.111;
  const T = 0.032;
  const rows = [];
  const push = (p, o, w = 0.076, t = T, c = 0.003) => rows.push({ p: v(p.x * s, p.y, p.z), o: v(o.x * s, o.y, o.z).normalize(), w, t, c });
  // Up inside the back of the container: the riser cover's outer face just under the container's back,
  // then flush with it near the top edge, so the yoke goes on up from the back as on the Vector SE.
  const STACK = 0.028; // from the pad's middle to the riser cover's outer face
  for (const [y, lift] of [[1.4, -0.004], [1.42, -0.004], [1.44, -0.002], [1.46, 0], [1.476, 0.0008], [EDGE - 0.004, 0.0012]]) {
    const { point, normal } = onBack(X, y, lift);
    push(point.addScaledVector(normal, -STACK), normal);
  }
  // Out of the top, round over to the shoulder (points of the cover's outer face, and the way out there).
  for (const [y, z, o] of [[1.512, -0.133, [0.05, 0.649, -0.759]], [1.53, -0.115, [0.1, 0.796, -0.597]], [1.545, -0.088, [0.17, 0.92, -0.35]], [1.553, -0.055, [0.24, 0.97, -0.08]], [1.551, -0.022, [0.27, 0.95, 0.15]]]) {
    const out = v(...o).normalize();
    push(v(X, y, z).addScaledVector(v(0, out.y, out.z), -STACK), out);
  }
  // Lying on the shoulder and down the front of it (the 3-ring release goes on this part).
  for (const a of [0.08, 0.42, 0.76, 1.06, 1.3, 1.48]) {
    const p = torsoAt(X, a);
    const n = torsoNormal(p);
    push(p.addScaledVector(n, T / 2 + 0.004), n);
  }
  // The chest pad, a sleeve round the main lift web: thicker than the yoke, its top edge just under the large ring.
  for (const [x, y, w, t, c] of [[0.1115, 1.399, 0.086, 0.035, 0.005], [0.1115, 1.388, 0.102, 0.039, 0.008], [0.1135, 1.374, 0.112, 0.04, 0.009], [0.116, 1.355, 0.112, 0.04, 0.009],
    [0.117, 1.337, 0.11, 0.04, 0.009], [0.117, 1.323, 0.086, 0.036, 0.006]]) {
    const p = v(x, y, surfaceZ(x, y));
    const n = torsoNormal(p);
    push(p.addScaledVector(n, t / 2 + 0.002), n, w, t, c);
  }
  return rows;
}

/* ---------- The altimeter ---------- */

/**
 * The altimeter's dial, drawn on a canvas like the analog altimeters in the owner's pictures: thousands
 * of feet, 0 to 11 clockwise from the top, a tick every 200 ft, a red sector up to 2,500 ft and a yellow
 * one up to 3,500 ft. Only where there is a canvas (the browser): in the tests the face is plain.
 */
function dialTexture() {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const c = size / 2;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  const angle = (k) => (k * Math.PI) / 6 - Math.PI / 2; // k thousand feet
  const polar = (k, r) => [c + c * r * Math.cos(angle(k)), c + c * r * Math.sin(angle(k))];
  g.fillStyle = '#f4f3ec';
  g.fillRect(0, 0, size, size);
  for (const [from, to, color] of [[0, 2.5, '#ef4a2b'], [2.5, 3.5, '#f7cf22']]) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(c, c);
    g.arc(c, c, c * 0.7, angle(from), angle(to));
    g.closePath();
    g.fill();
  }
  g.strokeStyle = g.fillStyle = '#141518';
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    g.lineWidth = size * (major ? 0.017 : 0.008);
    g.beginPath();
    g.moveTo(...polar(i / 5, major ? 0.57 : 0.635));
    g.lineTo(...polar(i / 5, 0.7));
    g.stroke();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${size * 0.105}px "Helvetica Neue", Arial, sans-serif`;
  for (let k = 0; k < 12; k++) {
    const [x, y] = polar(k, 0.84);
    g.fillText(String(k), x, y + size * 0.005);
  }
  g.font = `bold ${size * 0.04}px "Helvetica Neue", Arial, sans-serif`;
  g.fillText('×1000 ft', c * 0.66, c);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** An octagon: a square `half` from its middle to each side, with its corners cut `cut` back. */
function octagon(half, cut) {
  return new THREE.Shape([[cut - half, half], [half - cut, half], [half, half - cut], [half, cut - half], [half - cut, -half], [cut - half, -half], [-half, cut - half], [-half, half - cut]]
    .map(([x, y]) => new THREE.Vector2(x, y)));
}

/**
 * The altimeter on the left wrist, like the analog ones in the owner's pictures: an octagonal black case
 * with a screw at each corner, the dial under its bezel, the needle on 0 (on the ground), the knob that
 * zeroes it, and a black strap round the wrist through the case's sides. As it's worn to be read with
 * the arm up in freefall, its 0 points to the hand, so on the standing jumper the dial is upside down.
 * Built round the forearm's axis: x is the dial's 3 o'clock, y its 12 (along the arm, to the hand) and
 * z out of the back of the wrist.
 */
function wristAltimeter() {
  const [elbow, wrist, radius] = [v(...LIMBS.forearm[0]), v(...LIMBS.forearm[1]), LIMBS.forearm[2]];
  const along = wrist.clone().sub(elbow).normalize();
  const back = v(0.93, 0.31, -0.05);
  const out = back.addScaledVector(along, -back.dot(along)).normalize();
  const group = new THREE.Group();
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(along, out), along, out));
  group.position.copy(wrist).addScaledVector(along, -0.05);

  // The strap: out of the case's sides, down to the arm and round it (across the top it runs inside the case).
  const rs = radius + 0.0023;
  const ring = (deg) => [rs * Math.sin((deg * Math.PI) / 180), rs * Math.cos((deg * Math.PI) / 180)];
  const side = [[0.012, 0.0485], [0.0262, 0.0485], [0.0318, 0.0452], [0.0355, 0.0372], ring(62), ring(85), ring(115), ring(145)];
  const loop = [[0, 0.0485], ...side, ring(180), ...side.map(([x, z]) => [-x, z]).reverse()];
  const wristStrap = strap(loop.map(([x, z]) => v(x, 0, z)), COLOR.web, { width: 0.03, thickness: 0.003, across: v(0, 1, 0), closed: true, samples: 96 });

  // The case on the strap, its bezel on top with a round window, and the dial at the bottom of the window.
  const body = mesh(new THREE.ExtrudeGeometry(octagon(0.026, 0.0105), { depth: 0.0095, bevelThickness: 0.0016, bevelSize: 0.0016, bevelSegments: 3 }), COLOR.altimeter, 'plastic');
  body.position.z = 0.0454;
  const bezelShape = octagon(0.0258, 0.0102);
  bezelShape.holes.push(new THREE.Path().absarc(0, 0, 0.0216, 0, Math.PI * 2, false));
  const bezel = mesh(new THREE.ExtrudeGeometry(bezelShape, { depth: 0.0018, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 2, curveSegments: 48 }), COLOR.bezel, 'plastic');
  bezel.position.z = 0.057;
  const screws = [[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([sx, sy]) => [[0.0155 * sx, 0.0222 * sy], [0.0222 * sx, 0.0155 * sy]]).map(([x, y]) => {
    const screw = at(mesh(new THREE.CylinderGeometry(0.0009, 0.0009, 0.0006, 12), COLOR.metal, 'metal'), [x, y, 0.0596]);
    screw.rotation.x = Math.PI / 2;
    return screw;
  });
  const map = dialTexture();
  const face = mesh(new THREE.CircleGeometry(0.0214, 64), map ? '#ffffff' : COLOR.dial, 'plastic');
  face.material.map = map;
  face.position.z = 0.0567;

  // The needle on 0, with its short, wide tail, and the hub it turns on.
  const needleShape = new THREE.Shape([[-0.00055, 0], [-0.0002, 0.0138], [0.0002, 0.0138], [0.00055, 0], [0.0016, -0.0036]].map(([x, y]) => new THREE.Vector2(x, y)));
  needleShape.absarc(0, -0.0036, 0.0016, 0, Math.PI, true);
  const needle = mesh(new THREE.ExtrudeGeometry(needleShape, { depth: 0.0004, bevelEnabled: false }), COLOR.needle, 'plastic');
  needle.position.z = 0.0571;
  const hub = mesh(new THREE.CylinderGeometry(0.0017, 0.0017, 0.0012, 24), COLOR.needle, 'plastic');
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.0578;

  // The knob that zeroes it, on the side towards the elbow.
  const knob = mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.011, 18), COLOR.metal, 'metal');
  knob.material.flatShading = true;
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0, -0.0291, 0.0495);

  group.add(wristStrap, body, bezel, ...screws, face, needle, hub, knob);
  // Its name goes on the case's edge towards the elbow (above it, on the standing jumper), off the dial.
  return { group, anchor: group.position.clone().addScaledVector(out, 0.058).addScaledVector(along, -0.026), normal: out };
}

/* ---------- The helmet, its radio and the goggles (all mandatory for students) ---------- */

/**
 * An open-face student helmet, as in the owner's photos: an orange hard shell over the top and back of
 * the head and over the ears, open at the front from the forehead down, where the goggles go, with a
 * pocket moulded into its left side for the radio. Its shell is part of an ellipsoid round the head;
 * `edge` gives its lower edge's height (degrees above the middle) by the angle round the head (0 in
 * front, 90 at the left ear, -90 at the right one, 180 behind).
 */
const HELMET = Object.freeze({ center: [0, 1.666, 0.004], radii: [0.117, 0.121, 0.126], edge: [[0, 25], [45, 22], [64, 16], [76, -12], [92, -38], [125, -40], [180, -32]] });
/** The radio's pocket, behind the left ear: its middle (degrees round and up the head), how far it spreads each way, and how far it stands out. */
const POCKET = Object.freeze({ phi: 105, e: -4, spreadPhi: 30, spreadE: 42, depth: 0.04 });
/** The radio, an ordinary walkie-talkie: its body (metres) and its antenna's length above it. */
const RADIO = Object.freeze({ width: 0.052, height: 0.092, depth: 0.025, antenna: 0.102 });
const degrees = (d) => (d * Math.PI) / 180;

/** How far the pocket stands out of the shell at `phi` round the head and `e` up: flat on top, with steep sides. */
function pocketBulge(phi, e) {
  const fall = (t) => (t < 1 ? (1 - t ** 8) ** 2 : 0);
  const dphi = ((((phi * 180) / Math.PI - POCKET.phi + 540) % 360) - 180) / POCKET.spreadPhi;
  return POCKET.depth * fall(Math.abs(dphi)) * fall(Math.abs((e * 180) / Math.PI - POCKET.e) / POCKET.spreadE);
}

/** The height of the helmet's lower edge at `phi` round the head, smoothly between the EDGE points. */
function helmetEdge(phi) {
  const a = Math.abs((phi * 180) / Math.PI);
  const k = HELMET.edge.findIndex(([at0]) => at0 >= a);
  if (k <= 0) return degrees(HELMET.edge[0][1]);
  const [[a0, e0], [a1, e1]] = [HELMET.edge[k - 1], HELMET.edge[k]];
  const t = (1 - Math.cos((Math.PI * (a - a0)) / (a1 - a0))) / 2;
  return degrees(e0 + (e1 - e0) * t);
}

/** The point of the helmet's ellipsoid `phi` round the head and `e` up (without the pocket), and the way out there. */
function ellipsoidAt(phi, e) {
  const [cx, cy, cz] = HELMET.center;
  const [rx, ry, rz] = HELMET.radii;
  const p = v(cx + rx * Math.cos(e) * Math.sin(phi), cy + ry * Math.sin(e), cz + rz * Math.cos(e) * Math.cos(phi));
  return { p, n: v((p.x - cx) / (rx * rx), (p.y - cy) / (ry * ry), (p.z - cz) / (rz * rz)).normalize() };
}

/** A point on the helmet's shell, pocket included, `phi` round the head and `e` up, `lift` out of it. */
function onHelmet(phi, e, lift = 0) {
  const { p, n } = ellipsoidAt(phi, e);
  return p.addScaledVector(n, pocketBulge(phi, e) + lift);
}

/** How far a point is inside the helmet's shell (under it, pocket included), in metres; negative when it's outside. */
export function insideHelmet(point) {
  const c = v(...HELMET.center);
  const d = vec(point).sub(c);
  const [rx, ry, rz] = HELMET.radii;
  const u = v(d.x / rx, d.y / ry, d.z / rz);
  return onHelmet(Math.atan2(u.x, u.z), Math.asin(Math.min(Math.max(u.y / u.length(), -1), 1))).sub(c).length() - d.length();
}

/** Where the radio sits in its pocket: its middle, and which way is across it, up it (to the antenna) and out of the head. */
function radioFrame() {
  const [phi, e] = [degrees(POCKET.phi), degrees(POCKET.e)];
  const { p, n } = ellipsoidAt(phi, e);
  const [rx, ry, rz] = HELMET.radii;
  const up = v(-rx * Math.sin(e) * Math.sin(phi), ry * Math.cos(e), -rz * Math.sin(e) * Math.cos(phi));
  up.addScaledVector(n, -up.dot(n)).normalize();
  return { center: p.addScaledVector(n, RADIO.depth / 2 + 0.002), across: new THREE.Vector3().crossVectors(up, n), up, out: n };
}

/** The helmet: its shell with the radio's pocket and the slot its antenna comes out of, the rubber trim along its edge, and the chin cup. */
function helmet() {
  const [around, down] = [120, 32];
  const position = [];
  const index = [];
  for (let i = 0; i < around; i++) {
    const phi = -Math.PI + (2 * Math.PI * i) / around;
    const low = helmetEdge(phi);
    for (let j = 0; j <= down; j++) position.push(...onHelmet(phi, Math.PI / 2 - (Math.PI / 2 - low) * (j / down)).toArray());
  }
  for (let i = 0; i < around; i++) {
    const i2 = (i + 1) % around;
    for (let j = 0; j < down; j++) {
      const [a, b] = [i * (down + 1) + j, i2 * (down + 1) + j];
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  for (let i = 0; i < around; i++) normals.setXYZ(i * (down + 1), 0, 1, 0); // the top, where every column meets
  const shell = mesh(geometry, COLOR.helmet, 'shell');
  const edge = Array.from({ length: around }, (_, i) => {
    const phi = -Math.PI + (2 * Math.PI * i) / around;
    return onHelmet(phi, helmetEdge(phi), -0.001);
  });
  const trim = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true, 'centripetal'), 2 * around, 0.0032, 8, true), COLOR.trim, 'plastic');
  // The slot at the top of the pocket, where the radio's antenna comes out of the shell.
  const { center, up } = radioFrame();
  const top = center.clone().addScaledVector(up, RADIO.height / 2);
  let out = 0;
  while (out < RADIO.antenna && insideHelmet(top.clone().addScaledVector(up, out)) > 0) out += 0.001;
  const slot = mesh(new THREE.CylinderGeometry(0.0078, 0.0078, 0.005, 24), COLOR.trim, 'plastic');
  slot.quaternion.setFromUnitVectors(v(0, 1, 0), up);
  slot.position.copy(top).addScaledVector(up, out);
  // The chin cup, hard like the shell, under the chin, held by a strap from under the shell at each ear.
  const cupHalf = [[0.056, 1.583, 0.05], [0.03, 1.571, 0.071], [0, 1.567, 0.08]];
  const fromHead = (p) => p.clone().sub(v(...HEAD.center));
  const cup = padded([...cupHalf, ...cupHalf.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])], COLOR.helmet, { width: 0.03, thickness: 0.005, outward: fromHead, edges: false, samples: 32 });
  cup.material.roughness = 0.3;
  const cupStraps = [1, -1].map((s) => strap([[0.088 * s, 1.594, 0.004], [0.075 * s, 1.586, 0.03], [0.058 * s, 1.583, 0.048]], COLOR.web, { width: 0.014, thickness: 0.002, outward: fromHead, samples: 16 }));
  return { pieces: [shell, trim, slot, cup, ...cupStraps], anchor: onHelmet(0, Math.PI / 2), normal: v(0.35, 0.45, 1) };
}

/**
 * The student's radio: an ordinary handheld radio, a walkie-talkie, in the helmet's pocket. Only its
 * antenna shows, coming up out of the top of the pocket; chosen, the rest shows through the shell.
 */
function radio() {
  const { center, across, up, out } = radioFrame();
  const body = mesh(new RoundedBoxGeometry(RADIO.width, RADIO.height, RADIO.depth, 3, 0.006), COLOR.radio, 'plastic');
  body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, out));
  body.position.copy(center);
  const top = center.clone().addScaledVector(up, RADIO.height / 2);
  const base = mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.014, 20), COLOR.radio, 'plastic');
  const whip = mesh(new THREE.CapsuleGeometry(0.0042, RADIO.antenna - 0.022, 6, 16), COLOR.antenna, 'plastic');
  for (const [piece, along] of [[base, 0.007], [whip, 0.014 + (RADIO.antenna - 0.014) / 2]]) {
    piece.quaternion.setFromUnitVectors(v(0, 1, 0), up);
    piece.position.copy(top).addScaledVector(up, along);
  }
  return { pieces: [body, base, whip], anchor: top.clone().addScaledVector(up, RADIO.antenna + 0.006), normal: v(1, 0.25, -0.1) };
}

/**
 * Clear goggles over the eyes, under the helmet's front edge: the lens curves round the face, in a
 * black frame that dips over the nose, and the strap goes round the head under the helmet.
 */
function goggles() {
  const [hx, , hz] = HEAD.center;
  const [y, radius, half, height] = [1.672, 0.107, degrees(60), 0.021];
  const onLens = (phi, at0, r = radius) => v(hx + r * Math.sin(phi), at0, hz + r * Math.cos(phi));
  const bottom = (phi) => y - height + 0.011 * Math.exp(-((phi / 0.25) ** 2)); // up over the nose
  const [around, down] = [48, 6];
  const position = [];
  const normal = [];
  const index = [];
  for (let i = 0; i <= around; i++) {
    const phi = -half + (2 * half * i) / around;
    for (let j = 0; j <= down; j++) {
      const p = onLens(phi, y + height - (y + height - bottom(phi)) * (j / down));
      position.push(p.x, p.y, p.z);
      normal.push(Math.sin(phi), 0, Math.cos(phi));
    }
  }
  for (let i = 0; i < around; i++) {
    for (let j = 0; j < down; j++) {
      const [a, b] = [i * (down + 1) + j, (i + 1) * (down + 1) + j];
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  const lens = new THREE.Mesh(geometry,
    new THREE.MeshStandardMaterial({ color: '#dcecf4', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
  // The frame: along the top, down the end, back along the bottom (over the nose) and up the other end.
  const steps = Array.from({ length: 13 }, (_, i) => -half + (2 * half * i) / 12);
  const rim = [...steps.map((phi) => onLens(phi, y + height)), onLens(half, y), ...steps.slice().reverse().map((phi) => onLens(phi, bottom(phi))), onLens(-half, y)];
  const frame = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true, 'centripetal'), 160, 0.0035, 8, true), COLOR.goggles, 'plastic');
  // The strap: from each end of the frame round the back of the head, under the helmet (as it's worn): only its
  // ends show, between the goggles and the helmet's front edge.
  const round = Array.from({ length: 37 }, (_, k) => onLens(degrees(72 + 6 * k), y, radius - 0.003));
  const strapPoints = [onLens(half, y), onLens(half + 0.1, y, radius - 0.0015), ...round, onLens(-half - 0.1, y, radius - 0.0015), onLens(-half, y)];
  const gogglesStrap = strap(strapPoints, COLOR.goggles, { width: 0.022, thickness: 0.002, outward: (p) => v(p.x - hx, 0, p.z - hz), samples: 64 });
  return { pieces: [lens, frame, gogglesStrap], anchor: onLens(0, y + height + 0.004), normal: v(0.15, 0.15, 1) };
}

/**
 * Builds the jumper and the rig. Returns the scene group, the jumper (which hides as a whole) and
 * the parts by id.
 */
export function buildRig() {
  const rig = new THREE.Group();
  const jumper = buildJumper();
  rig.add(jumper);
  const parts = {};
  const add = (group) => {
    parts[group.userData.part] = group;
    rig.add(group);
    return group;
  };

  // Where the closing pins are, under their cover flaps: frames on the back (out of it is -z there).
  // And how far back the BOC pouch's middle is, under the container (the bridle goes into it).
  const bz = backZ(1.01) - 0.058;
  const reserveFace = onFace(FLAPS.reservePinFlap.window);
  const mainFace = onFace(FLAPS.mainPinFlap.pin);
  const OUT = -0.0036; // how far off the back the pins lie
  // A point near the reserve pin, given across, up from its grommet and out (as -z): it follows the back,
  // which curves away up there.
  const onReserve = ([x, y, z]) => onBack(x, FLAPS.reservePinFlap.window + y, -z).point;
  const outAt = (x, y) => onBack(x, FLAPS.reservePinFlap.window + y).normal;
  // The RSL's lanyard there, from where it comes out at the top, from under the top tape, down the top
  // flap to the ring round the pin (see below), and the keeper that holds it: a small Velcro tab across it.
  const rslPath = [[-0.0345, 0.1328, 0.003], [-0.0335, 0.1295, -0.0012], [-0.031, 0.119, -0.0026], [-0.027, 0.106, -0.0026], [-0.0215, 0.09, -0.0026], [-0.0155, 0.072, -0.0026], [-0.0105, 0.056, -0.0026], [-0.007, 0.045, -0.0027], [-0.0048, 0.038, -0.0034]];
  const keeperPath = [[-0.0257, 0.077, -0.0008], [-0.0172, 0.077, -0.0052], [-0.0087, 0.077, -0.0008]];
  const keeper = strap(keeperPath.map(onReserve), COLOR.keeper, { width: 0.009, thickness: 0.0012, outward: keeperPath.map(([x, y]) => outAt(x, y)) });

  // The container: one, with the reserve in its top part and the main in its bottom part; the binding
  // tapes on its back (the flaps' edges), as on the Vector SE, and the grommets the closing loops come
  // out of. The tapes are in the screenshot's pixels (left side; the right mirrors it).
  const mirrored = (pixels) => [pixels.map(ref), pixels.map((px) => ref(px)).map(([x, y]) => [-x, y])];
  const tapes = [
    [[275, 130], [407, 130], [545, 130]].map(ref),
    ...mirrored([[275, 135], [200, 240], [130, 345]]),
    ...mirrored([[115, 230], [122, 290], [130, 350]]),
  ];
  // The main's closing flaps, as on the owner's rig: the two side flaps close first, then the bottom flap
  // comes up over them, its tip on top at the pin; the loop comes up through the three flaps' grommets,
  // one over the other, and the pin holds them all. The main pin flap is sewn onto the bottom flap,
  // along the line just under its bottom edge, and covers them; opened, it folds down from there.
  // The side flaps' edges come down from the container's sides, past the main pin flap's top corners,
  // towards the pin, and go under the bottom flap's tip; the bottom flap's edges come up from the
  // container's bottom corners, past the main pin flap's bottom corners, to its round tip over the
  // grommets. The bridle goes under the main pin flap's line, on to the BOC.
  const mf = FLAPS.mainPinFlap;
  const bottomEdge = mf.bottom + 0.003;
  tapes.push([-1, 0, 1].map((k) => [k * (flapHalfWidth(mf, mf.bottom) - 0.003), bottomEdge]));
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const mirror = (points) => points.map(([x, y]) => [-x, y]);
  const tipR = 0.022; // the bottom flap's round tip, round the grommets
  const pin = [0, mf.pin];
  // A side flap's edge (the left one's; the right one's is its mirror image), on towards the pin until
  // it is under the bottom flap's tip.
  const corner = ref([345, 760]);
  const sideFlap = [...[[130, 350], [200, 520], [270, 640]].map(ref), corner, mix(corner, pin, 0.4), mix(pin, corner, 0.02 / Math.hypot(corner[0], corner[1] - mf.pin))];
  // The bottom flap's edge: up from the container's bottom left corner, round its tip and down to the right one.
  const low = ref([305, 960]);
  const tangent = Math.atan2(low[1] - mf.pin, low[0]) + Math.acos(tipR / Math.hypot(low[0], low[1] - mf.pin));
  const tip = Array.from({ length: 9 }, (_, k) => tangent + ((Math.PI - 2 * tangent) * k) / 8).map((a) => [tipR * Math.cos(a), mf.pin + tipR * Math.sin(a)]);
  const bottomLeft = [...[[190, 1045], [245, 1000]].map(ref), low, mix(low, tip[0], 0.5)];
  // The reserve's closing flaps, as on the owner's rig: the left and right side flaps close first, then
  // the top flap comes down over them, its tip on top, just under the pin's end; the loop comes up
  // through the three flaps' grommets, and the pin holds them all. The top flap is a shade darker, as on
  // the owner's rig, and sewn on under the top tape, like the reserve pin flap, which covers them all.
  // The side flaps' lower edges come in from the container's sides, past the reserve pin flap's bottom
  // corners, and meet just under the top flap's tip.
  const rf = FLAPS.reservePinFlap;
  const topFlap = { top: rf.top - 0.001, tip: rf.window - 0.032, hwTop: 0.05, hwTip: 0.025, round: 0.006, lift: 0.0011 };
  const sideLength = Math.hypot(topFlap.hwTop - topFlap.hwTip, topFlap.top - topFlap.tip);
  const [ux, uy] = [(topFlap.hwTop - topFlap.hwTip) / sideLength, (topFlap.top - topFlap.tip) / sideLength]; // up its side
  // The tip's corners are rounded round `hub` (the left one's; the right one mirrors it), from the side,
  // at angle `turn`, down to the tip's edge.
  const hub = [topFlap.hwTip - (topFlap.round * (1 - ux)) / uy, topFlap.tip + topFlap.round];
  const turn = Math.atan2(-ux, uy);
  const turnAt = hub[1] + topFlap.round * Math.sin(turn);
  const topHalf = (y) => (y > turnAt ? topFlap.hwTip + ((y - topFlap.tip) * ux) / uy : hub[0] + Math.sqrt(Math.max(topFlap.round ** 2 - (y - hub[1]) ** 2, 0)));
  const topRows = [...Array.from({ length: 12 }, (_, k) => topFlap.top + ((turnAt - topFlap.top) * k) / 12),
    ...Array.from({ length: 7 }, (_, k) => hub[1] + topFlap.round * Math.sin(turn + ((-Math.PI / 2 - turn) * k) / 6))];
  const topFlapPatch = mesh(backPatch(topRows, (y) => Array.from({ length: 9 }, (_, k) => topHalf(y) * (k / 4 - 1)), topFlap.lift), COLOR.flap, 'band');
  const sideLows = [...[[215, 525], [290, 478], [335, 470]].map(ref), [0.03, rf.window - 0.0418], [0.015, rf.window - 0.039]];
  const flapEdges = [
    binding(sideFlap, 0.0016, 0.011, 160), binding(mirror(sideFlap), 0.0016, 0.011, 160),
    binding([...bottomLeft, ...tip, ...mirror(bottomLeft).reverse()], 0.0024, 0.011, 200),
    binding([...sideLows, [0, rf.window - 0.0382], ...mirror(sideLows).reverse()], 0.0016, 0.011, 200),
  ];
  // Binding along the back's side edges, on the sides just round the corner (seen from the side on
  // the Vector SE; from behind it's the outline).
  const sideEdge = (side) => {
    const ys = Array.from({ length: 20 }, (_, k) => EDGE - 0.004 - ((EDGE - 0.004 - 1.012) * k) / 19);
    return cord(ys.map((y) => v(side * (widthAt(y) / 2 - 0.0012), y, backZ(y) - depthAt(y) + cornerAt(y) * 0.85)), 0.0026, COLOR.binding);
  };
  add(part('container', [mesh(containerShell(), COLOR.fabric), ...tapes.map((p) => binding(p)), ...flapEdges, topFlapPatch, sideEdge(1), sideEdge(-1),
    placed(reserveFace, [grommet(0.012, 0.005, topFlap.lift)]), placed(mainFace, [grommet(0.012, 0.0058)]), keeper],
  { anchor: onBack(0.13, 1.25, 0.01).point, normal: [0.4, 0.1, -1] }));

  // Under the reserve pin cover flap (its window over the pin and the seal), as on a real rig (the
  // owner's photos): the reserve loop out of its grommet; the pin, a ring at its top lying on the back
  // and the pin going straight down from it through the loop; swaged to its top, the ripcord cable,
  // going up the top flap to the top of the container, where it goes in under the top tape (its housing
  // comes over the left shoulder from the reserve handle); and the rigger's seal, its thread from the
  // ring to the lead seal and round the pin.
  const HEAD = [-0.004, 0.0272]; // the middle of the ring at the top of the pin
  const pinTop = onReserve([0.0012, 0.022, OUT]); // where the pin leaves its ring (the ring's lower left)
  const swageTop = onReserve([0.0196, 0.0374, OUT - 0.0002]);
  add(part('reserveLoop', [placed(reserveFace, [closingLoop('x', [-0.0003, -0.004], 0.0046, 0.0064, 0.0012)])],
    { anchor: inFrame(reserveFace, [0.007, -0.006, -0.008]), normal: [0.2, 0.2, -1] }));
  const cable = cord([swageTop, ...[[0.026, 0.05, -0.0025], [0.03, 0.068, -0.0025], [0.033, 0.09, -0.0024], [0.035, 0.106, -0.0024], [0.036, 0.12, -0.0022], [0.0365, 0.1295, -0.0012],
    [0.0367, 0.1328, 0.003]].map(onReserve)], 0.0014, COLOR.metal, 'metal');
  const head = at(mesh(new THREE.TorusGeometry(0.0074, 0.0012, 8, 28), COLOR.metal, 'metal'), [HEAD[0], HEAD[1], OUT]);
  add(part('reservePin', [limb(pinTop, onReserve([-0.002, -0.03, OUT]), 0.0013, COLOR.metal, 'metal'), placed(reserveFace, [head]), limb(pinTop, swageTop, 0.0021, COLOR.metal, 'metal'), cable],
    { anchor: onReserve([-0.0008, -0.012, -0.008]), normal: [0, 0.2, -1] }));
  const lead = mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.0026, 20), COLOR.lead, 'metal');
  lead.position.copy(onReserve([-0.0145, 0.0085, OUT - 0.0006]));
  lead.quaternion.setFromUnitVectors(v(0, 1, 0), outAt(-0.0145, 0.0085));
  add(part('seal', [
    cord([[-0.0021, 0.0201, OUT - 0.0006], [-0.006, 0.0172, OUT - 0.0016], [-0.0105, 0.0148, OUT - 0.002], [-0.0185, 0.0075, OUT - 0.002], [-0.0125, 0.0018, OUT - 0.0014],
      [-0.005, 0.0012, OUT - 0.0012], [-0.0006, 0.0026, OUT - 0.0016], [0.0018, 0.0012, OUT - 0.001], [0.0004, -0.0003, OUT + 0.0004]].map(onReserve), 0.0005, COLOR.seal),
    lead,
  ], { anchor: onReserve([-0.0145, 0.0085, -0.009]), normal: [-0.2, 0.2, -1] }));
  // From the right, the RSL's end (it came over the right shoulder, under the riser cover): its lanyard,
  // white with a red tracer, down through the keeper and tied to the ring at the top of the pin, so that
  // when the RSL pulls, it pulls the pin. Near the top, the Skyhook's red tape, sewn to it, goes into the
  // reserve's part under the top flap's edge, to the hook on the reserve's bridle (UPT's Skyhook
  // instructions).
  const rslKnot = mesh(new THREE.SphereGeometry(0.0034, 14, 10), COLOR.loop);
  rslKnot.position.copy(onReserve([HEAD[0] - 0.0002, HEAD[1] + 0.0082, OUT - 0.001]));
  rslKnot.scale.set(1.1, 1.25, 0.8);
  const rslEnd = [cord(rslPath.map(onReserve), 0.0021, COLOR.loop),
    cord(rslPath.slice(1, -1).map(([x, y, z]) => onReserve([x + 0.0006, y, z - 0.0018])), 0.0006, COLOR.seal), rslKnot];
  const tab = [[-0.0262, 0.1035, -0.0047], [-0.0325, 0.1075, -0.0038], [-0.0385, 0.1105, -0.003], [-0.043, 0.112, -0.0019], [-0.0462, 0.1128, 0.002]];
  add(part('skyhook', [strap(tab.map(onReserve), COLOR.skyhook, { width: 0.0075, thickness: 0.0018, outward: tab.map(([x, y]) => outAt(x, y)) })],
    { anchor: onReserve([-0.036, 0.108, -0.008]), normal: [-0.2, 0.2, -1] }));

  // Under the main pin cover flap: the main loop out of the grommets, and the closing pin, curved,
  // through it: its eye on the right, with the bridle looped through it and going off down to the
  // BOC, and its tip curving up on the left. Both lie on the side flaps' tips.
  const MAIN_OUT = OUT - 0.002;
  add(part('mainLoop', [placed(mainFace, [closingLoop('y', [0.001, 0], 0.0048, 0.0094, 0.0019)])],
    { anchor: inFrame(mainFace, [0.001, 0.006, -0.011]), normal: [0, 0.2, -1] }));
  const eye = at(mesh(new THREE.TorusGeometry(0.0072, 0.0016, 10, 32), COLOR.metal, 'metal'), [-0.0245, -0.0008, MAIN_OUT]);
  eye.scale.set(1.8, 0.72, 1);
  const bend = [[-0.0115, -0.0008, MAIN_OUT], [-0.002, 0, MAIN_OUT], [0.006, 0.0012, MAIN_OUT], [0.0135, 0.0045, MAIN_OUT - 0.0003], [0.0195, 0.011, MAIN_OUT - 0.0004],
    [0.0235, 0.019, MAIN_OUT - 0.0002], [0.0255, 0.029, MAIN_OUT]]; // over the bottom flap's tip
  add(part('mainPin', [placed(mainFace, [eye, cord(bend, 0.0017, COLOR.metal, 'metal'), at(mesh(new THREE.SphereGeometry(0.0017, 12, 8), COLOR.metal, 'metal'), bend.at(-1))])],
    { anchor: inFrame(mainFace, [0.021, 0.015, -0.01]), normal: [0.2, 0.2, -1] }));
  // The bridle: from the pin's eye down the bottom flap to the line where the main pin flap is sewn on,
  // where it goes under, and on inside, round the bottom and into the BOC, to the pilot chute (hidden
  // there: selected, its outline shows the way). Throwing the pilot chute pulls it, and it pulls the pin.
  const mainOut = onBack(0, mf.pin).normal;
  const along = (x, y, lift) => {
    const { point, normal } = onBack(x, y, lift);
    return [point, normal];
  };
  const bridle = [
    ...[[-0.0245, 0.003, MAIN_OUT - 0.0025], [-0.021, -0.008, MAIN_OUT - 0.0009], [-0.015, -0.019, MAIN_OUT + 0.0018]].map((p) => [inFrame(mainFace, p), mainOut]),
    along(-0.011, 1.068, 0.0026), along(-0.0095, 1.06, 0.0022), along(-0.009, 1.054, 0.0022),
    along(-0.009, bottomEdge + 0.005, 0.0006), along(-0.009, bottomEdge, -0.0025), // under the edge
    along(-0.012, 1.026, -0.004), along(-0.02, 1.008, -0.005), along(-0.03, 0.999, -0.006),
    [v(-0.04, BOTTOM - 0.004, bz - 0.03), v(0, 0, -1)], [v(-0.045, BOTTOM - 0.012, bz - 0.03), v(0, 0, -1)],
  ];
  add(part('bridle', [strap(bridle.map(([p]) => p), COLOR.bridle, { width: 0.016, thickness: 0.002, outward: bridle.map(([, o]) => o), samples: 80 })],
    { anchor: onBack(-0.01, 1.058, 0.009).point, normal: [-0.1, 0.1, -1] }));

  // The pin cover flaps: opening turns the reserve's up and out on its top edge, the main's down and out
  // on its bottom edge. The main's is a shade darker than the container and bound along its top too, so
  // you can see where it ends (the reserve's top edge is under the container's top tape).
  for (const [id, f] of Object.entries(FLAPS)) {
    const { pieces, hinge } = coverFlap(f, id === 'mainPinFlap' ? { color: COLOR.flap, boundTop: true } : {});
    const flap = add(part(id, pieces, { anchor: onBack(0, (f.top + f.bottom) / 2, f.lift + 0.004).point, normal: [0, 0.2, -1] }));
    flap.position.copy(hinge);
    flap.userData.flap = { pivots: [{ object: flap, axis: 'x', base: 0, angle: f.opensDown ? -1.9 : 1.9 }] };
  }

  // The AAD's control unit, in the middle of the top of the container, on its rolled edge, the display up.
  const aadY = (EDGE + TOP) / 2;
  const topZ = (y) => backZ(y) - depthAt(y);
  const aadOut = v(0, (topZ(aadY + 0.001) - topZ(aadY - 0.001)) / 0.002, -1).normalize();
  const aadUnit = new THREE.Group();
  aadUnit.position.set(0, aadY, topZ(aadY));
  aadUnit.rotation.x = Math.atan2(aadOut.z, aadOut.y);
  // As on the Vector SE: a grey body, its display, a small red light and the button that switches it on;
  // its cable goes into the container, to the cutter.
  const light = at(mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.0012, 12), COLOR.red, 'plastic'), [-0.0115, 0.0103, 0]);
  aadUnit.add(at(mesh(new RoundedBoxGeometry(0.062, 0.01, 0.017, 2, 0.004), COLOR.aadBody, 'plastic'), [0, 0.005, 0]),
    at(mesh(new THREE.BoxGeometry(0.034, 0.0012, 0.0095), COLOR.screen, 'plastic'), [0.009, 0.0102, 0]), light,
    at(mesh(new RoundedBoxGeometry(0.009, 0.003, 0.0085, 2, 0.001), COLOR.aadButton, 'plastic'), [-0.0205, 0.0105, 0]),
    cord([[-0.03, 0.004, 0], [-0.036, 0.0035, 0.0004], [-0.041, 0.0005, 0.002], [-0.044, -0.004, 0.004]], 0.0016, COLOR.aadBody, 'plastic'));
  add(part('aad', [aadUnit], { anchor: aadUnit.position.clone().addScaledVector(aadOut, 0.014), normal: aadOut }));

  // Under the container: the BOC pouch, and the main deployment handle at its right end.
  add(part('boc', [at(mesh(new RoundedBoxGeometry(0.2, 0.016, 0.08, 3, 0.006), COLOR.boc), [0, BOTTOM - 0.013, bz])],
    { anchor: [0.05, BOTTOM - 0.022, bz - 0.02], normal: [0, -0.7, -1] }));
  add(part('mainHandle', [
    at(mesh(new RoundedBoxGeometry(0.03, 0.016, 0.022, 2, 0.006), COLOR.hackey, 'plastic'), [-0.118, BOTTOM - 0.024, bz - 0.018]),
    cord([[-0.095, BOTTOM - 0.016, bz - 0.01], [-0.104, BOTTOM - 0.022, bz - 0.016]], 0.003, COLOR.fabric),
  ], { anchor: [-0.118, BOTTOM - 0.032, bz - 0.02], normal: [-1, -0.4, -0.6] }));

  // The yokes: on each side one padded piece that rises out of the top of the container, comes over
  // the shoulder and down the chest, where it widens into the chest pad. The 3-ring release, the
  // riser and its cover lie along its outer face: a rail from the chest pad's bottom up and over.
  const sides = [1, -1].map((s) => {
    const line = yokeLine(s);
    const face = rail(line, 0.0005);
    const top = face.find((p) => p.z, 0); // over the shoulder
    const rings = face.find((p) => p.y, 1.44, 0, top); // the large ring's middle
    const cover = face.find((p) => p.z, 0.045); // where the riser cover starts, on top of the shoulder
    const laid = (point) => onRail(face, rings, point, STRAIGHT).p; // a point in the 3-ring frame
    return { s, line, face, top, rings, cover, laid };
  });
  const pads = sides.map(({ line }) => padded(line.map((row) => row.p), COLOR.pad,
    { width: line.map((row) => row.w), thickness: line.map((row) => row.t), curl: line.map((row) => row.c), outward: line.map((row) => row.o), samples: 120 }));

  // The 3-ring releases, high on the chest; each riser goes on up over the shoulder into the container.
  const releases = sides.map(({ face, rings }) => {
    const pieces = threeRingRelease({ riserTop: (face.length - rings + 0.02) / U });
    for (const list of Object.values(pieces)) layAlong(list, face, rings, STRAIGHT);
    return pieces;
  });
  // The cutaway cables' housings, out of the chest pads beside the rings, on their inner side: each
  // cable goes on into its riser's loop (as on the Vector SE).
  const housings = sides.flatMap(({ s, face, rings }) => {
    const points = [du(36, 9, -44 * s), du(10, 8, -52 * s), du(-20, 7, -60 * s), du(-50, 5, -69 * s), du(-80, 3, -75 * s), du(-105, 0, -75 * s), du(-130, -14, -72 * s)];
    return layAlong([cord(points, 0.0045, COLOR.housing, 'metal'), housingEnd(points[0], points[1], 0.0052)], face, rings);
  });
  const [left, right] = sides;
  // The reserve ripcord's housing, out of the left chest pad outside the ring, up the edge of the yoke and
  // on over the shoulder under the riser cover, to the top of the container (the cable comes out at the pin).
  const ds = Array.from({ length: 9 }, (_, k) => left.rings - 0.058 + ((left.cover + 0.004 - (left.rings - 0.058)) * k) / 8);
  const reserveHousing = cord(ds.map((d, k) => left.face.at(d, k === 0 ? -0.012 : k === 8 ? -0.004 : 0.001, 0.0342)), 0.0045, COLOR.housing, 'metal');
  add(part('threeRings', [...releases.flatMap((pieces) => pieces.rings), ...housings], { anchor: right.laid(du(56, 30)), normal: [-0.3, 0.3, 1] }));
  add(part('risers', releases.flatMap((pieces) => pieces.riser), { anchor: left.face.at(left.top, 0.006), normal: [0.25, 0.9, -0.3] }));

  // The riser covers, over the risers from the top of the shoulder back into the container; each
  // turns out on a hinge along the outside of the shoulder.
  const coverPivots = sides.map(({ s, face, top, cover: start }) => {
    const ds = [];
    for (let d = start; d < face.length - 0.05; d += 0.02) ds.push(d);
    ds.push(face.length - 0.04);
    const lift = 0.0079;
    const cover = padded(ds.map((d) => face.at(d, lift)), COLOR.fabric, { width: ds.map((d, k) => (k ? 0.078 : 0.06)), thickness: ds.map((d, k) => (k ? 0.007 : 0.005)), curl: 0.01, outward: ds.map((d) => face.frameAt(d).n) });
    const hinge = new THREE.Group();
    hinge.position.copy(face.at(top, lift + 0.0035, s * 0.041));
    cover.position.copy(hinge.position).negate();
    hinge.add(cover);
    return { object: hinge, axis: 'z', angle: -2.2 * s };
  });
  const covers = add(part('riserCovers', coverPivots.map((p) => p.object), { anchor: right.face.at(right.top, 0.016), normal: [-0.25, 0.9, -0.3] }));
  covers.userData.flap = { pivots: coverPivots };

  // The RSL: where it starts, a shackle on the right riser with the lanyard going up under the riser
  // cover (it runs inside the rig to the reserve pin, where its end shows under the reserve pin flap).
  // Beside it, the yellow RSL release.
  const lanyardTop = (right.cover - right.rings + 0.025) / U;
  const lanyard = [du(100, 14), du(125, 13)];
  for (let up = 160; up < lanyardTop; up += 40) lanyard.push(du(up, 11));
  lanyard.push(du(lanyardTop, 9));
  add(part('rsl', [...layAlong([cord(lanyard, 0.0032, COLOR.web), at(mesh(new RoundedBoxGeometry(0.012, 0.02, 0.008, 2, 0.003), COLOR.metal, 'metal'), du(100, 14))],
    right.face, right.rings), ...rslEnd], { anchor: right.laid(du(100, 14)), normal: [-0.3, 0.3, 1] }));
  add(part('rslRelease', layAlong([at(mesh(new THREE.TorusGeometry(0.004, 0.0012, 8, 16), COLOR.metal, 'metal'), du(124, 15, 30)),
    at(mesh(new RoundedBoxGeometry(0.011, 0.042, 0.007, 2, 0.003), COLOR.release, 'plastic'), du(78, 16, 32))], right.face, right.rings),
  { anchor: right.laid(du(78, 20, 32)), normal: [0.1, 0.2, 1] }));

  // A point on the front of the torso at (x, y), `lift` metres off it.
  const front = (x, y, lift) => {
    const p = v(x, y, surfaceZ(x, y));
    return p.addScaledVector(torsoNormal(p), lift).toArray();
  };
  /** An object put on the front of the torso at (x, y), `lift` metres off it, turned to lie along it. */
  const onBody = (object, x, y, lift) => {
    at(object, front(x, y, lift));
    const n = torsoNormal(v(x, y, surfaceZ(x, y)));
    object.rotation.y = Math.atan2(n.x, n.z);
    return object;
  };

  // The main lift webs: from the large rings' base into the chest pad, out at its bottom and down the
  // front to the hip junctions; on a student rig each one has an adjuster under the chest strap, its
  // free end running down beside the web. Padded hip straps go round from the container to them.
  const harness = [...pads];
  const adjusters = [];
  sides.forEach(({ s, face, rings, laid }, i) => {
    harness.push(...releases[i].fold);
    const inPad = [0.08, 0.105].filter((k) => rings - k > 0.015).map((k) => face.at(rings - k, -0.016));
    const ys = [1.295, 1.25, 1.2, 1.15, 1.08, 1.02, 0.968];
    const xs = [0.125, 0.125, 0.124, 0.121, 0.117, 0.114, 0.112];
    harness.push(strap([laid(du(-116, -4)), laid(du(-124, -14)), laid(du(-142, -24)), ...inPad, face.at(0.006, -0.02), ...ys.map((y, k) => front(xs[k] * s, y, 0.005))], COLOR.harness, { width: 0.044, thickness: 0.005, outward: bodyOutward }));
    harness.push(at(mesh(new RoundedBoxGeometry(0.03, 0.024, 0.008, 2, 0.003), COLOR.metal, 'metal'), front(0.114 * s, 0.962, 0.012)));
    harness.push(padded([[0.165 * s, 1.075, backZ(1.075) - 0.06], [0.185 * s, 1.055, -0.105], [0.188 * s, 1.03, -0.04], [0.176 * s, 1.0, 0.048], front(0.126 * s, 0.975, 0.014)],
      COLOR.pad, { width: 0.07, thickness: 0.02, outward: bodyOutward }));
    adjusters.push(onBody(mesh(new RoundedBoxGeometry(0.054, 0.013, 0.008, 2, 0.003), COLOR.metal, 'metal'), 0.124 * s, 1.262, 0.011));
    adjusters.push(strap([front(0.137 * s, 1.257, 0.009), front(0.145 * s, 1.2, 0.008), front(0.147 * s, 1.13, 0.007), front(0.147 * s, 1.09, 0.007)], COLOR.harness,
      { width: 0.03, thickness: 0.004, outward: bodyOutward }));
    adjusters.push(onBody(mesh(new RoundedBoxGeometry(0.03, 0.022, 0.006, 2, 0.002), COLOR.keeper), 0.147 * s, 1.085, 0.009));
  });
  add(part('harness', harness, { anchor: front(0.12, 1.06, 0.01), normal: [0.25, 0, 1] }));
  add(part('mlwAdjusters', adjusters, { anchor: front(-0.124, 1.262, 0.015), normal: [-0.2, 0, 1] }));

  // The chest strap, high on the chest just under the chest pads, with its buckle and an elastic keeper.
  const chestY = 1.3;
  add(part('chestStrap', [
    strap([-0.126, -0.09, -0.045, 0, 0.045, 0.09, 0.126].map((x) => front(x, chestY, 0.011)), COLOR.harness, { width: 0.038, thickness: 0.004, outward: bodyOutward }),
    at(mesh(new RoundedBoxGeometry(0.014, 0.046, 0.007, 2, 0.002), COLOR.metal, 'metal'), front(-0.062, chestY, 0.016)),
    at(mesh(new RoundedBoxGeometry(0.02, 0.044, 0.006, 2, 0.002), COLOR.keeper), front(0.03, chestY, 0.015)),
  ], { anchor: front(0, chestY, 0.012), normal: [0, 0, 1] }));

  // The leg straps: round each thigh a padded cuff, high in front where the strap comes down from the
  // hip junction and lowest under the seat; in front, the webbing and its adjuster close it (the adjuster
  // is part of the leg strap, not a part of its own).
  const legs = [];
  const deg = Math.PI / 180;
  const angles = (from, to, n) => Array.from({ length: n }, (_, k) => (from + ((to - from) * k) / (n - 1)) * deg);
  for (const s of [1, -1]) {
    const [cx, cz] = [0.098 * s, 0.003];
    // a: 0 on the outside, 90° in front, 180° on the inside, 270° behind.
    const ringAt = (a, out = 0) => v(cx + s * (0.085 + out) * Math.cos(a), 0.83 + 0.045 * Math.sin(a) + 0.03 * Math.cos(a), cz + (0.088 + 0.018 * Math.max(Math.sin(a), 0) + out) * Math.sin(a));
    const fromThigh = (p) => v(p.x - cx, 0, p.z - cz);
    const cuff = angles(165, 400, 12);
    legs.push(padded(cuff.map((a) => ringAt(a)), COLOR.pad, { width: cuff.map((a) => 0.066 + 0.034 * Math.max(-Math.sin(a), 0)), thickness: 0.024, outward: fromThigh }));
    legs.push(strap(angles(25, 180, 9).map((a) => ringAt(a)), COLOR.harness, { width: 0.034, thickness: 0.005, outward: fromThigh }));
    legs.push(strap([front(0.112 * s, 0.962, 0.008), front(0.12 * s, 0.935, 0.01), ringAt(60 * deg)], COLOR.harness, { width: 0.034, thickness: 0.005, outward: bodyOutward }));
    const adjuster = at(mesh(new RoundedBoxGeometry(0.014, 0.044, 0.008, 2, 0.003), COLOR.metal, 'metal'), ringAt(100 * deg, 0.006).toArray());
    adjuster.rotation.y = Math.atan2(s * Math.cos(100 * deg), Math.sin(100 * deg));
    legs.push(adjuster);
  }
  add(part('legStraps', legs, { anchor: [0.195, 0.866, 0.003], normal: [1, 0, 0.4] }));

  // The handles, on the main lift webs, each hanging from its cables, which go up into their housings
  // under the web (as on the Vector SE): the cutaway handle (a red pillow, right) from its two yellow
  // cables, one to each riser's 3-ring release; the reserve handle (a metal D, left) from its ripcord
  // cable, which goes up the left side and over the shoulder to the reserve pin.
  const handleY = 1.19;
  const at3 = (points) => points.map(([x, y, lift]) => front(x, y, lift));
  // The cutaway handle: a soft pillow lying on the web along it, as on the Vector SE (wider than it is thick).
  const cutaway = onBody(mesh(new RoundedBoxGeometry(0.036, 0.086, 0.024, 4, 0.0105), COLOR.red, 'plastic'), -0.126, 1.168, 0.017);
  // Each housing runs up the inside edge of its web, past the size adjuster, under the chest strap and into
  // the chest pad; at its lower end, a metal fitting, out of which the cable comes.
  const housingUp = (s) => {
    const points = at3([[0.1 * s, 1.241, 0.0135], [0.097 * s, 1.25, 0.009], [0.093 * s, 1.27, 0.0045], [0.093 * s, 1.29, 0.0045], [0.095 * s, 1.314, 0.005], [0.098 * s, 1.332, 0.012]]);
    return [cord(points, 0.0032, COLOR.housing, 'metal'), housingEnd(points[0], points[1])];
  };
  const cutawayCables = [-1, 1].map((k) => cord(at3([[-0.126 + 0.004 * k, 1.207, 0.02], [-0.122 + 0.003 * k, 1.222, 0.019], [-0.112 + 0.0018 * k, 1.234, 0.016], [-0.1 + 0.0008 * k, 1.241, 0.0135]]),
    0.0011, COLOR.cable));
  add(part('cutawayHandle', [cutaway, ...cutawayCables, ...housingUp(-1)], { anchor: front(-0.126, 1.205, 0.034), normal: [-0.3, 0, 1] }));
  // The D: its ends in a pocket on the web, its top bar level; the ripcord cable comes straight down out of
  // its housing and meets that bar square (lifting a point off the chest moves it out a little, so the
  // cable's x shifts to keep it upright).
  const dY = handleY - 0.004;
  const half = [[0.135, 0.042, 0.003], [0.127, 0.042, 0.0095], [0.117, 0.042, 0.0155], [0.105, 0.042, 0.0182], [0.093, 0.042, 0.0192], [0.085, 0.037, 0.0196], [0.0805, 0.024, 0.0199]];
  const dHandle = [...half, [0.0795, 0, 0.02], ...half.map(([x, dy, lift]) => [x, -dy, lift]).reverse()];
  const ripcord = cord(at3([[0.1, 1.241, 0.0135], [0.0989, 1.2345, 0.0163], [0.0979, dY + 0.042, 0.019]]), 0.0013, COLOR.metal, 'metal');
  add(part('reserveHandle', [cord(at3(dHandle.map(([x, dy, lift]) => [x, dY + dy, lift])), 0.0042, COLOR.metal, 'metal'), ripcord, ...housingUp(1), reserveHousing],
    { anchor: front(0.088, handleY, 0.033), normal: [0.3, 0, 1] }));

  // What the student wears besides the rig: the helmet and goggles, both mandatory, and the altimeter on the
  // left wrist (chosen, it's seen up close, so its dial can be read).
  for (const [id, { pieces, anchor, normal }] of [['helmet', helmet()], ['radio', radio()], ['goggles', goggles()]]) add(part(id, pieces, { anchor, normal }));
  const altimeter = wristAltimeter();
  add(part('altimeter', [altimeter.group], { anchor: altimeter.anchor, normal: altimeter.normal, distance: 0.3 }));

  return { rig, jumper, parts };
}
