/**
 * Puts the 3D gear page's own rig (js/gear3d/model.js: container, harness, 3-ring releases, handles and
 * the rest), helmet, radio, goggles and altimeter on the baked jumper. Nothing of the rig is redrawn
 * here: its pieces are taken as that page builds them, placed on this body (wearfit.js) and fastened
 * to the bones that move the cloth under them, so they bend with the body.
 */
import * as THREE from '../../gear3d/three.js';
import * as model from '../../gear3d/model.js';
import { RIG_PARTS, PACK_PARTS, makeFit, gridOf } from './wearfit.js';

/** Everything of a material that shows: pieces are drawn as one mesh only when all of it is the same. */
const lookOf = (m) => [m.type, m.color.getHexString(), m.roughness, m.metalness, m.side, m.transparent, m.opacity, m.flatShading, m.emissive?.getHexString(),
  m.emissiveIntensity, m.vertexColors, m.alphaTest, m.depthWrite, m.depthTest, m.wireframe, m.envMapIntensity, m.map?.uuid ?? ''].join('|');
/** Points worked on between two calls of `pause` (wearRig). */
const STEP = 400;

/**
 * @param {object} o jumper: from loadJumper(); built: the gear page's buildRig() result (made here when not given);
 *   pause: awaited every few hundred points. This is the longest single piece of work in showing the 3D
 *   jumper (126 thousand points), so the page passes a function that lets a frame be drawn in between
 *   (scene.js); when it throws, the work stops there.
 * @returns {Promise<{group: object, built: object, stats: object}>} group: the worn rig (already a child of jumper.root).
 */
export async function wearRig({ jumper, built = model.buildRig(), pause = null }) {
  const { rig, parts } = built;
  rig.updateMatrixWorld(true);
  const fit = makeFit(jumper.meta.rigFit);
  const B = jumper.boneIndex;
  const { position, skinIndex, skinWeight } = jumper.cloth;
  const count = position.length / 3;
  const cloth = Array.from({ length: count }, (_, i) => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]]);
  const [fine, coarse] = [gridOf(cloth, 0.03), gridOf(cloth, 0.12)];
  // Which leg a cloth vertex belongs to (+1 left, -1 right, 0 neither), so a leg strap never takes the other leg's bones.
  const legs = { [B.thigh_l]: 1, [B.calf_l]: 1, [B.thigh_r]: -1, [B.calf_r]: -1 };
  const clothSide = new Int8Array(count);
  for (let i = 0; i < count; i += 1) {
    let d = 0;
    for (let k = 0; k < 4; k += 1) d += (legs[skinIndex[i * 4 + k]] || 0) * skinWeight[i * 4 + k];
    clothSide[i] = d > 2 ? 1 : d < -2 ? -1 : 0;
  }
  // Gear stays with the trunk: it does not follow the arms, the neck or the head.
  const toChest = new Set(Object.entries(B).filter(([name]) => /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky|neck|head)/.test(name)).map(([, i]) => i));
  const trunk = new Set([B.pelvis, B.spine_01, B.spine_02, B.spine_03]);

  const found = [];
  function nearest(q, side, grid) {
    found.length = 0;
    grid.near(q, (i) => {
      if (side && clothSide[i] && clothSide[i] !== side) return;
      const p = cloth[i];
      const d2 = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
      if (found.length < 4) found.push([d2, i]);
      else {
        let worst = 0;
        for (let k = 1; k < 4; k += 1) if (found[k][0] > found[worst][0]) worst = k;
        if (d2 < found[worst][0]) found[worst] = [d2, i];
      }
    });
    return found.length;
  }
  /** The bones that move the cloth at q, as [[bone, weight] x up to 4]. pack: only the trunk's bones. */
  function weightsAt(q, { side = 0, pack = false } = {}) {
    if (!nearest(q, side, fine) && !nearest(q, side, coarse)) {
      let best = [Infinity, 0];
      for (let i = 0; i < count; i += 1) {
        if (side && clothSide[i] && clothSide[i] !== side) continue;
        const d2 = (cloth[i][0] - q[0]) ** 2 + (cloth[i][1] - q[1]) ** 2 + (cloth[i][2] - q[2]) ** 2;
        if (d2 < best[0]) best = [d2, i];
      }
      found.push(best);
    }
    const sum = new Map();
    for (const [d2, i] of found) {
      const near = 1 / (d2 + 1e-5);
      for (let k = 0; k < 4; k += 1) {
        const w = skinWeight[i * 4 + k];
        if (!w) continue;
        let bone = skinIndex[i * 4 + k];
        if (toChest.has(bone)) bone = B.spine_03;
        else if (pack && !trunk.has(bone)) bone = B.pelvis;
        sum.set(bone, (sum.get(bone) || 0) + near * w);
      }
    }
    const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((s, [, w]) => s + w, 0) || 1;
    return top.map(([bone, w]) => [bone, w / total]);
  }
  // A point of the pack takes the bones of the back right under it (not of whatever cloth happens to be nearest).
  const backZ = (y) => model.containerSurface(0, y) + model.depthAt(y);
  const under = (p) => { const y = Math.min(Math.max(p[1], 1.0), 1.5); return fit.point('container', [Math.min(Math.max(p[0], -0.15), 0.15), y, backZ(y)]); };

  // One mesh for each kind of material, instead of one for each of the rig's 150 pieces.
  const groups = new Map();
  const groupOf = (material) => {
    const key = lookOf(material);
    if (!groups.has(key)) groups.set(key, { material: material.clone(), position: [], normal: [], skinIndex: [], skinWeight: [], index: [] });
    return groups.get(key);
  };
  const v = new THREE.Vector3(); const n = new THREE.Vector3(); const normalMatrix = new THREE.Matrix3();
  const stats = { pieces: 0, vertices: 0, triangles: 0, rigid: 0 };
  const pieces = [];
  for (const id of RIG_PARTS) parts[id].traverse((o) => { if (o.isMesh) pieces.push([id, o]); });
  for (const [id, o] of pieces) {
    const pack = PACK_PARTS.includes(id);
    const g = o.geometry;
    const [posA, nrmA] = [g.getAttribute('position'), g.getAttribute('normal')];
    const own = []; const placed = [];
    const box = new THREE.Box3();
    for (let from = 0; from < posA.count; from += STEP) {
      for (let i = from; i < Math.min(from + STEP, posA.count); i += 1) {
        v.fromBufferAttribute(posA, i).applyMatrix4(o.matrixWorld);
        own.push([v.x, v.y, v.z]);
        const p = fit.point(id, own[i]);
        placed.push(p);
        box.expandByPoint(v.set(p[0], p[1], p[2]));
      }
      if (pause) await pause();
    }
    // A small hard piece (a ring, a buckle, a handle) keeps its shape: all of it moves with one place of the cloth.
    const hard = o.material.roughness < 0.6 && !o.material.transparent;
    const rigid = hard && box.getSize(v).length() < 0.14;
    const side = id === 'legStraps' ? (own[0][0] < 0 ? -1 : 1) : 0;
    const middle = box.getCenter(new THREE.Vector3()).toArray();
    const middleOwn = own.reduce((s, p) => [s[0] + p[0] / own.length, s[1] + p[1] / own.length, s[2] + p[2] / own.length], [0, 0, 0]);
    const whole = rigid ? weightsAt(pack ? under(middleOwn) : middle, { side, pack }) : null;
    const cache = new Map();
    const out = groupOf(o.material);
    const first = out.position.length / 3;
    for (let from = 0; from < posA.count; from += STEP) {
      normalMatrix.getNormalMatrix(o.matrixWorld);
      for (let i = from; i < Math.min(from + STEP, posA.count); i += 1) {
        let weights = whole;
        if (!weights) {
          const p = placed[i];
          const key = `${Math.round(p[0] * 250)},${Math.round(p[1] * 250)},${Math.round(p[2] * 250)}`;
          weights = cache.get(key);
          if (!weights) { weights = weightsAt(pack ? under(own[i]) : p, { side, pack }); cache.set(key, weights); }
        }
        out.position.push(placed[i][0], placed[i][1], placed[i][2]);
        if (nrmA) n.fromBufferAttribute(nrmA, i).applyMatrix3(normalMatrix).normalize();
        else n.set(0, 1, 0);
        out.normal.push(n.x, n.y, n.z);
        for (let k = 0; k < 4; k += 1) {
          out.skinIndex.push(weights[k] ? weights[k][0] : 0);
          out.skinWeight.push(weights[k] ? weights[k][1] : 0);
        }
      }
      if (pause) await pause();
    }
    // A piece the gear page mirrors (a negative scale) has its triangles the other way round: turned
    // back here, or it would show inside out.
    const mirrored = o.matrixWorld.determinant() < 0;
    const corner = g.index ? (i) => g.index.getX(i) : (i) => i;
    const corners = g.index ? g.index.count : posA.count;
    for (let i = 0; i < corners; i += 3) out.index.push(first + corner(i), first + corner(mirrored ? i + 2 : i + 1), first + corner(mirrored ? i + 1 : i + 2));
    stats.pieces += 1; stats.vertices += posA.count; stats.rigid += rigid ? 1 : 0;
  }
  const group = new THREE.Group();
  group.name = 'rig';
  jumper.root.add(group);
  for (const part of groups.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(part.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(part.normal, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(part.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(part.skinWeight, 4));
    g.setIndex(part.index);
    const mesh = new THREE.SkinnedMesh(g, part.material);
    mesh.frustumCulled = false;
    group.add(mesh);
    mesh.bind(jumper.skeleton, new THREE.Matrix4());
    stats.triangles += part.index.length / 3;
  }
  stats.meshes = groups.size;
  return { group, built, stats };
}

/**
 * The gear page's helmet (with its radio) and goggles on the jumper's head. The gear page's head is a
 * ball; a real head is narrower, has its eyes lower and its chin further forward. So: the helmet sits
 * `crown` above the top of the head and is `narrow` times as wide; the goggles come down to the eyes;
 * the chin cup and its straps reach to this chin.
 */
export function wearHeadGear({ jumper, built, narrow = 0.92, crown = 0.024, lens = 0.14 }) {
  const { parts } = built;
  const head = jumper.meta.head;
  const HEAD = model.HEAD.center; // the gear page's head: the origin of its head gear
  const HELMET = [0, 1.666, 0.004]; // its helmet's middle, and the helmet's half height
  const HALF = 0.121;
  const group = new THREE.Group();
  group.name = 'headGear';
  const inner = new THREE.Group();
  inner.position.set(-HEAD[0], -HEAD[1], -HEAD[2]);
  group.add(inner);
  // Where the gear page's head middle goes: the helmet's top `crown` above the head's, the goggles' band 14 mm before the eyes.
  const middle = new THREE.Vector3(0, head.top + crown - HALF - (HELMET[1] - HEAD[1]), head.eyeFront + 0.014 - 0.107);
  const toGear = (y, z) => [y - middle.y + HEAD[1], z - middle.z + HEAD[2]]; // a place on this head (y, z), in the gear page's space
  for (const id of ['helmet', 'radio', 'goggles']) inner.add(parts[id]);
  // The goggles: down to the eyes (the gear page has them at y 1.672), and a clearer lens, so the eyes show.
  const [eyeY] = toGear(head.eye[1], 0);
  parts.goggles.position.y += eyeY - 1.672;
  parts.goggles.traverse((o) => { if (o.isMesh && o.material.transparent) { o.material = o.material.clone(); o.material.opacity = lens; } });
  // The chin cup and its two straps (the helmet's last three pieces). The cup keeps its shape and goes to this chin:
  // its middle (y 1.567, z 0.08 on the gear page) rests on the point of the chin. The straps leave the helmet where
  // they do on the gear page (z 0.004) and reach to the cup's ends (z 0.05): slanted and lengthened, not widened.
  const [cup, ...straps] = parts.helmet.children.slice(3);
  const rest = toGear(head.chin.rest[0], head.chin.rest[1]);
  const out = head.chin.out;
  const [dy, dz] = [rest[0] + out[0] * 0.004 - 1.567, rest[1] + out[1] * 0.004 - 0.08];
  const cupGroup = new THREE.Group();
  cupGroup.position.set(0, dy, dz);
  cupGroup.add(cup);
  const [az, reach] = [0.004, 0.046];
  const strapGroup = new THREE.Group();
  strapGroup.matrixAutoUpdate = false;
  strapGroup.matrix.set(
    1, 0, 0, 0,
    0, 1, dy / reach, (-dy / reach) * az,
    0, 0, 1 + dz / reach, (-dz / reach) * az,
    0, 0, 0, 1,
  );
  for (const piece of straps) strapGroup.add(piece);
  parts.helmet.add(cupGroup, strapGroup);
  group.position.copy(middle);
  group.scale.set(narrow, 1, 1);
  jumper.root.add(group);
  group.updateMatrixWorld(true);
  jumper.bones.head.attach(group);
  return group;
}

/** The gear page's altimeter on the jumper's left wrist, over the sleeve. `palm`: from makeAfterPose(). */
export function wearAltimeter({ jumper, built, palm }) {
  const group = built.parts.altimeter.children[0];
  const J = jumper.joints;
  const along = J['l-hand'].clone().sub(J['l-elbow']).normalize();
  const back = palm.l.clone().negate();
  const z = back.addScaledVector(along, -back.dot(along)).normalize();
  const x = new THREE.Vector3().crossVectors(along, z);
  const scale = Math.min((jumper.meta.sleeve.mean + jumper.meta.sleeve.p80) / 2 / 0.042, 1.18); // the gear page's forearm is 42 mm thick
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, along, z));
  group.position.copy(J['l-hand']).addScaledVector(along, -0.012 - 0.05 * scale);
  group.scale.setScalar(scale);
  jumper.root.add(group);
  group.updateMatrixWorld(true);
  jumper.bones.lowerarm_twist_l.attach(group);
  return group;
}
