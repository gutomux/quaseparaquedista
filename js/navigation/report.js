/**
 * The report after landing: what went well and what to work on.
 * Pure function of the finished flight, so the grading can be tested.
 */
import { METHODS, inUnit, withinReach } from './pattern.js';

/** Landing distance grades, best first; each method gives the distances, in its own unit. */
export const LANDING_GRADES = Object.freeze(['legendary', 'great', 'goal']);

/**
 * A right turn in the pattern is a mistake only when it really changes direction: at least this
 * many degrees (a 90° turn that ends a little short still counts). Smaller ones are corrections.
 * Right holds close together (less than `mergeS` seconds of straight flight between them) add up,
 * so a 90° turn made in a few taps still counts.
 */
export const RIGHT_TURN = Object.freeze({ minDeg: 70, mergeS: 2 });

/**
 * A turn started below LOW_TURN_FT (300 ft) is a serious mistake from this many degrees on, either way:
 * the canopy dives and speeds up, and can't flare well, so the landing can hurt. Smaller ones are
 * the gentle corrections allowed on final. Holds the same way close together add up.
 */
export const LOW_TURN = Object.freeze({ minDeg: 45, mergeS: 2 });

/**
 * Holds the same way (`dir`, or either way if null) close together, added up from `key`
 * (degrees), keeping those of at least `minDeg`.
 */
function sumTurns(turns, { dir, key, minDeg, mergeS }) {
  const groups = [];
  let current = null;
  for (const t of turns) {
    if (dir !== null && t.dir !== dir) {
      current = null;
      continue;
    }
    if (current && current.dir === t.dir && t.start - current.end < mergeS) {
      current.deg += t[key] || 0;
      current.end = t.end ?? t.start;
    } else {
      current = { dir: t.dir, deg: t[key] || 0, end: t.end ?? t.start };
      groups.push(current);
    }
  }
  return groups.filter((g) => g.deg >= minDeg).map((g) => ({ dir: g.dir, deg: Math.round(g.deg) }));
}

/** The right turns in the pattern that count as mistakes, each with its total degrees. */
export function patternRightTurns(turns) {
  return sumTurns(turns, { dir: 1, key: 'patternDeg', ...RIGHT_TURN });
}

/** The sharp turns started below 300 ft (either way), each with its direction and total degrees. */
export function lowTurns(turns) {
  return sumTurns(turns, { dir: null, key: 'lowDeg', ...LOW_TURN });
}

/** The grade for a landing `dist` from the target, in the method's unit (meters for the CBPq, feet for the USPA). */
export function landingGrade(dist, method = METHODS.cbpq) {
  return LANDING_GRADES.find((grade) => dist <= method.distance[grade]) || 'missed';
}

/**
 * @param {number|null} flareAltFt Where the flare held at touchdown started.
 * @param {boolean} [released] A flare was held but let go before touchdown.
 * @param {object} [method] Its flare window: 5 to 8 ft for the CBPq, 9 to 13 ft for the USPA.
 */
export function flareGrade(flareAltFt, released = false, method = METHODS.cbpq) {
  if (flareAltFt === null || flareAltFt === undefined) return released ? 'released' : 'none';
  if (flareAltFt > method.flare.highFt) return 'high';
  if (flareAltFt < method.flare.lowFt) return 'low';
  return 'good';
}

/**
 * @param {object} flight A landed flight from flight.js, graded by its method.
 * @returns {{unit: string, points: Array<{name: string, targetFt: number, reached: boolean, dist: number|null, distM: number|null, altFt: number|null}>,
 *   rightTurns: number, lowTurns: number, flare: string, flareAltFt: number|null, landing: {dist: number, distM: number, grade: string}, clean: boolean}}
 *   unit: the method's distance unit ('m' or 'ft'); each `dist` is in it, rounded as shown (and
 *   graded as shown), `distM` in meters.
 *   rightTurns: right turns in the pattern (small corrections don't count, see RIGHT_TURN).
 *   lowTurns: sharp turns started below 300 ft (see LOW_TURN).
 *   clean: every point reached, no right turn in the pattern, no sharp turn low, flare on time.
 */
export function buildReport(flight) {
  const { method } = flight;
  const points = ['A', 'B', 'C'].map((name) => {
    const pass = flight.passes[name];
    return {
      name,
      targetFt: method.altitudesFt[name],
      reached: Boolean(pass) && withinReach(pass.distM, method),
      dist: pass ? inUnit(pass.distM, method) : null,
      distM: pass ? Math.round(pass.distM) : null,
      altFt: pass ? Math.round(pass.altFt) : null,
    };
  });
  const rightTurns = patternRightTurns(flight.turns).length;
  const low = lowTurns(flight.turns).length;
  const flare = flareGrade(flight.flareAltFt, flight.flareReleased, method);
  const distM = flight.landing ? flight.landing.distM : Infinity;
  const dist = Number.isFinite(distM) ? inUnit(distM, method) : Infinity;
  const landing = { dist, distM: Math.round(distM), grade: landingGrade(dist, method) };
  return {
    unit: method.distance.unit,
    points,
    rightTurns,
    lowTurns: low,
    flare,
    flareAltFt: flight.flareAltFt === null ? null : Math.round(flight.flareAltFt * 10) / 10,
    landing,
    clean: points.every((p) => p.reached) && rightTurns === 0 && low === 0 && flare === 'good',
  };
}
