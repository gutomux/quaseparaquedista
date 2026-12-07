/**
 * The 3-ring guide's calculator (tres-argolas.html): pick the force on one riser and see how much
 * each stage of the 3-ring release holds, down to the cable.
 *
 * It uses Bill Booth's own figures for the original large rings ("The Booth 3-Ring Release",
 * 1982): each riser ring is a 10-to-1 lever and the locking loop a 2-to-1 pulley, 200 to 1 in all.
 * The page explains next to it that real mini rings measure less (about 117 to 1 in Aerodyne's tests).
 */

/** Riser → small ring → loop → cable: the middle ring and the small ring as levers, then the loop as a pulley. */
export const BOOTH_STAGES = Object.freeze([10, 10, 2]);

/** The force held at each point, from the riser to the cable, in the unit of the load. */
export function ringForces(load, stages = BOOTH_STAGES) {
  const forces = [load];
  for (const ratio of stages) forces.push(forces[forces.length - 1] / ratio);
  return forces;
}

/** Whole numbers for big forces, decimals for small ones, so 0.23 kgf doesn't show as 0. */
export function formatForce(value, lang) {
  const digits = value >= 10 ? 0 : value >= 1 ? 1 : 2;
  return new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/**
 * Wires the calculator: the slider (input[type=range]), the example buttons ([data-load-preset])
 * and one row per stage ([data-stage], with a bar <i> and a [data-value]).
 */
export function mountForceCalculator(root, lang) {
  const input = root.querySelector('input[type="range"]');
  const loadOut = root.querySelector('[data-load]');
  const rows = [...root.querySelectorAll('[data-stage]')];
  const draw = () => {
    const forces = ringForces(Number(input.value));
    loadOut.textContent = `${formatForce(forces[0], lang)} kgf`;
    rows.forEach((row, i) => {
      row.querySelector('[data-value]').textContent = `${formatForce(forces[i], lang)} kgf`;
      // At least a sliver, so the tiny last stages still show a bar.
      row.querySelector('i').style.width = `${Math.max(1.5, (forces[i] / forces[0]) * 100)}%`;
    });
  };
  input.addEventListener('input', draw);
  root.querySelectorAll('[data-load-preset]').forEach((button) => button.addEventListener('click', () => {
    input.value = button.dataset.loadPreset;
    draw();
  }));
  draw();
}
