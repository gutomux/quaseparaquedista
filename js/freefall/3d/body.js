/**
 * The realistic jumper's body: loads the baked person (data/jumper/: jumper.json, jumper.bin.gz and three
 * small pictures) as skinned meshes on one skeleton. The body stands in its rest pose: metres, feet on
 * the ground, y up, facing +z, its left at +x, as the 3D gear page's figure does.
 *
 * What it is made from (MakeHuman, CC0; the suit by Elvaerwyn, CC-BY) is listed in data/jumper/CREDITS.txt.
 */
import * as THREE from '../../gear3d/three.js';
import { unpackArray, openFile, checkPair } from './pack.js';

/**
 * Colours the page may change (hex strings). The suit is green, the owner's choice of 2026-12-23; the
 * drawing that shows first has the same colours (freefall.css, .ff-jumper), so the change to 3D is not a jump.
 */
export const DEFAULT_COLORS = Object.freeze({ suit: '#2e7d4f', shoes: '#26282d', sole: '#8f9296' });

/**
 * The skeleton alone, from jumper.json: every rest rotation is the identity, so a bone's own axes are
 * the root's in the rest pose.
 * @param {object} meta jumper.json.
 */
export function buildSkeleton(meta) {
  const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const root = new THREE.Group();
  root.name = 'jumper';
  const list = meta.bones.map((b) => { const bone = new THREE.Bone(); bone.name = b.name; return bone; });
  const bones = {};
  meta.bones.forEach((b, i) => {
    bones[b.name] = list[i];
    list[i].position.copy(V3(b.head)).sub(b.parent < 0 ? new THREE.Vector3() : V3(meta.bones[b.parent].head));
    (b.parent < 0 ? root : list[b.parent]).add(list[i]);
  });
  root.updateMatrixWorld(true);
  return {
    root,
    bones,
    skeleton: new THREE.Skeleton(list),
    rest: Object.fromEntries(meta.bones.map((b) => [b.name, V3(b.head)])),
    boneIndex: Object.fromEntries(meta.bones.map((b, i) => [b.name, i])),
    joints: Object.fromEntries(Object.entries(meta.joints).map(([k, p]) => [k, V3(p)])),
    meta,
  };
}

/**
 * Fetches the baked person and builds it (buildJumper).
 * @param {string|URL} dataUrl The folder that holds jumper.json (with a trailing slash).
 * @param {{colors?: object, version?: string}} [options] version: added to each file's address ("?v=..."), so a
 *   new release is not answered from an old copy.
 */
export async function loadJumper(dataUrl, { colors = {}, version = '' } = {}) {
  const at = (file) => new URL(file + version, dataUrl).href;
  const texture = async (file) => {
    const t = await new THREE.TextureLoader().loadAsync(at(file));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    // Opened here, off the page's own thread where the browser can: otherwise the picture is opened
    // while the first frame is drawn, and the scene stops for that long.
    try { await t.image.decode?.(); } catch { /* it is opened when it is first drawn, as before */ }
    return t;
  };
  const get = async (file, as) => {
    const response = await fetch(at(file));
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return response[as]();
  };
  // The numbers come compressed (jumper.bin.gz) where the browser can open gzip by itself, which all
  // current ones can; an older one gets the same numbers as they are (jumper.bin, a larger download).
  const numbers = typeof DecompressionStream === 'function' ? 'jumper.bin.gz' : 'jumper.bin';
  const [meta, bin, skin, eye, brow] = await Promise.all([
    get('jumper.json', 'json'), get(numbers, 'arrayBuffer').then((buffer) => openFile(new Uint8Array(buffer))),
    texture('skin.jpg'), texture('eye.jpg'), texture('brow.png'),
  ]);
  return buildJumper(meta, bin, { skin, eye, brow }, colors);
}

/**
 * The person from its two data files, with no page needed (the tests build it too).
 * @param {object} meta jumper.json.
 * @param {Uint8Array} bin jumper.bin as pack.js openFile() gives it.
 * @param {{skin?: object, eye?: object, brow?: object}} [maps] The three pictures, as textures (none: plain materials).
 * @param {object} [colors] See DEFAULT_COLORS.
 */
export function buildJumper(meta, bin, { skin: skinMap = null, eye: eyeMap = null, brow: browMap = null } = {}, colors = {}) {
  checkPair(meta, bin);
  const paint = { ...DEFAULT_COLORS, ...colors };
  const raw = (a) => unpackArray(bin, a); // each list as the bake had it (pack.js)
  // Whole numbers in the file; `div` turns them back (a whole number, so writing the JSON cannot round it away).
  const scaled = (a) => (a.div ? Float32Array.from(raw(a), (x) => x / a.div) : raw(a));
  const { root, bones, skeleton, rest, boneIndex, joints } = buildSkeleton(meta);

  const geometryOf = (name) => {
    const a = meta.meshes[name].attributes;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(scaled(a.position), 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(raw(a.skinIndex)), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(raw(a.skinWeight), 4, true));
    if (a.uv) g.setAttribute('uv', new THREE.BufferAttribute(scaled(a.uv), 2));
    g.setIndex(new THREE.BufferAttribute(raw(a.index), 1));
    if (a.normal) g.setAttribute('normal', new THREE.BufferAttribute(scaled(a.normal), 3));
    else g.computeVertexNormals();
    return g;
  };
  const meshes = {};
  const addMesh = (name, material, geometry = geometryOf(name)) => {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false; // the bones move it; its rest-pose box says nothing
    root.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    meshes[name] = mesh;
    return mesh;
  };

  addMesh('skin', new THREE.MeshStandardMaterial({ map: skinMap, roughness: 0.62, metalness: 0 }));
  addMesh('suit', new THREE.MeshStandardMaterial({ color: paint.suit, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }));
  {
    const g = geometryOf('shoes');
    const shade = raw(meta.meshes.shoes.attributes.shade);
    const [upper, sole] = [new THREE.Color(paint.shoes), new THREE.Color(paint.sole)];
    const color = new Float32Array(shade.length * 3);
    for (let i = 0; i < shade.length; i += 1) (shade[i] ? sole : upper).toArray(color, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    addMesh('shoes', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), g);
  }
  addMesh('eyes', new THREE.MeshStandardMaterial({ map: eyeMap, roughness: 0.18, metalness: 0 }));
  addMesh('brows', new THREE.MeshStandardMaterial({ map: browMap, transparent: true, alphaTest: 0.08, depthWrite: false, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));

  // The suit at rest, for fastening gear to it: where each of its vertices is and which bones move it.
  const suitAttributes = meta.meshes.suit.attributes;
  const cloth = { position: scaled(suitAttributes.position), skinIndex: raw(suitAttributes.skinIndex), skinWeight: raw(suitAttributes.skinWeight) };

  return { root, bones, boneIndex, rest, skeleton, meshes, meta, joints, cloth };
}

/**
 * What the body does by itself once the main bones are posed: the collarbones rise with the arms, the
 * forearms turn with the hands, the fingers open to a flying hand. Returns a function to call after each posing.
 */
export function makeAfterPose(jumper) {
  const { root, bones: B, rest, joints: J } = jumper;
  const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  // How far each of a finger's three joints is turned back from where the bake has it, in radians (see afterPose).
  const CURL = { thumb: [0.05, 0.1, 0.1], index: [0.16, 0.2, 0.12], middle: [0.2, 0.24, 0.14], ring: [0.24, 0.26, 0.16], pinky: [0.26, 0.28, 0.16] };
  const palm = {};
  const axes = {};
  for (const [s, k] of [['l', 1], ['r', -1]]) {
    const w = J[`${s}-hand`];
    const n = new THREE.Vector3().crossVectors(J[`${s}-finger-2-1`].clone().sub(w), J[`${s}-finger-5-1`].clone().sub(w)).normalize();
    if (n.dot(new THREE.Vector3(k, 1, 0)) < 0) n.negate(); // n: out of the back of the hand
    palm[s] = n.clone().negate();
    axes[s] = {
      upper: rest[`lowerarm_${s}`].clone().sub(rest[`upperarm_${s}`]).normalize(),
      fore: rest[`hand_${s}`].clone().sub(rest[`lowerarm_${s}`]).normalize(),
    };
  }
  const q = new THREE.Quaternion(); const q2 = new THREE.Quaternion(); const v = new THREE.Vector3();
  const twistOf = (rotation, axis, target) => {
    const d = axis.x * rotation.x + axis.y * rotation.y + axis.z * rotation.z;
    target.set(axis.x * d, axis.y * d, axis.z * d, rotation.w);
    if (target.lengthSq() < 1e-12) target.identity();
    return target.normalize();
  };
  const worldQ = (object) => object.getWorldQuaternion(new THREE.Quaternion());
  function afterPose() {
    root.updateMatrixWorld(true);
    for (const [s, k] of [['l', 1], ['r', -1]]) {
      // The collarbone rises with the arm; the arm keeps the direction it was given.
      const upper = B[`upperarm_${s}`];
      const clavicle = B[`clavicle_${s}`];
      const armWorld = worldQ(upper);
      const rootInverse = worldQ(root).invert();
      const dir = v.copy(axes[s].upper).applyQuaternion(q.copy(rootInverse).multiply(armWorld));
      const spineQ = q2.copy(rootInverse).multiply(worldQ(B.spine_03));
      const local = dir.clone().applyQuaternion(spineQ.clone().invert());
      const raise = Math.asin(THREE.MathUtils.clamp(local.y, -1, 1)) - Math.asin(axes[s].upper.y);
      const forward = Math.asin(THREE.MathUtils.clamp(local.z, -1, 1));
      clavicle.quaternion.setFromEuler(new THREE.Euler(0, -k * THREE.MathUtils.clamp(forward * 0.1, -0.1, 0.15), k * THREE.MathUtils.clamp(raise * 0.12, -0.05, 0.2), 'YZX'));
      clavicle.updateMatrixWorld(true);
      upper.quaternion.copy(worldQ(clavicle).invert()).multiply(armWorld);
      twistOf(B[`hand_${s}`].quaternion, axes[s].fore, B[`lowerarm_twist_${s}`].quaternion);
      // The fingers. The baked hand is half closed, as a hand at rest is: each finger points some 22
      // degrees toward the palm. Here each joint is turned back a little (CURL), which opens it to the
      // hand of a jumper in the air: the fingers end 1 to 9 degrees toward the palm. (This is the hand
      // the owner saw in the pictures of 2026-12-23 and approved; a test holds it there.)
      for (const f of FINGERS) {
        for (let i = 1; i <= 3; i += 1) {
          const bone = B[`${f}_0${i}_${s}`];
          const next = i < 3 ? rest[`${f}_0${i + 1}_${s}`] : null;
          const along = (next ? next.clone().sub(rest[bone.name]) : rest[bone.name].clone().sub(rest[`${f}_0${i - 1}_${s}`])).normalize();
          const hinge = new THREE.Vector3().crossVectors(along, palm[s]).normalize();
          bone.quaternion.setFromAxisAngle(hinge, -CURL[f][i - 1]);
        }
      }
    }
    root.updateMatrixWorld(true);
  }
  return { afterPose, palm };
}
