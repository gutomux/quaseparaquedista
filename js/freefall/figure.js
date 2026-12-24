/**
 * The cartoon jumper, drawn in SVG from a simple 3D body.
 *
 * buildModel() and projectModel() are pure: a (possibly in-between) pose
 * becomes 3D joint positions, which are then turned by the heading and
 * flattened for a camera. Because the body is 3D, a turn really rotates it:
 * seen from the side while facing the viewer, both arms and legs spread out
 * like the box position does. JumperFigure creates the SVG shapes once and
 * moves and re-stacks them every frame; figureMarkup() writes the same shapes
 * as text, for the first picture the page comes with (scripts/build-pages.mjs).
 *
 * Body coordinates are [forward, up, right] in drawing units.
 * World coordinates: X to the screen's right, Y up, Z toward the viewer.
 * Heading 0 faces the screen's right with the jumper's right side toward the viewer;
 * a positive heading is a right turn.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const RAD = Math.PI / 180;

/**
 * Sizes in drawing units, from joint to joint, in an average adult's proportions (Drillis and
 * Contini's body-segment lengths, for a body 92 units tall): the torso from the hip joints to
 * the shoulder line 0.288 of the height, thigh 0.245, shin 0.246, upper arm 0.186, forearm 0.146.
 * neck: from the shoulder line to the middle of the helmet. hand: from the wrist to the middle
 * of the hand. foot: from the ankle to the toes. A test keeps these proportions.
 */
export const LENGTH = Object.freeze({ torso: 26.5, neck: 10.5, thigh: 22.5, shin: 22.5, foot: 9, upperArm: 17, forearm: 13.5, hand: 4 });
/** Half the distance between the two arm joints, and between the two leg joints. */
const JOINT = Object.freeze({ shoulder: 9.5, hip: 5 });

/**
 * The torso, from flat (no arch) to a strong arch; the box is halfway.
 * The hips are the body's lowest point, as in the CBPq handbook's side view of the box (and the
 * page's own text: "quadril para baixo"). Arching more pushes them down and lifts the chest.
 */
const TORSO = Object.freeze({
  /** Where the hips are, forward of the point the body turns around. */
  hips: -12.5,
  /** How steeply the back rises from the hips to the shoulders, in degrees: flat, strong arch. */
  rise: [3, 27],
  /** How much of that rise is below the point the body turns around: the rest is above it. */
  low: 0.45,
});
/**
 * The head: held up, looking at the horizon ("cabeça para cima", "referência no horizonte").
 * lift: how far the neck bends up from level, in degrees: flat, strong arch.
 * lookDegrees: how far the head turns to look into a turn.
 */
const HEAD = Object.freeze({ lift: [16, 40], lookDegrees: 60, radius: 7 });
/**
 * The container, lying on the back: from and to are shares of the way from the hips to the
 * shoulders, half is half its width, and offset is how far its middle is above the back's line.
 */
const RIG = Object.freeze({ from: 0.06, to: 0.9, half: 5.5, offset: 6.5 });

/**
 * Leg angles for tucked (-1), box (0) and stretched (+1).
 * thigh: in the forward/up plane (0 = forward, 90 = up), before the arch lifts the knees
 *   (ARCH_KNEE_LIFT). Tucking doesn't move it: only the knee bends.
 * spread: sideways, from the body's centerline. The box's legs open 45 degrees (22.5 each side), as
 *   the CBPq handbook's top view marks them (the owner's choice, 2026-12-23; they were 56 before).
 * knee: bend in degrees (0 = straight leg). Box is 45; stretched is fully straight ("esticar
 *   totalmente ambas as pernas"); tucked brings the ankles up toward the body.
 */
const LEGS = Object.freeze({
  thigh: [176, 176, 180],
  spread: [22.5, 22.5, 14],
  knee: [105, 45, 0],
});
/**
 * The foot's angle to the shin's line, in degrees: small, so the toes are pointed, as the handbook's
 * pictures and USPA ("toes pointed") show them, in every leg position.
 */
export const TOES = 25;
/** How far a strong arch lifts the knees, in degrees (flat: not at all). */
const ARCH_KNEE_LIFT = 16;
/**
 * Arm directions [forward, up, out] for reaching forward (-1), box (0) and pulled back (+1).
 * Box: upper arms about 30 degrees forward of the shoulder line, forearms pointing forward.
 * Pulled back: upper arms in line with the shoulders, forearms still pointing forward.
 */
const ARMS = Object.freeze({
  upper: [[0.85, 0.15, 0.5], [0.5, 0.08, 0.866], [0, 0.08, 1]],
  fore: [[0.97, 0.1, 0.2], [0.97, 0.2, 0.05], [0.97, 0.2, 0.05]],
});
/**
 * In a turn the two arms tilt together by this many degrees, like a seesaw seen from the front:
 * the arm on the turn's side goes down and the other comes up, so they stay on one line.
 * Nothing else moves: the torso doesn't twist and the legs keep their position.
 */
export const TURN_ARM_DEGREES = 25;

const lerp = (a, b, k) => a + (b - a) * k;
/** Interpolate a [low, mid, high] triple for v in -1..1. Works on numbers and vectors. */
function blend([low, mid, high], v) {
  const [a, b, k] = v < 0 ? [mid, low, -v] : [mid, high, v];
  return Array.isArray(a) ? a.map((x, i) => lerp(x, b[i], k)) : lerp(a, b, k);
}
const add = (p, d, length) => p.map((x, i) => x + d[i] * length);
function unit(v) {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
/**
 * Direction from an angle in a leg's plane: the forward/up plane turned by `spread` degrees,
 * so backward points outward and forward points inward. Thigh, shin and foot all stay in
 * this plane, so from above a leg is one straight line however far the knee bends.
 */
function planeDirection(angle, spread, side) {
  const along = Math.cos(angle * RAD);
  return [along * Math.cos(spread * RAD), Math.sin(angle * RAD), -side * along * Math.sin(spread * RAD)];
}

/**
 * The body in 3D for a pose.
 * @param {{legs: number, arms: number, arch: number, turn: number, look?: number}} pose Values from -1 to 1
 *   (may be fractional). arms: -1 reaching forward, +1 swept back; turn: +1 is a right turn (right arm
 *   down, left arm up). Same as sim.js. look: where the head looks, -1 left to +1 right; without it the
 *   head looks the way of the turn.
 * @returns {Object<string, {points: number[][], r?: number}>} Parts by name; sides end in R or L.
 */
export function buildModel(pose) {
  const arch = 0.5 + 0.5 * pose.arch; // 0 flat, 0.5 box, 1 strong arch
  const rise = lerp(...TORSO.rise, arch) * RAD;
  const along = [Math.cos(rise), Math.sin(rise), 0]; // from the hips to the shoulders
  const outOfBack = [-Math.sin(rise), Math.cos(rise), 0];
  const hips = [TORSO.hips, -TORSO.low * LENGTH.torso * Math.sin(rise), 0];
  const chest = add(hips, along, LENGTH.torso); // the middle of the shoulder line
  // The back leaves the hips level and curves up to the shoulders, so nothing is lower than the hips' end.
  const belly = [lerp(hips[0], chest[0], 0.45), hips[1] - 0.6, 0];
  const neck = lerp(...HEAD.lift, arch) * RAD;
  const head = add(chest, [Math.cos(neck), Math.sin(neck), 0], LENGTH.neck);
  const look = (pose.look ?? pose.turn) * HEAD.lookDegrees * RAD;
  const across = ([f, u], right) => [f, u, right];
  const onBack = (share, right) => across(add(add(hips, along, LENGTH.torso * share), outOfBack, RIG.offset), right);
  const parts = {
    spine: { points: [hips, belly, chest] },
    hips: { points: [across(hips, -4.5), across(hips, 4.5)] },
    shoulders: { points: [[chest[0], chest[1] + 1, -8], [chest[0], chest[1] + 1, 8]] },
    container: { points: [onBack(RIG.from, -RIG.half), onBack(RIG.to, -RIG.half), onBack(RIG.to, RIG.half), onBack(RIG.from, RIG.half)] },
    head: { points: [head], r: HEAD.radius },
    // The visor is on the helmet's front, level with its middle: the eyes are on the horizon.
    // From above the helmet covers it, all but its rim (see projectModel): `under` is well past
    // what a pitch or a rock of the body can lift the visor against the helmet (see frameShapes).
    visor: { points: [add(head, [Math.cos(look), 0, Math.sin(look)], 4.5)], r: 3.6, under: 4 },
  };

  const tilt = pose.turn * TURN_ARM_DEGREES * RAD;
  const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
  for (const [name, side] of [['R', 1], ['L', -1]]) {
    const hip = across(hips, side * JOINT.hip);
    const spread = blend(LEGS.spread, pose.legs);
    const thighAngle = blend(LEGS.thigh, pose.legs) - arch * ARCH_KNEE_LIFT;
    const shinAngle = thighAngle - blend(LEGS.knee, pose.legs);
    const knee = add(hip, planeDirection(thighAngle, spread, side), LENGTH.thigh);
    const ankle = add(knee, planeDirection(shinAngle, spread, side), LENGTH.shin);
    const toe = add(ankle, planeDirection(shinAngle + TOES, spread, side), LENGTH.foot);
    parts[`thigh${name}`] = { points: [hip, knee] };
    parts[`shin${name}`] = { points: [knee, ankle] };
    parts[`foot${name}`] = { points: [ankle, toe] };

    // An arm's direction on this side, tilted for a turn: the right side goes down in a right turn.
    const direction = (v) => {
      const [f, u, r] = unit([v[0], v[1], v[2] * side]);
      return [f, u * ct - r * st, r * ct + u * st];
    };
    const shoulder = [chest[0], chest[1] + 1, side * JOINT.shoulder];
    const fore = direction(blend(ARMS.fore, pose.arms));
    const elbow = add(shoulder, direction(blend(ARMS.upper, pose.arms)), LENGTH.upperArm);
    const wrist = add(elbow, fore, LENGTH.forearm);
    parts[`upperArm${name}`] = { points: [shoulder, elbow] };
    parts[`forearm${name}`] = { points: [elbow, wrist] };
    parts[`hand${name}`] = { points: [add(wrist, fore, LENGTH.hand)], r: 3.6 };
  }
  return parts;
}

/**
 * Turn and flatten the body for one camera.
 * @param {object} model From buildModel().
 * @param {object} view
 * @param {number} view.heading Degrees, + is a right turn.
 * @param {number} [view.tilt=0] Pitch in degrees; + dips the head.
 * @param {number} [view.roll=0] Roll in degrees; + dips the right shoulder.
 * @param {'side'|'top'} [view.camera='side']
 * @param {number} [view.above=0] The side camera looks down on the body by this many degrees (the 3D
 *   jumper is shown that way, see 3d/scene.js; the drawing itself is seen exactly from the side).
 * @returns {Object<string, {points: {x: number, y: number}[], depth: number, r?: number}>}
 *   Screen points (SVG y grows downward) and depth: bigger is nearer the camera.
 */
export function projectModel(model, { heading, tilt = 0, roll = 0, camera = 'side', above = 0 }) {
  const [ca, sa] = [Math.cos(above * RAD), Math.sin(above * RAD)];
  const [ct, st] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD)];
  const [cr, sr] = [Math.cos(roll * RAD), Math.sin(roll * RAD)];
  const [ch, sh] = [Math.cos(heading * RAD), Math.sin(heading * RAD)];
  const toWorld = ([f, u, r]) => {
    const f1 = f * ct + u * st;
    const u1 = u * ct - f * st;
    const u2 = u1 * cr - r * sr;
    const r2 = r * cr + u1 * sr;
    return { X: f1 * ch - r2 * sh, Y: u2, Z: f1 * sh + r2 * ch };
  };
  const out = {};
  for (const [name, part] of Object.entries(model)) {
    const world = part.points.map(toWorld);
    const points = world.map((w) => (camera === 'top' ? { x: w.X, y: w.Z } : { x: w.X, y: w.Z * sa - w.Y * ca }));
    const depths = world.map((w) => (camera === 'top' ? w.Y : w.Z * ca + w.Y * sa));
    // A part marked `under` sits on another's edge when seen from above, and is drawn below it there.
    const depth = depths.reduce((a, b) => a + b, 0) / depths.length - (camera === 'top' ? part.under ?? 0 : 0);
    out[name] = { points, depth, r: part.r };
  }
  return out;
}

/**
 * Shapes in their default stacking order; the frame re-stacks them by depth.
 * [name, tag, class, line width]. The width is both how thick a part is drawn and how
 * thick it is for the air dots (see bodyCapsules), so the two always match.
 */
const SHAPES = Object.freeze([
  ['thighL', 'path', 'ff-suit', 8.5], ['shinL', 'path', 'ff-suit', 7.5], ['footL', 'path', 'ff-boot', 6.5],
  ['upperArmL', 'path', 'ff-suit', 6.5], ['forearmL', 'path', 'ff-suit', 5.5], ['handL', 'circle', 'ff-glove'],
  ['hips', 'path', 'ff-suit', 10], ['spine', 'path', 'ff-suit', 11], ['shoulders', 'path', 'ff-suit', 10],
  ['container', 'path', 'ff-container', 6], ['head', 'circle', 'ff-helmet'], ['visor', 'circle', 'ff-visor'],
  ['thighR', 'path', 'ff-suit', 8.5], ['shinR', 'path', 'ff-suit', 7.5], ['footR', 'path', 'ff-boot', 6.5],
  ['upperArmR', 'path', 'ff-suit', 6.5], ['forearmR', 'path', 'ff-suit', 5.5], ['handR', 'circle', 'ff-glove'],
]);
const WIDTH = Object.fromEntries(SHAPES.filter((s) => s[3]).map(([name, , , width]) => [name, width]));
const ORDER = Object.fromEntries(SHAPES.map(([name], order) => [name, order]));

/** Points along the spine's curve (a quadratic through its control point). */
function curvePoints([a, c, b], steps = 6) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  });
}

/**
 * The drawn body as capsules for the air dots (see air.js): each part's line with half its
 * width, the head and hands as circles, in scene units.
 * @param {object} parts From projectModel() with the side camera.
 * @param {{x: number, y?: number, size: number}} placement Where and how big the figure is drawn.
 */
export function bodyCapsules(parts, { x, y = 0, size }) {
  const at = (p) => ({ x: x + p.x * size, y: y + p.y * size });
  const capsules = [];
  const line = (points, r) => {
    for (let i = 0; i + 1 < points.length; i += 1) {
      const a = at(points[i]);
      const b = at(points[i + 1]);
      capsules.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, r });
    }
  };
  for (const [name, part] of Object.entries(parts)) {
    if (name === 'visor') continue; // on the helmet
    if (part.r) {
      const c = at(part.points[0]);
      capsules.push({ ax: c.x, ay: c.y, bx: c.x, by: c.y, r: part.r * size });
    } else if (name === 'spine') {
      line(curvePoints(part.points), (WIDTH.spine / 2) * size);
    } else if (name === 'container') {
      line([...part.points, part.points[0]], (WIDTH.container / 2) * size);
    } else {
      line(part.points, (WIDTH[name] / 2) * size);
    }
  }
  return capsules;
}
/** Parts behind the body by more than this are shaded darker. */
const FAR_DEPTH = -2;
/** The visor goes under the helmet once it is this far behind the helmet's middle. */
const VISOR_BEHIND = 1;
/**
 * A figure that is being redrawn keeps the visor on the side it was until it is this much past
 * that line, either way: a flat body rocks, and at rest near the line the rock alone would send
 * the visor under and over the helmet on every swing.
 */
const VISOR_SLACK = 0.25;

const fmt = (n) => n.toFixed(1);
function pathData(name, points) {
  if (name === 'spine') {
    const [a, c, b] = points;
    return `M${fmt(a.x)} ${fmt(a.y)} Q${fmt(c.x)} ${fmt(c.y)} ${fmt(b.x)} ${fmt(b.y)}`;
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${fmt(p.x)} ${fmt(p.y)}`).join(' ');
  return name === 'container' ? `${d} Z` : d;
}

/**
 * One frame of the figure: for every shape, what it shows (its attributes, and whether it is
 * shaded as far), and the order to stack them in, bottom first. Nearer parts go on top; small
 * depth differences keep the default order, so nothing flickers.
 * The visor goes with the helmet: right on top of it while the face is toward the camera or
 * side-on, right under it once the face has turned away (and always under it from above).
 * Stacked by its own depth it blinked against the helmet as the jumper turned.
 * @param {object} parts From projectModel().
 * @param {boolean} [visorWasOver] Where the visor was in this figure's last frame, if it had one.
 * @returns {{shapes: object[], sorted: object[], visorOver: boolean}}
 */
function frameShapes(parts, visorWasOver) {
  const shapes = SHAPES.map(([name, tag, className, width], order) => {
    const part = parts[name];
    const attrs = part.r
      ? { cx: fmt(part.points[0].x), cy: fmt(part.points[0].y), r: String(part.r) }
      : { d: pathData(name, part.points) };
    return { tag, className, width, order, depth: part.depth, far: part.depth < FAR_DEPTH, attrs };
  });
  const { [ORDER.head]: head, [ORDER.visor]: visor } = shapes;
  const sorted = shapes.filter((shape) => shape !== visor)
    .sort((a, b) => Math.round(a.depth / 2) - Math.round(b.depth / 2) || a.order - b.order);
  const slack = visorWasOver === undefined ? 0 : visorWasOver ? VISOR_SLACK : -VISOR_SLACK;
  const visorOver = visor.depth >= head.depth - VISOR_BEHIND - slack;
  sorted.splice(sorted.indexOf(head) + (visorOver ? 1 : 0), 0, visor);
  return { shapes, sorted, visorOver };
}

/** The view of a frame as projectModel() takes it: `rock` is a roll, for wobbling. */
const cameraView = (kind, { heading = 0, tilt = 0, rock = 0, above = 0 }) => ({ heading, tilt, roll: rock, camera: kind, above: kind === 'side' ? above : 0 });
const placement = (x, y, size) => `translate(${fmt(x)} ${fmt(y)}) scale(${size})`;

/**
 * The figure as SVG text: the same shapes, in the same order, that JumperFigure draws for this
 * pose and view (a test compares the two).
 * @param {'side'|'top'} kind The camera.
 * @param {number} size Drawing scale.
 * @param {object} pose See buildModel.
 * @param {object} [view] As JumperFigure.update takes it.
 */
export function figureMarkup(kind, size, pose, { x = 0, y = 0, ...view } = {}) {
  const { sorted } = frameShapes(projectModel(buildModel(pose), cameraView(kind, view)));
  const shapes = sorted.map(({ tag, className, width, far, attrs }) => {
    const all = { class: far ? `${className} is-far` : className, ...(width ? { 'stroke-width': width } : {}), ...attrs };
    return `<${tag}${Object.entries(all).map(([name, value]) => ` ${name}="${value}"`).join('')}/>`;
  });
  return `<g class="ff-jumper ff-jumper-${kind}" transform="${placement(x, y, size)}">${shapes.join('')}</g>`;
}

export class JumperFigure {
  /**
   * @param {'side'|'top'} camera
   * @param {number} size Drawing scale.
   */
  constructor(camera = 'side', size = 1) {
    this.camera = camera;
    this.size = size;
    this.node = document.createElementNS(SVG_NS, 'g');
    this.node.setAttribute('class', `ff-jumper ff-jumper-${camera}`);
    this.nodes = SHAPES.map(([, tag, className, width]) => {
      const node = document.createElementNS(SVG_NS, tag);
      node.setAttribute('class', className);
      if (width) node.setAttribute('stroke-width', width);
      this.node.append(node);
      return node;
    });
    this.stack = '';
  }

  /**
   * Draw one frame.
   * @param {object} pose Eased pose (see buildModel).
   * @param {object} view
   * @param {number} view.x Position in the scene.
   * @param {number} [view.y] Up/down position in the scene (grows downward).
   * @param {number} view.heading Degrees.
   * @param {number} view.tilt Pitch in degrees; + dips the head.
   * @param {number} view.rock Extra roll in degrees, for wobbling.
   * @param {number} [view.above] Degrees the side camera looks down by (see projectModel).
   */
  update(pose, { x = 0, y = 0, ...view }) {
    // The body stays level in a turn: only the head and the arms move (see buildModel).
    const parts = projectModel(buildModel(pose), cameraView(this.camera, view));
    this.parts = parts;
    this.x = x;
    this.y = y;
    const { shapes, sorted, visorOver } = frameShapes(parts, this.visorOver);
    this.visorOver = visorOver;
    for (const shape of shapes) {
      const node = this.nodes[shape.order];
      for (const [name, value] of Object.entries(shape.attrs)) node.setAttribute(name, value);
      node.classList.toggle('is-far', shape.far);
    }
    const stack = sorted.map((s) => s.order).join(',');
    if (stack !== this.stack) {
      this.stack = stack;
      this.node.append(...sorted.map((s) => this.nodes[s.order]));
    }
    this.node.setAttribute('transform', placement(x, y, this.size));
  }

  /** The body as drawn in the last frame, as capsules for the air dots. */
  capsules() {
    return this.parts ? bodyCapsules(this.parts, { x: this.x, y: this.y, size: this.size }) : [];
  }
}
