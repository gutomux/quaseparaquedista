/**
 * Draws the AAD guide's schematics (aad.html): the reserve's part of the container, cut through
 * from behind, as the AAD opens it (section 1), and the control unit switched on and off (section 5).
 *
 * Run `node scripts/draw-aad.mjs` to rewrite the drawings in aad.html, between its
 * <!-- drawing:name --> and <!-- /drawing:name --> markers. A test checks the page matches.
 *
 * The container, as in the CYPRES 2 and Vigil Cuatro manuals: the reserve sits in its bag at the
 * bottom of the tray, the spring pilot chute is squashed on top of it, and the flaps close over
 * them. The closing loop comes up from the bottom of the tray, through the bag, the pilot chute,
 * the cutter and the flaps' grommets, and the reserve pin goes through its end. The AAD cuts the
 * loop; the flaps come free and the spring throws the pilot chute out. Where the cutter sits
 * changes from one container to another: here it is just under the flaps.
 *
 * Colors and line styles are CSS classes (css/aad.css), so they follow the theme; labels are
 * filled from the i18n files (data-i18n).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const PAGE = new URL('../aad.html', import.meta.url);

/** The container, cut through (x grows right, y grows down). */
export const CONTAINER = Object.freeze({
  tray: { left: 23, right: 117, top: 66, bottom: 191 },
  bag: { x: 31, y: 124, width: 78, height: 62 },
  spring: { top: 96, bottom: 122, left: 44, right: 96, turns: 8 },
  cap: { x: 36, y: 88, width: 68, height: 8 },
  cutter: { x: 62, y: 74, width: 16, height: 11 },
  loopX: 70,
  eye: { cy: 54, rx: 3.6, ry: 5 },
  pin: { from: 58, to: 92, y: 54 },
});

const r1 = (n) => Math.round(n * 10) / 10;
const attrs = (a) => Object.entries(a).map(([k, v]) => ` ${k}="${typeof v === 'number' ? r1(v) : v}"`).join('');
const tag = (name, a, text) => (text === undefined ? `<${name}${attrs(a)}/>` : `<${name}${attrs(a)}>${text}</${name}>`);

/** A label (its i18n key) with a leader line to the point it names, as in the 3-ring drawings. */
function label(key, [px, py], y, x = 142) {
  return tag('path', { class: 'a-leader', d: `M${x - 5} ${r1(y - 4)}L${r1(px)} ${r1(py)}` })
    + tag('circle', { class: 'a-dot', cx: px, cy: py, r: 2 })
    + tag('text', { class: 'a-label', x, y, 'data-i18n': key }, '');
}

/** The spring, squashed or stretched between two heights: a zigzag seen from the side. */
function spring(top, bottom, left, right, turns) {
  const points = Array.from({ length: turns + 1 }, (_, i) => `${i % 2 ? right : left} ${r1(bottom - ((bottom - top) * i) / turns)}`);
  return tag('path', { class: 'a-spring', d: `M${points.join('L')}` });
}

/** The tray, the reserve in its bag, and the loop's bottom, which every stage shares. */
function base() {
  const { tray, bag, loopX } = CONTAINER;
  const folds = [140, 154, 168].map((y) => `M${bag.x + 6} ${y}H${bag.x + bag.width - 6}`).join('');
  return tag('path', { class: 'a-tray', d: `M${tray.left} ${tray.top}V${tray.bottom}H${tray.right}V${tray.top}` })
    + tag('rect', { class: 'a-bag', ...bag, rx: 6 })
    + tag('path', { class: 'a-bag-fold', d: folds })
    + tag('circle', { class: 'a-grommet', cx: loopX, cy: bag.y, r: 3.2 });
}

/** The flaps closed over the pilot chute, overlapping at the loop. */
function closedFlaps() {
  const { tray, loopX } = CONTAINER;
  return tag('path', { class: 'a-flap', d: `M${tray.left} ${tray.top}C40 62 58 64 ${loopX + 6} 70` })
    + tag('path', { class: 'a-flap', d: `M${tray.right} ${tray.top}C100 62 82 64 ${loopX - 6} 70` })
    + tag('circle', { class: 'a-grommet', cx: loopX, cy: 68.5, r: 3 });
}

/** The loop as a cord (outline, then its light middle), with the eye the pin goes through. */
function loop(d) {
  return tag('path', { class: 'a-loop-o', d }) + tag('path', { class: 'a-loop-b', d });
}

function closedStage({ cut = false } = {}) {
  const { spring: s, cap, cutter, loopX, eye, pin } = CONTAINER;
  // When the cutter fires, the cord parts inside it and its two ends spring apart a little.
  const below = `M${loopX} ${CONTAINER.tray.bottom - 3}V${cut ? cutter.y + cutter.height + 3 : cutter.y + 2}`;
  const above = `M${loopX} ${cut ? cutter.y - 3 : cutter.y + 2}V${eye.cy + eye.ry - 0.5}`;
  const eyePath = `M${loopX} ${eye.cy + eye.ry}a${eye.rx} ${eye.ry} 0 1 1 0.01 0`;
  return base()
    + spring(s.top, s.bottom, s.left, s.right, s.turns)
    + tag('rect', { class: 'a-cap', ...cap, rx: 3 })
    + loop(below)
    + tag('rect', { class: 'a-cutter', ...cutter, rx: 2.5 })
    + tag('path', { class: 'a-cutter-h', d: `M${cutter.x + 3} ${cutter.y + 2.5}H${cutter.x + cutter.width - 3}` })
    + closedFlaps()
    + loop(above + eyePath)
    + tag('path', { class: 'a-pin-o', d: `M${pin.from} ${pin.y}H${pin.to}` })
    + tag('path', { class: 'a-pin', d: `M${pin.from} ${pin.y}H${pin.to}` })
    + tag('circle', { class: 'a-pin-ring', cx: pin.to + 4.5, cy: pin.y, r: 4.5 })
    + (cut ? burst(cutter.x + cutter.width / 2, cutter.y + cutter.height / 2) : '');
}

/** A red burst where the cutter fires. */
function burst(cx, cy) {
  const points = Array.from({ length: 16 }, (_, k) => {
    const r = k % 2 ? 5 : 13;
    const a = (Math.PI * k) / 8;
    return `${r1(cx + r * Math.sin(a))} ${r1(cy - r * Math.cos(a))}`;
  });
  return tag('path', { class: 'a-burst', d: `M${points.join('L')}Z` });
}

function openStage() {
  const { tray, bag, loopX } = CONTAINER;
  // The flaps thrown open, the pilot chute out on its stretched spring, the bridle down to the bag.
  const flaps = tag('path', { class: 'a-flap', d: `M${tray.left} ${tray.top}C18 50 13 38 6 27` })
    + tag('path', { class: 'a-flap', d: `M${tray.right} ${tray.top}C122 50 127 38 134 27` });
  const canopy = tag('path', { class: 'a-pc', d: 'M42 40C44 12 96 12 98 40C90 36 80 35 70 35C60 35 50 36 42 40Z' })
    + tag('path', { class: 'a-pc-mesh', d: 'M48 37L70 48M58 35.5L70 48M70 35L70 48M82 35.5L70 48M92 37L70 48' });
  const bridle = tag('path', { class: 'a-bridle', d: `M70 48C68 72 73 96 ${loopX} ${bag.y - 3}` });
  const arrow = tag('path', { class: 'a-arrow', d: 'M112 58C116 44 114 30 106 20' })
    + tag('path', { class: 'a-arrow-head', d: 'M106 20L106.6 30.3L114.4 26.1Z' });
  return base()
    + loop(`M${loopX} ${tray.bottom - 3}V${bag.y - 8}`)
    + bridle
    + spring(36, 48, 56, 84, 4)
    + canopy
    + flaps
    + arrow;
}

/** The control unit (schematic): display, button and light; the display blank when it is off. */
function unit({ on, labels }) {
  const body = tag('rect', { class: 'u-body', x: 10, y: 14, width: 124, height: 56, rx: 10 })
    + tag('rect', { class: on ? 'u-lcd-on' : 'u-lcd-off', x: 22, y: 26, width: 62, height: 32, rx: 3 })
    + (on ? tag('text', { class: 'u-digit', x: 53, y: 50, 'text-anchor': 'middle' }, '0') : '')
    + tag('circle', { class: 'u-led', cx: 97, cy: 24, r: 3 })
    + tag('circle', { class: 'u-button', cx: 112, cy: 44, r: 13 })
    + tag('path', { class: 'u-button-h', d: 'M104 38A10 10 0 0 1 118 35' });
  if (!labels) return body;
  return body
    + label('aad.use.check.labels.light', [97, 24], 22, 150)
    + label('aad.use.check.labels.button', [118, 50], 46, 150)
    + label('aad.use.check.labels.display', [80, 56], 70, 150);
}

const CUT = 'aad.what.cut.labels';

/** Every drawing, by its marker's name. */
export function drawings() {
  const { cap, cutter, pin, loopX, bag } = CONTAINER;
  const svg = (viewBox, body, cls) => `<svg class="${cls}" viewBox="${viewBox}" aria-hidden="true">${body}</svg>`;
  return {
    'cut-1': svg('0 8 280 190', closedStage()
      + label(`${CUT}.pin`, [pin.to - 4, pin.y], 50)
      + label(`${CUT}.flaps`, [108, 64.5], 70)
      + label(`${CUT}.cutter`, [cutter.x + cutter.width, cutter.y + 6], 88)
      + label(`${CUT}.pc`, [cap.x + cap.width - 4, cap.y + 4], 106)
      + label(`${CUT}.loop`, [loopX + 1.5, 150], 148)
      + label(`${CUT}.reserve`, [bag.x + bag.width - 6, 172], 176), 'aad-cut'),
    'cut-2': svg('0 8 140 190', closedStage({ cut: true }), 'aad-cut'),
    'cut-3': svg('0 8 140 190', openStage(), 'aad-cut'),
    'unit-on': svg('0 0 214 84', unit({ on: true, labels: true }), 'aad-unit'),
    'unit-off': svg('0 0 144 84', unit({ on: false }), 'aad-unit'),
  };
}

/** The page with its drawings replaced by these. */
export function render(html, all = drawings()) {
  let out = html;
  for (const [name, svg] of Object.entries(all)) {
    const re = new RegExp(`(<!-- drawing:${name} -->\\n)[\\s\\S]*?(<!-- /drawing:${name} -->)`);
    if (!re.test(out)) throw new Error(`aad.html has no marker for "${name}"`);
    out = out.replace(re, `$1${svg}\n$2`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await readFile(PAGE, 'utf8');
  await writeFile(PAGE, render(html));
  // The drawings' labels are texts: write them in, and the English copy of the page.
  (await import('./build-pages.mjs')).writeAll();
  console.log('Drawings written to aad.html and its English copy');
}
