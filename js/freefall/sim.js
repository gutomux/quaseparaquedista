/**
 * Freefall body-position rules.
 *
 * Pure functions only: no DOM access, no animation loop. A pose goes in,
 * its effects come out, and step() moves the jumper forward in time.
 * The effects follow standard AFF belly-flying teaching and are deliberately
 * simplified; tune the numbers in EFFECT if needed.
 */

/**
 * Every toggle button. Buttons in the same group are opposites, so only one
 * of them can be on at a time. value is the direction within the group.
 * legs: +1 stretched, -1 tucked. arms: +1 swept back, -1 reaching forward.
 * arch: +1 more arch, -1 flat. turn: +1 right (right arm down, left arm up), -1 left.
 */
export const CONTROLS = Object.freeze([
  { id: 'legsStretch', group: 'legs', value: 1 },
  { id: 'legsTuck', group: 'legs', value: -1 },
  { id: 'armsForward', group: 'arms', value: -1 },
  { id: 'armsBack', group: 'arms', value: 1 },
  { id: 'archMore', group: 'arch', value: 1 },
  { id: 'archFlat', group: 'arch', value: -1 },
  { id: 'dipLeft', group: 'turn', value: -1 },
  { id: 'dipRight', group: 'turn', value: 1 },
]);

export const GROUPS = Object.freeze(['legs', 'arms', 'arch', 'turn']);

/** Box position: everything neutral. */
export const NEUTRAL = Object.freeze({ legs: 0, arms: 0, arch: 0, turn: 0 });

/** How strongly each group changes the flight. */
export const EFFECT = Object.freeze({
  /** Forward drift per unit of legs or arms (legs and arms add up; max 1). */
  driftPerLimb: 0.5,
  /**
   * Fall rate change, relative to 1 (neutral). Faster: more arch, or legs tucked with arms
   * pulled back (less body in the wind). Slower: a flat body, or legs stretched with arms
   * forward (more body in the wind). The limb combinations count the same as the arch.
   */
  fallFaster: 0.3,
  fallSlower: 0.25,
  /** Heading change in degrees per second in a turn. */
  turnDegPerSecond: 90,
  /** How long the flight takes to settle into a new pose, in seconds. */
  settleSeconds: 0.6,
});

/**
 * Scene speeds, in scene units per second (the scene is 400 × 260).
 * The air must stay clearly faster than the jumper's own up/down movement, even in the
 * slowest position, or the body seems carried along by the air (a test checks this).
 */
export const SPEED = Object.freeze({
  /** Sideways drift at full drift (legs and arms both pushing). */
  drift: 60,
  /** Up/down movement per unit of fall rate away from neutral (arching more: 0.3 × 160 = 48). */
  fall: 160,
  /** The air rising past the jumper at the neutral fall rate, for the nearest dots. */
  air: 520,
  /**
   * The air never slows below this share of its neutral speed. Only the slowest position
   * (legs and arms stretched, de-arched: fall rate 0.5) reaches it; there the air stays
   * 40% faster than the fall rate alone would make it.
   */
  airMinRate: 0.7,
});

/** Air speed for a fall rate: follows the fall rate, but never below SPEED.airMinRate. */
export function airSpeed(fallRate) {
  return SPEED.air * Math.max(fallRate, SPEED.airMinRate);
}

/** Turn a control on, or off if it is already on. Its opposite turns off. */
export function toggle(pose, id) {
  const control = CONTROLS.find((c) => c.id === id);
  if (!control) throw new Error(`Unknown control "${id}".`);
  const current = pose[control.group];
  return { ...pose, [control.group]: current === control.value ? 0 : control.value };
}

/** Is this control on in the pose? */
export function isOn(pose, id) {
  const control = CONTROLS.find((c) => c.id === id);
  return Boolean(control) && pose[control.group] === control.value;
}

/**
 * Combinations with an extra explanation, most specific first; only the first match is shown.
 * Other controls may be on too.
 */
export const COMBOS = Object.freeze([
  { id: 'slowFall', controls: ['legsStretch', 'armsForward', 'archFlat'] },
  { id: 'moreArea', controls: ['legsStretch', 'armsForward'] },
]);

/** The combination note for a pose, or null. */
export function comboNote(pose) {
  return COMBOS.find((combo) => combo.controls.every((id) => isOn(pose, id)))?.id ?? null;
}

/**
 * What to explain after a control is pressed (on phones, in the strip under the scene): the control
 * just turned on, or the combination's result when that completes one; after turning one off, the
 * combination still formed, or else the latest control still on; with none on, the neutral position.
 * @param {string[]} order The controls on before the press, in the order they were turned on.
 * @returns {{order: string[], key: string}} The controls on now, in that order, and the text to show:
 *   'combos.<id>' or 'explain.<id>' (under freefall. in the i18n files).
 */
export function latestChange(order, before, after, id) {
  const on = isOn(after, id);
  const next = [...order.filter((c) => c !== id && isOn(after, c)), ...(on ? [id] : [])];
  const combo = comboNote(after);
  if (combo && (!on || combo !== comboNote(before))) return { order: next, key: `combos.${combo}` };
  return { order: next, key: `explain.${on ? id : next.at(-1) ?? 'neutral'}` };
}

/** Ids of the controls that are on, in button order. */
export function activeControls(pose) {
  return CONTROLS.filter((c) => pose[c.group] === c.value).map((c) => c.id);
}

/**
 * What a pose does.
 * @returns {{drift: number, fallRate: number, turnRate: number, wobble: number}}
 *   drift: -1 (backward) to 1 (forward), along the jumper's heading.
 *   fallRate: relative to neutral (1). turnRate: degrees per second, + is right.
 *   wobble: 0 (stable) to 1 (rocking), only when flat.
 */
/** Legs stretched with arms forward: 1 when fully on (values may be in between while easing). */
const spreadOut = (pose) => Math.max(pose.legs, 0) * Math.max(-pose.arms, 0);
/** Legs tucked with arms pulled back. */
const tuckedIn = (pose) => Math.max(-pose.legs, 0) * Math.max(pose.arms, 0);

export function effects(pose) {
  return {
    drift: (pose.legs + pose.arms) * EFFECT.driftPerLimb,
    fallRate: 1 + pose.arch * (pose.arch > 0 ? EFFECT.fallFaster : EFFECT.fallSlower)
      - spreadOut(pose) * EFFECT.fallSlower
      + tuckedIn(pose) * EFFECT.fallFaster,
    turnRate: pose.turn * EFFECT.turnDegPerSecond,
    wobble: pose.arch < 0 ? 1 : 0,
  };
}

/** Words for how a pose moves the jumper (sideways, faster/slower fall, turn), as keys the view can translate. */
export function describe(pose) {
  const { drift, turnRate, fallRate } = effects(pose);
  const sign = (n) => (n > 0 ? 1 : n < 0 ? -1 : 0);
  return {
    move: ['backward', 'still', 'forward'][sign(drift) + 1],
    // Any change of fall rate (arch, or legs and arms together) moves the jumper down or up the window.
    fall: ['slower', null, 'faster'][sign(fallRate - 1) + 1],
    turn: ['left', null, 'right'][sign(turnRate) + 1],
  };
}

/** Move value a toward b, settling in about `seconds`. */
function approach(a, b, dt, seconds) {
  return b + (a - b) * Math.exp(-dt / Math.max(seconds / 3, 1e-6));
}

/** The time a frame may cover, in seconds (see frameSeconds). */
export const FRAME = Object.freeze({
  /** Longest step, so a hidden tab doesn't make the jumper jump when it comes back. */
  longest: 0.05,
  /** A settle frame: long enough to move the body all the way into its pose. */
  settle: 1,
});

/**
 * The time one frame of the page covers: the time since the last frame, but never less than
 * none (a frame's time can be a little before the time noted on the last one, as on the first
 * frame after the page loads) and never more than FRAME.longest. A settle frame (on load, or a
 * change while paused) is one long step instead.
 * @param {number|null} last When the last frame was, in milliseconds; null if there was none.
 * @param {number} now This frame's time, in milliseconds.
 * @param {boolean} [settle=false]
 * @returns {number} Seconds.
 */
export function frameSeconds(last, now, settle = false) {
  if (settle) return FRAME.settle;
  return Math.max(0, Math.min(last === null ? 0 : (now - last) / 1000, FRAME.longest));
}

/** How the drawn body follows the buttons (see follow). */
export const FOLLOW = Object.freeze({
  /** The limbs take about this many seconds to settle into a new pose. */
  poseSeconds: 0.3,
  /** The head takes this many seconds to turn from straight ahead to looking into the turn. */
  lookSeconds: 0.3,
  /** The arms move once the head is this close to where it is going (1 is a full look to one side). */
  lookDone: 0.1,
});

/**
 * Move the drawn pose toward the buttons' pose. Legs, arms and arch ease in about `seconds`.
 * A turn is taught in this order: look where you want to go, then move the arms. So the head
 * (look) turns first, at a steady speed, and the arms (turn) follow only once it is looking that
 * way; until then the jumper keeps flying straight. Ending a turn needs no look first: the arms
 * level at once, and the head comes back.
 * @param {object} shown The pose as drawn: a pose, plus look (-1 left to 1 right).
 * @param {object} pose The buttons' pose.
 * @param {number} dt Seconds. Less than none counts as none: nothing moves backward.
 * @param {number} [seconds] How long the limbs take to settle into a new pose.
 * @returns {{shown: object, flown: object}} The pose to draw now, and the pose being flown (for
 *   step()): the buttons' pose, its turn held back until the head has looked.
 */
export function follow(shown, pose, dt, seconds = FOLLOW.poseSeconds) {
  const time = Math.max(dt, 0);
  const from = shown.look ?? shown.turn;
  const reach = time / FOLLOW.lookSeconds;
  const look = from + Math.max(-reach, Math.min(reach, pose.turn - from));
  const flown = { ...pose, turn: Math.abs(pose.turn - look) <= FOLLOW.lookDone ? pose.turn : 0 };
  const k = 1 - Math.exp(-time / Math.max(seconds / 3, 1e-6));
  const next = { look };
  for (const key of Object.keys(NEUTRAL)) next[key] = shown[key] + (flown[key] - shown[key]) * k;
  return { shown: next, flown };
}

/** Starting state: centered, heading screen-right, flying neutral. */
export function createState() {
  return { x: 0, y: 0, heading: 0, time: 0, flight: effects(NEUTRAL) };
}

/**
 * Back to the start, for the neutral-position button: centered, heading screen-right, and flying
 * neutral at once, so a turn in progress doesn't carry the jumper off its heading afterwards.
 * The clock keeps running, so the air doesn't jump.
 */
export function resetState(state) {
  return { ...createState(), time: state.time };
}

/**
 * Advance the jumper by dt seconds. The flight eases toward the pose's
 * effects, so changes feel gradual rather than instant.
 * @param {object} state From createState() or a previous step().
 * @param {object} pose
 * @param {number} dt Seconds.
 * @param {number} [speed=1] Drift distance per second at full drift.
 * @param {number} [fallSpeed=0] Up/down distance per second per unit of fall rate away from neutral.
 * @returns {object} New state; x and y are the position in the side view (y grows downward).
 */
export function step(state, pose, dt, speed = 1, fallSpeed = 0) {
  const target = effects(pose);
  const flight = {};
  for (const key of Object.keys(target)) {
    flight[key] = approach(state.flight[key], target[key], dt, EFFECT.settleSeconds);
  }
  const heading = (state.heading + flight.turnRate * dt + 360) % 360;
  const along = Math.cos((heading * Math.PI) / 180);
  return {
    x: state.x + flight.drift * along * speed * dt,
    // Seen from a camera falling at the neutral rate: faster sinks (y grows downward), slower rises.
    y: (state.y ?? 0) + (flight.fallRate - 1) * fallSpeed * dt,
    heading,
    time: state.time + dt,
    flight,
  };
}

/**
 * One frame of the page: the drawn body follows the buttons (follow), and the jumper flies what
 * the body has reached (step), at the scene's speeds. So a turn begins only once the head has
 * looked and the arms move.
 * @param {{shown: object, state: object}} now The pose as drawn, and the jumper's state.
 * @param {object} pose The buttons' pose.
 * @param {number} dt Seconds (see frameSeconds). Less than none counts as none.
 * @param {boolean} [moving=true] False while the scene is paused: the body still takes the pose,
 *   but the jumper stays where it is.
 * @returns {{shown: object, state: object}}
 */
export function advance({ shown, state }, pose, dt, moving = true) {
  const time = Math.max(dt, 0); // nothing moves backward, the clock included
  const next = follow(shown, pose, time);
  return { shown: next.shown, state: moving ? step(state, next.flown, time, SPEED.drift, SPEED.fall) : state };
}
