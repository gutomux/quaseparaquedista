/**
 * Altitudes and speeds in the texts, shown in the units the reader picks: feet and km/h unless
 * they choose others with a units switch (the AAD and RSL guides have one), remembered on the device.
 *
 * A rich text (see view.js) writes a quantity between double braces, with its numbers as the
 * source gives them (no thousands separator, a point for decimals):
 *   {{750 ft|225 m}}           an altitude in feet and in metres, as the manual gives both
 *   {{840-1100 ft|256-335 m}}  a range
 *   {{35 m/s}}                 a speed: km/h and mph are worked out from it
 *   {{46 m/s|102 mph}}         a speed with the mph its source gives (here not 103, as the sum says)
 * A unit left out is worked out from the other one: feet to the nearest 10, metres to the nearest
 * metre, km/h and mph to whole numbers.
 */

/** The units a reader can pick, in the switch's order. */
export const UNITS = Object.freeze({
  altitude: Object.freeze(['ft', 'm']),
  speed: Object.freeze(['kmh', 'mph', 'ms']),
});

export const DEFAULT_UNITS = Object.freeze({ altitude: 'ft', speed: 'kmh' });

/** Where the reader's choice is kept on the device. */
export const UNITS_KEY = 'qp.units';

/** Metres in a foot, and how many of each speed unit make one metre per second. */
const FOOT = 0.3048;
const PER_MS = Object.freeze({ ms: 1, kmh: 3.6, mph: 3600 / 1609.344 });

/** The unit as written in a text → its name here. */
const WRITTEN = Object.freeze({ ft: 'ft', m: 'm', 'm/s': 'ms', 'km/h': 'kmh', mph: 'mph' });
const PART = /^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?\s*(ft|m\/s|km\/h|mph|m)$/;

/** Double braces around a quantity, as written in the texts. */
export const QUANTITY = /\{\{([^{}]+)\}\}/g;

/**
 * "750 ft|225 m" → { kind: 'altitude', values: { ft: [750], m: [225] } };
 * null when it isn't a quantity (an unknown unit, or altitudes and speeds mixed).
 */
export function parseQuantity(spec) {
  const values = {};
  for (const part of String(spec).split('|')) {
    const m = part.trim().match(PART);
    if (!m) return null;
    values[WRITTEN[m[3]]] = m[2] === undefined ? [Number(m[1])] : [Number(m[1]), Number(m[2])];
  }
  const altitude = UNITS.altitude.some((u) => u in values);
  const speed = UNITS.speed.some((u) => u in values);
  if (altitude === speed) return null;
  return { kind: altitude ? 'altitude' : 'speed', values };
}

/** A quantity's numbers in one unit: as written, or worked out from another unit. */
export function valuesIn({ kind, values }, unit) {
  if (values[unit]) return values[unit];
  if (kind === 'altitude') {
    return unit === 'm' ? values.ft.map((ft) => Math.round(ft * FOOT)) : values.m.map((m) => Math.round(m / FOOT / 10) * 10);
  }
  // From m/s when the text gives it (the manuals' own unit), so 46 m/s is 166 km/h, not 102 mph's 164.
  const from = values.ms ? 'ms' : UNITS.speed.find((u) => values[u]);
  return values[from].map((v) => Math.round((v / PER_MS[from]) * PER_MS[unit]));
}

/** An altitude in metres, or a speed in m/s, as a quantity (the chart's numbers). */
export const metres = (m) => ({ kind: 'altitude', values: { m: [m] } });
export const metresPerSecond = (ms) => ({ kind: 'speed', values: { ms: [ms] } });

/**
 * "750 ft", "1.100 pés", "126 km/h", "840–1,100 ft": the number in the reader's language, a
 * non-breaking space, then the unit's short name from the i18n files (units.ft, units.kmh…).
 * @param {object} quantity From parseQuantity().
 * @param {{altitude: string, speed: string}} units
 * @param {Function} t Translator from createTranslator().
 */
export function formatQuantity(quantity, units, t) {
  const unit = units[quantity.kind];
  const number = new Intl.NumberFormat(t('meta.lang'), { maximumFractionDigits: 1 });
  // Word joiners keep a range on one line ("840–1.100 pés" never breaks after its dash).
  return `${valuesIn(quantity, unit).map((v) => number.format(v)).join('\u2060–\u2060')}\u00a0${t(`units.${unit}`)}`;
}

/** The reader's units: what they picked on this device, or feet and km/h. */
export function loadUnits(storage = globalThis.localStorage) {
  let saved = null;
  try {
    saved = JSON.parse(storage.getItem(UNITS_KEY));
  } catch {
    // Nothing saved, or storage blocked: the defaults.
  }
  return {
    altitude: UNITS.altitude.includes(saved?.altitude) ? saved.altitude : DEFAULT_UNITS.altitude,
    speed: UNITS.speed.includes(saved?.speed) ? saved.speed : DEFAULT_UNITS.speed,
  };
}

let current = null;

/** The units the page shows now. */
export function currentUnits() {
  current ??= loadUnits();
  return current;
}

/**
 * Change the units: remember them, rewrite every quantity in the page and tell the page's
 * scripts (the AAD chart and the switches listen for "qp:units" on the document).
 */
export function setUnits(units, t, root = document) {
  current = { ...currentUnits(), ...units };
  try {
    globalThis.localStorage.setItem(UNITS_KEY, JSON.stringify(current));
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
  for (const node of root.querySelectorAll('[data-qty]')) {
    const quantity = parseQuantity(node.dataset.qty);
    if (quantity) node.textContent = formatQuantity(quantity, current, t);
  }
  root.dispatchEvent?.(new CustomEvent('qp:units', { detail: current }));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * A units switch: a row of pills for each kind of quantity the page shows (altitudes in feet or
 * metres, speeds in km/h, mph or m/s). Every switch on the page shows the same choice, and a
 * change rewrites every quantity on the page. Texts from units.switch.* in the i18n files.
 * @param {HTMLElement} root An empty [data-units-switch="<an id for its labels>"]; its
 *   data-units-kinds ("altitude", "altitude speed") picks the rows, every kind by default.
 * @param {Function} t Translator from createTranslator().
 */
export function mountUnitsSwitch(root, t) {
  const kinds = (root.dataset.unitsKinds || Object.keys(UNITS).join(' ')).split(/\s+/).filter((k) => UNITS[k]);
  root.replaceChildren(...kinds.map((kind) => {
    const box = el('div', 'guide-choice');
    const label = el('span', 'guide-choice-label', t(`units.switch.${kind}`));
    label.id = `${root.dataset.unitsSwitch}-${kind}`;
    const row = el('div', 'guide-segments');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-labelledby', label.id);
    for (const unit of UNITS[kind]) {
      const button = el('button', 'guide-segment', t(`units.switch.names.${unit}`));
      button.type = 'button';
      Object.assign(button.dataset, { kind, unit });
      button.addEventListener('click', () => setUnits({ [kind]: unit }, t));
      row.append(button);
    }
    box.append(label, row);
    return box;
  }));
  const mark = () => {
    const units = currentUnits();
    for (const button of root.querySelectorAll('[data-unit]')) button.setAttribute('aria-pressed', String(units[button.dataset.kind] === button.dataset.unit));
  };
  document.addEventListener('qp:units', mark);
  mark();
}

/** Every units switch on the page (see mountUnitsSwitch). */
export function mountUnitsSwitches(doc, t) {
  for (const root of doc.querySelectorAll('[data-units-switch]')) mountUnitsSwitch(root, t);
}
