/**
 * Draws the RSL guide's fixed drawings (rsl-skyhook.html), for section 5, "RSL sozinho × RSL com
 * Skyhook": what a gear check shows at the top of the container, from behind, in three rigs (an RSL
 * alone, with a Collins lanyard, with a Skyhook); the RSL's shackle on the right riser, from the
 * front; and the reserve's part of the container, cut through, without and with the Skyhook.
 * The cutaways themselves are drawn in the browser (js/rsl-scene.js).
 *
 * Run `node scripts/draw-rsl.mjs` to rewrite the drawings in rsl-skyhook.html, between its
 * <!-- drawing:name --> and <!-- /drawing:name --> markers. A test checks the page matches.
 *
 * As on the UPT Vector (the owner's rig, and the 3D gear page): the RSL comes from the right riser
 * over the right shoulder and along the top of the container to the reserve pin, its end tied to the
 * pin's ring; the reserve handle's cable comes over the left shoulder to the top of the pin. With a
 * Collins lanyard, the RSL goes on to a yellow loop on the left riser's cutaway cable, where that cable
 * shows under the left yoke (UPT INSTRUCT-001 p. 4, INSTRUCT-008). With a Skyhook, a red lanyard
 * leaves the RSL beside the pin and goes into the reserve, to a hook on the bridle between the pilot
 * chute and the bag (UPT INSTRUCT-001 pp. 2, 4). Numbers on the drawings match the table under them.
 *
 * Colors and line styles are CSS classes (css/rsl.css), so they follow the theme; words are filled
 * from the i18n files (data-i18n).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { tag } from '../js/rsl-scene.js';

const PAGE = new URL('../rsl-skyhook.html', import.meta.url);

/** The top of the container from behind, in the gear-check drawings (x grows right, y grows down). */
export const CHECK = Object.freeze({
  container: { x: 66, y: 66, w: 168, h: 170 },
  pin: { x: 150, ring: 79, tip: 120 },
  grommet: { x: 150, y: 117 },
  /** Where the RSL's end, the pin's lanyard, the Collins reach and the red lanyard meet, on the top edge. */
  junction: { x: 164, y: 63 },
  /** The left riser's cutaway cable: out of its housing under the left yoke, through the Collins loop, on to the riser. */
  cable: { housing: { x: 112, y: 116 }, from: { x: 104, y: 99 }, loop: { x: 98, y: 84 }, to: { x: 86, y: 52 } },
});

/** A numbered callout: a dark disc with its number, and a leader to the part. */
function callout(n, [cx, cy], [px, py]) {
  return tag('path', { class: 'r-leader', d: `M${cx} ${cy}L${px} ${py}` })
    + tag('circle', { class: 'r-dot', cx: px, cy: py, r: 2.2 })
    + tag('circle', { class: 'r-num', cx, cy, r: 10 })
    + tag('text', { class: 'r-num-text', x: cx, y: cy + 4.5, 'text-anchor': 'middle' }, String(n));
}

/** A lanyard drawn big: a dark edge under a white middle. */
const lanyard = (d) => tag('path', { class: 'r-rsl-o r-big', d }) + tag('path', { class: 'r-rsl r-big', d });

/** The gear-check view: what every version shares, then the RSL's own pieces. */
function check({ collins = false, skyhook = false } = {}) {
  const { container: c, pin, grommet, junction: j, cable } = CHECK;
  // The jumper's back and shoulders, the harness over the shoulders (the yokes), the helmet above.
  let out = tag('path', { class: 'r-suit', d: 'M0 84Q8 44 58 36H242Q292 44 300 84V210H0Z' })
    + tag('circle', { class: 'r-helmet', cx: 150, cy: 4, r: 34 })
    + tag('rect', { class: 'r-container', x: c.x, y: c.y, width: c.w, height: c.h, rx: 14 })
    + tag('path', { class: 'r-web', d: 'M66 86L38 0H78L104 72Z' })
    + tag('path', { class: 'r-web', d: 'M234 86L262 0H222L196 72Z' });
  // The reserve's top flap (a darker tongue the pin holds), its grommet, the loop and the pin upright through it.
  out += tag('path', { class: 'r-topflap', d: 'M112 67H188L182 112Q180 124 170 126H130Q120 124 118 112Z' })
    + tag('circle', { class: 'r-grommet', cx: grommet.x, cy: grommet.y, r: 5 })
    + tag('path', { class: 'r-loop-o', d: `M${grommet.x} ${grommet.y - 2}V104M150 104a4 5.5 0 1 1 0.01 0` })
    + tag('path', { class: 'r-loop-b', d: `M${grommet.x} ${grommet.y - 2}V104M150 104a4 5.5 0 1 1 0.01 0` })
    + tag('path', { class: 'r-pin-o r-big', d: `M${pin.x} ${pin.ring + 4}V${pin.tip}` })
    + tag('path', { class: 'r-pin r-big', d: `M${pin.x} ${pin.ring + 4}V${pin.tip}` })
    + tag('circle', { class: 'r-pin-ring r-big', cx: pin.x, cy: pin.ring, r: 5 });
  // The reserve handle's cable: inside its housing over the left shoulder (dashed), out at the top edge, to the pin's top.
  const ripcord = `M${pin.x} ${pin.ring - 4}C150 66 146 62 136 62L100 61`;
  out += tag('path', { class: 'r-hidden r-hidden-ripcord', d: 'M100 61L66 0' })
    + tag('path', { class: 'r-ripcord-o', d: ripcord }) + tag('path', { class: 'r-ripcord', d: ripcord });
  // The Collins loop's cable: out of its housing under the left yoke, through the loop, on toward the riser.
  if (collins) {
    out += tag('path', { class: 'r-housing', d: `M${cable.housing.x} ${cable.housing.y}L${cable.from.x} ${cable.from.y}` })
      + tag('path', { class: 'r-cable r-big', d: `M${cable.from.x} ${cable.from.y}L${cable.loop.x} ${cable.loop.y}L${cable.to.x} ${cable.to.y}` });
  }
  // The RSL: from the right riser, inside the rig over the right shoulder (dashed), out at the top edge; its end tied to the pin's ring.
  out += tag('path', { class: 'r-hidden', d: 'M236 0L202 62' })
    + lanyard(`M202 62L${j.x} ${j.y}`) + lanyard(`M${j.x} ${j.y}C157 64 153 69 ${pin.x + 2} ${pin.ring - 3}`);
  if (collins) {
    // On along the top edge to the left yoke, ending in the yellow loop around the left cable.
    out += lanyard(`M${j.x} ${j.y}L114 63Q104 64 ${cable.loop.x + 2} ${cable.loop.y - 4}`)
      + tag('ellipse', { class: 'r-collins r-big', cx: cable.loop.x, cy: cable.loop.y, rx: 7, ry: 5, transform: `rotate(-62 ${cable.loop.x} ${cable.loop.y})` });
  }
  if (skyhook) {
    // The red lanyard: from the RSL beside the pin, under the flaps, on inside to the hook (dashed).
    out += tag('path', { class: 'r-skyhook r-big', d: `M${j.x} ${j.y}C172 70 180 84 181 100` })
      + tag('path', { class: 'r-skyhook-in r-big', d: 'M181 100C182 116 180 136 176 156' });
  }
  // The numbers, as in the table: 2 the RSL, 3 its end on the pin, 4 the reserve handle's cable, 5 the Collins loop, 6 the red lanyard.
  out += callout(2, [264, 100], [192, 62])
    + callout(3, [224, 132], [156, 81])
    + callout(4, [26, 62], [112, 61]);
  if (collins) out += callout(5, [40, 118], [cable.loop.x - 3, cable.loop.y + 3]);
  if (skyhook) out += callout(6, [252, 168], [181, 104]);
  return out;
}

/** The right riser from the front, at its 3 rings: the RSL's ring, its shackle and the yellow release. */
function shackle() {
  return tag('rect', { class: 'r-web', x: 80, y: 150, width: 38, height: 40, rx: 3 })
    + tag('rect', { class: 'r-webbing', x: 84, y: 0, width: 30, height: 114, rx: 2 })
    + tag('circle', { class: 'r-ring', cx: 99, cy: 140, r: 17 })
    + tag('circle', { class: 'r-ring r-ring-mid', cx: 99, cy: 117, r: 10 })
    + tag('circle', { class: 'r-ring r-ring-small', cx: 99, cy: 103, r: 6 })
    // The RSL's ring, sewn on the riser's inner edge, the shackle on it and its yellow release.
    + tag('rect', { class: 'r-tab', x: 110, y: 80, width: 9, height: 11, rx: 1.5 })
    + tag('circle', { class: 'r-ring r-ring-small', cx: 122, cy: 86, r: 5 })
    + tag('path', { class: 'r-shackle', d: 'M124 80H146Q152 80 152 86Q152 92 146 92H124Z' })
    + tag('path', { class: 'r-shackle-gate', d: 'M128 86H148' })
    + tag('path', { class: 'r-release', d: 'M144 92H158V116Q158 122 152 122H150Q144 122 144 116Z' })
    + tag('path', { class: 'r-release-loop', d: 'M147 106H155' })
    // The RSL, sewn to the shackle, up along the riser toward the shoulder.
    + lanyard('M146 81C142 56 132 28 128 0')
    + callout(1, [204, 64], [150, 86]);
}

/** The reserve's part of the container, cut through from the side, with its labels; with the Skyhook, the red lanyard and the hook. */
function inside({ skyhook = false } = {}) {
  const label = (key, [px, py], y, x = 178) => tag('path', { class: 'r-leader', d: `M${x - 5} ${y - 4}L${px} ${py}` })
    + tag('circle', { class: 'r-dot', cx: px, cy: py, r: 2.2 })
    + tag('text', { class: 'r-label', x, y, 'data-i18n': key }, '');
  const folds = [154, 168, 182].map((y) => `M48 ${y}H132`).join('');
  let out = tag('path', { class: 'r-tray', d: 'M28 66V202H152V66' })
    + tag('rect', { class: 'r-bag', x: 38, y: 138, width: 104, height: 60, rx: 7 })
    + tag('path', { class: 'r-bag-fold', d: folds })
    // The pilot chute squashed on its spring, the bridle folded down the side to the bag.
    + tag('path', { class: 'r-spring', d: 'M52 134L128 129.5L52 125L128 120.5L52 116L128 111.5L52 107L128 102.5L52 98' })
    + tag('rect', { class: 'r-pc', x: 46, y: 90, width: 88, height: 9, rx: 3 })
    + tag('path', { class: 'r-bridle r-big', d: 'M120 94C134 94 142 98 141 104L132 108L142 112L132 116L142 120L132 124L141 128L122 136' })
    // The closing loop up through everything, the flaps over it, the pin through its eye.
    + tag('path', { class: 'r-loop-o', d: 'M90 198V66' }) + tag('path', { class: 'r-loop-b', d: 'M90 198V66' })
    + tag('path', { class: 'r-flapline', d: 'M28 66C46 62 64 64 96 70' })
    + tag('path', { class: 'r-flapline', d: 'M152 66C134 62 116 64 84 70' })
    + tag('circle', { class: 'r-grommet', cx: 90, cy: 68.5, r: 3.4 })
    + tag('path', { class: 'r-loop-o', d: 'M90 66V53M90 53.5a3.6 5 0 1 1 0.01 0' }) + tag('path', { class: 'r-loop-b', d: 'M90 66V53M90 53.5a3.6 5 0 1 1 0.01 0' })
    + tag('path', { class: 'r-pin-o', d: 'M78 49H112' }) + tag('path', { class: 'r-pin', d: 'M78 49H112' })
    + tag('circle', { class: 'r-pin-ring', cx: 116.5, cy: 49, r: 4.5 });
  if (skyhook) {
    // The red lanyard comes in under the flaps beside the pin, down the side to the hook on the bridle.
    out += tag('path', { class: 'r-skyhook r-big', d: 'M122 40C134 44 144 52 146 66' })
      + tag('path', { class: 'r-skyhook-in r-big', d: 'M146 66C148 84 146 104 141 115' })
      + tag('rect', { class: 'r-hook', x: 135, y: 113, width: 12, height: 7, rx: 2 });
  }
  out += label('rsl.diff.inside.labels.pin', [112, 49], skyhook ? 30 : 46)
    + label('rsl.diff.inside.labels.pc', [128, 94], 86)
    + label('rsl.diff.inside.labels.bridle', [141, 104], skyhook ? 104 : 112)
    + label('rsl.diff.inside.labels.bag', [138, 176], 180)
    // The word jumpers in Brazil use, on a line of its own under the label.
    + tag('text', { class: 'r-label r-label-note', x: 178, y: 196, 'data-i18n': 'rsl.diff.inside.labels.bagNote' }, '');
  if (skyhook) {
    out += label('rsl.diff.inside.labels.lanyard', [138, 49], 58)
      + label('rsl.diff.inside.labels.hook', [146, 117], 136);
  }
  return out;
}

/** Every drawing, by its marker's name. */
export function drawings() {
  const svg = (viewBox, body, cls) => `<svg class="${cls}" viewBox="${viewBox}" aria-hidden="true">${body}</svg>`;
  return {
    'check-rsl': svg('0 0 300 210', check(), 'rsl-check'),
    'check-collins': svg('0 0 300 210', check({ collins: true }), 'rsl-check'),
    'check-skyhook': svg('0 0 300 210', check({ collins: true, skyhook: true }), 'rsl-check'),
    shackle: svg('0 0 240 182', shackle(), 'rsl-shackle'),
    'inside-rsl': svg('0 20 300 190', inside(), 'rsl-inside'),
    'inside-skyhook': svg('0 20 300 190', inside({ skyhook: true }), 'rsl-inside'),
  };
}

/** The page with its drawings replaced by these. */
export function render(html, all = drawings()) {
  let out = html;
  for (const [name, svg] of Object.entries(all)) {
    const re = new RegExp(`(<!-- drawing:${name} -->\\n)[\\s\\S]*?(<!-- /drawing:${name} -->)`);
    if (!re.test(out)) throw new Error(`rsl-skyhook.html has no marker for "${name}"`);
    out = out.replace(re, `$1${svg}\n$2`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await readFile(PAGE, 'utf8');
  await writeFile(PAGE, render(html));
  // The drawings' labels are texts: write them in, and the English copy of the page.
  (await import('./build-pages.mjs')).writeAll();
  console.log('Drawings written to rsl-skyhook.html and its English copy');
}
