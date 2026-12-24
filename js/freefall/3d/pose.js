/**
 * Puts the 3D jumper into the simulator's positions.
 *
 * targets(): where every joint should be for a pose: the simulator's own positions (figure.js,
 * buildModel) turned into metres. createRetargeter(): turns each bone of a body so that its limb
 * points that way, whatever the body's rest pose and bone axes. createPoser(): the two together
 * for the baked jumper (body.js).
 *
 * Jumper space: x forward (the way the head points in freefall), y up (out of the back), z to the
 * jumper's right, as figure.js has it ([forward, up, right]). Belly to earth: the belly faces -y.
 * The body's root space IS jumper space once posed, so the root can then be turned and moved
 * freely (heading, pitch, where it is in the scene).
 */
import * as THREE from '../../gear3d/three.js';
import { buildModel } from '../figure.js';

/** Metres per drawing unit: figure.js draws a body 92 units tall, the 3D student is 1.76 m. */
export const METRE = 1.76 / 92;
/** How far below the horizon the face points, in degrees (the eyes can still look at the horizon). */
export const FACE_DROP = 15;

const V = (p) => new THREE.Vector3(p[0] * METRE, p[1] * METRE, p[2] * METRE);

/**
 * @param {{legs:number, arms:number, arch:number, turn:number, look?:number}} pose
 * @returns joint positions (THREE.Vector3, metres, jumper space) and the head's directions.
 */
export function targets(pose) {
  const m = buildModel(pose);
  const [hips, belly, chest] = m.spine.points.map(V);
  const head = V(m.head.points[0]);
  const visor = V(m.visor.points[0]);
  const look = Math.atan2(visor.z - head.z, visor.x - head.x); // + is to the jumper's right
  const drop = (FACE_DROP * Math.PI) / 180;
  const [cl, sl, cd, sd] = [Math.cos(look), Math.sin(look), Math.cos(drop), Math.sin(drop)];
  const side = {};
  for (const s of ['R', 'L']) {
    side[s] = {
      shoulder: V(m[`upperArm${s}`].points[0]),
      elbow: V(m[`upperArm${s}`].points[1]),
      wrist: V(m[`forearm${s}`].points[1]),
      hand: V(m[`hand${s}`].points[0]),
      hip: V(m[`thigh${s}`].points[0]),
      knee: V(m[`thigh${s}`].points[1]),
      ankle: V(m[`shin${s}`].points[1]),
      toe: V(m[`foot${s}`].points[1]), // (pointed: figure.js TOES)
    };
  }
  return {
    pose,
    hips,
    belly,
    chest,
    head,
    look,
    /** Which way the face points, and the top of the head. */
    face: new THREE.Vector3(cd * cl, -sd, cd * sl),
    crown: new THREE.Vector3(sd * cl, cd, sd * sl),
    /** A point on the spine's curve, 0 at the hips, 1 at the shoulder line (figure.js draws the same curve). */
    spineAt(t) {
      const u = 1 - t;
      return new THREE.Vector3()
        .addScaledVector(hips, u * u)
        .addScaledVector(belly, 2 * u * t)
        .addScaledVector(chest, t * t);
    },
    side,
  };
}

const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const BENT = Math.sin((8 * Math.PI) / 180); // a joint bent more than this shows its own hinge

/** An orthonormal frame: its first axis is aim, its second as close to pole as it can be. */
function frame(aim, pole) {
  const a = aim.clone().normalize();
  let p = pole.clone().addScaledVector(a, -pole.dot(a));
  if (p.lengthSq() < 1e-10) {
    p = (Math.abs(a.y) < 0.9 ? Y : X).clone();
    p.addScaledVector(a, -p.dot(a));
  }
  p.normalize();
  return new THREE.Matrix4().makeBasis(a, p, new THREE.Vector3().crossVectors(a, p));
}
/** The rotation that takes the rest frame (aim, pole) onto the target frame. */
function swing(restAim, restPole, aim, pole) {
  return new THREE.Quaternion().setFromRotationMatrix(frame(aim, pole).multiply(frame(restAim, restPole).transpose()));
}
const dir = (from, to) => to.clone().sub(from).normalize();
const perp = (v, axis) => v.clone().addScaledVector(axis, -v.dot(axis)).normalize();
/** The hinge of a two-bone limb: across both bones when the joint is bent, otherwise from the way it bends. */
function hinge(first, second, bendsToward) {
  const h = new THREE.Vector3().crossVectors(first, second);
  if (h.length() > BENT) return h.normalize();
  return new THREE.Vector3().crossVectors(first, bendsToward).normalize();
}

/**
 * @param {object} rig
 * @param {THREE.Object3D} rig.root The body; its local space is metres.
 * @param {object} rig.bones hips, spine (array, low to high), neck (one bone or an array), head, and for L and R:
 *   upperArm, forearm, hand, thigh, shin, foot. Optional: handTipL/R and toeL/R (any Object3D
 *   at the middle finger's base / the toes), to aim the hands and feet better.
 * @param {THREE.Vector3} rig.front Which way the rest body faces, in root space.
 * @param {THREE.Vector3} rig.up The rest body's up, in root space.
 * @param {object} [rig.hints] palmL / palmR: the palm's normal in the rest pose (root space).
 */
export function createRetargeter({ root, bones, front, up, hints = {} }) {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4();
  const toRoot = new THREE.Matrix4();
  const refresh = () => inv.copy(root.matrixWorld).invert();
  const rootMatrix = (object) => toRoot.multiplyMatrices(inv, object.matrixWorld);
  const posOf = (object) => new THREE.Vector3().setFromMatrixPosition(rootMatrix(object));
  const quatOf = (object) => {
    const q = new THREE.Quaternion();
    rootMatrix(object).decompose(new THREE.Vector3(), q, new THREE.Vector3());
    return q;
  };
  refresh();
  const F = front.clone().normalize();
  const U = up.clone().normalize();
  const RIGHT = new THREE.Vector3().crossVectors(F, U).normalize(); // the rest body's right

  const necks = Array.isArray(bones.neck) ? bones.neck : [bones.neck];
  const trunk = [bones.hips, ...bones.spine]; // these follow the spine's curve, up to the base of the neck
  const spine = [...trunk, ...necks, bones.head];
  const rest = new Map();
  for (const bone of [...spine, ...['L', 'R'].flatMap((s) => ['upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot'].map((n) => bones[n + s]))]) {
    if (!bone) throw new Error('retarget: a bone is missing from the map');
    rest.set(bone, { q: quatOf(bone), p: posOf(bone) });
  }
  const P = (bone) => rest.get(bone).p;

  // The spine: every joint's share of the way from the hips to the base of the neck.
  const lengths = [0];
  for (let i = 1; i <= trunk.length; i += 1) lengths.push(lengths[i - 1] + P(spine[i]).distanceTo(P(spine[i - 1])));
  const share = lengths.map((l) => l / lengths[lengths.length - 1]); // one per trunk joint, and 1 at the neck's base
  const spineRest = spine.map((bone, i) => (i + 1 < spine.length ? dir(P(bone), P(spine[i + 1])) : U.clone()));

  const limbs = {};
  for (const s of ['L', 'R']) {
    const [ua, fa, ha, th, sh, ft] = ['upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot'].map((n) => bones[n + s]);
    const upper = dir(P(ua), P(fa));
    const fore = dir(P(fa), P(ha));
    const hand = bones[`handTip${s}`] ? dir(P(ha), posOf(bones[`handTip${s}`])) : fore.clone();
    const thigh = dir(P(th), P(sh));
    const shin = dir(P(sh), P(ft));
    const foot = bones[`toe${s}`] ? dir(P(ft), posOf(bones[`toe${s}`])) : perp(F, shin);
    limbs[s] = {
      upper, fore, hand, thigh, shin, foot,
      elbow: hinge(upper, fore, F), // the forearm folds forward
      knee: hinge(thigh, shin, F.clone().negate()), // the shin folds backward
      palm: (hints[`palm${s}`] ?? perp(U.clone().negate(), hand)).clone().normalize(),
    };
  }
  const hipsToLegs = P(bones.thighL).clone().add(P(bones.thighR)).multiplyScalar(0.5).sub(P(bones.hips));

  const parentQ = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  /** Give a bone the root-space rotation `delta` away from its rest. */
  function turn(bone, delta) {
    bone.parent.updateWorldMatrix(true, false);
    m.multiplyMatrices(inv, bone.parent.matrixWorld).decompose(new THREE.Vector3(), parentQ, new THREE.Vector3());
    bone.quaternion.copy(parentQ.invert()).multiply(delta).multiply(rest.get(bone).q);
    bone.updateMatrix();
  }

  /**
   * Pose the body.
   * @param {object} t From targets().
   * @returns {{worst: number, errors: Object<string, number>}} How far each limb is from where it
   *   should point, in degrees.
   */
  function apply(t) {
    root.updateWorldMatrix(true, false);
    refresh();
    const right = new THREE.Vector3(0, 0, 1);
    const want = {};

    // Hips, spine and neck: along the spine's curve, without twist.
    const points = share.map((k) => t.spineAt(k));
    const neckDir = dir(t.chest, t.head);
    const headRight = new THREE.Vector3().crossVectors(t.face, t.crown).normalize();
    const neckRight = right.clone().add(headRight).normalize();
    spine.forEach((bone, i) => {
      let aim;
      let pole = right;
      if (bone === bones.head) [aim, pole] = [t.crown, headRight];
      else if (i >= trunk.length) [aim, pole] = [neckDir, neckRight];
      else aim = dir(points[i], points[i + 1]);
      const delta = swing(spineRest[i], RIGHT, aim, pole);
      if (bone === bones.hips) {
        const position = t.hips.clone().sub(hipsToLegs.clone().applyQuaternion(delta));
        bone.parent.updateWorldMatrix(true, false);
        bone.position.copy(position.applyMatrix4(m.multiplyMatrices(inv, bone.parent.matrixWorld).invert()));
      }
      turn(bone, delta);
      want[bone === bones.head ? 'head' : i >= trunk.length ? `neck${i - trunk.length}` : `spine${i}`] = [bone, aim, spine[i + 1]];
    });

    for (const s of ['L', 'R']) {
      const j = t.side[s];
      const r = limbs[s];
      const upper = dir(j.shoulder, j.elbow);
      const fore = dir(j.elbow, j.wrist);
      const elbow = hinge(upper, fore, X);
      turn(bones[`upperArm${s}`], swing(r.upper, r.elbow, upper, elbow));
      turn(bones[`forearm${s}`], swing(r.fore, r.elbow, fore, elbow));
      turn(bones[`hand${s}`], swing(r.hand, r.palm, fore, perp(Y.clone().negate(), fore))); // palm to the earth
      const thigh = dir(j.hip, j.knee);
      const shin = dir(j.knee, j.ankle);
      const knee = hinge(thigh, shin, Y);
      turn(bones[`thigh${s}`], swing(r.thigh, r.knee, thigh, knee));
      turn(bones[`shin${s}`], swing(r.shin, r.knee, shin, knee));
      turn(bones[`foot${s}`], swing(r.foot, r.knee, dir(j.ankle, j.toe), knee));
      Object.assign(want, {
        [`upperArm${s}`]: [bones[`upperArm${s}`], upper, bones[`forearm${s}`]],
        [`forearm${s}`]: [bones[`forearm${s}`], fore, bones[`hand${s}`]],
        [`thigh${s}`]: [bones[`thigh${s}`], thigh, bones[`shin${s}`]],
        [`shin${s}`]: [bones[`shin${s}`], shin, bones[`foot${s}`]],
      });
    }

    root.updateWorldMatrix(true, true);
    refresh();
    const errors = {};
    for (const [name, [bone, aim, child]] of Object.entries(want)) {
      if (!child) continue;
      errors[name] = (dir(posOf(bone), posOf(child)).angleTo(aim) * 180) / Math.PI;
    }
    return { worst: Math.max(...Object.values(errors)), errors };
  }

  return { apply };
}

const RAD = Math.PI / 180;
const turned = new THREE.Euler(0, 0, 0, 'YXZ');
/**
 * How the whole body is turned for a frame, the same way figure.js turns its drawing (projectModel):
 * pitch first (tilt, + dips the head), then roll (rock, + dips the right shoulder), then the heading
 * (+ is a right turn). World: X to the screen's right, Y up, Z toward the viewer.
 * @param {{heading?: number, tilt?: number, rock?: number}} view Degrees.
 * @param {THREE.Quaternion} [target]
 */
export function turnOf({ heading = 0, tilt = 0, rock = 0 }, target = new THREE.Quaternion()) {
  return target.setFromEuler(turned.set(rock * RAD, -heading * RAD, -tilt * RAD));
}

/**
 * The scene's camera from the side, in the scene's own units, looking at its middle from `above`
 * degrees over the horizon (figure.js projectModel draws for the same angle).
 * @param {{width: number, height: number}} scene
 * @param {number} [above=0] Degrees.
 */
export function sideCamera({ width, height }, above = 0) {
  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, 2000);
  camera.position.set(0, Math.sin(above * RAD) * 1000, Math.cos(above * RAD) * 1000);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}
/** The compass's camera: from straight above, the viewer's side at the bottom, `radius` scene units to each edge. */
export function topCamera(radius) {
  const camera = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 1, 2000);
  camera.position.set(0, 1000, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}
/**
 * Where the body's middle goes so that the side camera shows it at the drawing's place (x, y in scene
 * units, y growing downward): seen from above, heights show shorter by the angle's cosine.
 * @returns {[number, number, number]}
 */
export function spotOf({ x = 0, y = 0 }, above = 0) {
  return [x, -y / Math.cos(above * RAD), 0];
}

/** A number as text, to `digits` places; a vanishing negative one reads as zero ("0.00", never "-0.00"). */
const rounded = (n, digits) => { const unit = 10 ** digits; return (Math.round((n || 0) * unit) / unit || 0).toFixed(digits); };
/**
 * A position, and a whole frame, as text: two with the same text are the same picture, and the second
 * need not be drawn. Rounded to steps too small to see: the simulator eases every move, and an eased
 * move never quite ends (a body that has stopped rocking still rocks by a millionth of a degree, to and
 * fro across zero).
 * @param {{legs: number, arms: number, arch: number, turn: number, look?: number}} pose
 */
export const positionOf = (pose) => [pose.legs, pose.arms, pose.arch, pose.turn, pose.look].map((n) => rounded(n, 3)).join(',');
/** @param {{pose: object, view: {heading?: number, tilt?: number, rock?: number, x?: number, y?: number}}} frame */
export const pictureOf = ({ pose, view }) => `${positionOf(pose)}|${[view.heading, view.tilt, view.rock, view.x, view.y].map((n) => rounded(n, 2)).join(',')}`;

/**
 * The baked jumper's bones by the names the retargeter knows, and a function that poses them.
 * @param {object} jumper From body.js: buildSkeleton() or loadJumper().
 * @param {{afterPose?: Function, palm?: object}} [extras] From body.js makeAfterPose().
 * @returns {{pose: (pose: object) => {worst: number, errors: object}}}
 */
export function createPoser(jumper, { afterPose, palm } = {}) {
  const B = jumper.bones;
  const tips = {};
  for (const s of ['l', 'r']) {
    const toe = new THREE.Object3D();
    toe.position.copy(jumper.joints[`${s}-toe-2-4`]).sub(jumper.rest[`foot_${s}`]);
    B[`foot_${s}`].add(toe);
    tips[s] = toe;
  }
  const retargeter = createRetargeter({
    root: jumper.root,
    bones: {
      hips: B.pelvis, spine: [B.spine_01, B.spine_02, B.spine_03], neck: B.neck_01, head: B.head,
      upperArmL: B.upperarm_l, forearmL: B.lowerarm_l, handL: B.hand_l, thighL: B.thigh_l, shinL: B.calf_l, footL: B.foot_l,
      upperArmR: B.upperarm_r, forearmR: B.lowerarm_r, handR: B.hand_r, thighR: B.thigh_r, shinR: B.calf_r, footR: B.foot_r,
      handTipL: B.middle_01_l, handTipR: B.middle_01_r, toeL: tips.l, toeR: tips.r,
    },
    front: new THREE.Vector3(0, 0, 1),
    up: new THREE.Vector3(0, 1, 0),
    hints: palm ? { palmL: palm.l, palmR: palm.r } : {},
  });
  return {
    pose(pose) {
      const result = retargeter.apply(targets(pose));
      afterPose?.();
      return result;
    },
  };
}
