/**
 * Draws the 3-ring guide's schematics (tres-argolas.html): the assembled release seen from the
 * front and from behind (section 2), the forces at each stage, seen from the side (section 4), and
 * the four assembly steps (section 5).
 *
 * Run `node scripts/draw-tres-argolas.mjs` to rewrite the drawings in tres-argolas.html, between
 * its <!-- drawing:name --> and <!-- /drawing:name --> markers. A test checks the page matches.
 * The same pieces make the frames of section 5's animation (animationFrames, rendered into a GIF by
 * scripts/animate-tres-argolas.mjs).
 *
 * All drawings share one geometry, taken from the FAA Parachute Rigger Handbook photos (figures
 * 4-40 to 4-49) and Bill Booth's 1982 manual: the large ring stands on the harness; the riser comes
 * down behind its top bar and its end comes through the opening, wrapped around the middle ring,
 * which lies folded up over that bar; the small ring hangs on a tab sewn to the riser, the tab comes
 * through the middle ring's opening and the small ring lies folded up over the middle ring's top
 * bar; the grommet sits inside the small ring and the loop comes out from under a stitched panel,
 * goes over the small ring's top bar and into the grommet. Behind, the loop's end goes through the
 * housing terminal and the cable goes through it, up into the riser's channel.
 *
 * The rings are never linked metal to metal: what goes through each bigger ring is webbing, and
 * each smaller ring only lies on top of the bigger ring's bar, held there by the loop and the cable.
 * That's why the release comes apart when the cable is pulled. So each ring is drawn whole, on top
 * of the bigger one, never crossing over and under it like chain links.
 *
 * Colors and line styles are CSS classes (css/tres-argolas.css), so they follow the theme; labels
 * are filled from the i18n files (data-i18n).
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const PAGE = new URL('../tres-argolas.html', import.meta.url);

/* ---------- Geometry (front view; x grows right, y grows down) ---------- */

const CX = 100;
const SMALL = { cx: CX, cy: 172, r: 17, w: 5.5 };
const MIDDLE = { cx: CX, cy: 206, r: 28, w: 7 };
/** The harness ring: a round top (centre cx, cy, radius r) on straight sides down to a flat base. */
const LARGE = { cx: CX, cy: 262, r: 42, w: 11, base: 330, half: 50 };
/** In the riser, inside the small ring (clear of the middle ring's top bar, which lies over the riser). */
const GROMMET = { cx: CX, cy: 166, r: 6.3, hole: 3.4 };
/** Behind: the housing's end washer, over the grommet. */
const TERMINAL = { cx: CX, cy: GROMMET.cy + 3, r: 11, hole: 4.6 };
/** The riser: 60 wide, tapering at its end to the tab that wraps the middle ring. */
const RISER = { left: 70, right: 130, taper: 196, tabTop: 222, tabLeft: 86, tabRight: 114, end: 239 };
/** The stitched panel the loop comes out from under. */
const PANEL = { x: 75, y: 44, w: 50, h: 52 };

const n = (v) => Number(v.toFixed(2));
const rad = (deg) => (deg * Math.PI) / 180;

/** A whole circle as a path (two half arcs). */
const circle = (c, r = c.r) => `M${n(c.cx - r)} ${n(c.cy)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
/** An ellipse (a ring seen tilted: ry < r). */
const ellipse = (c) => {
  const ry = n(Math.max(c.ry ?? c.r, 0.05));
  return `M${n(c.cx - c.r)} ${n(c.cy)}a${c.r} ${ry} 0 1 0 ${2 * c.r} 0a${c.r} ${ry} 0 1 0 ${-2 * c.r} 0`;
};
/** A ring hinged on its bottom bar at pivotY: 0° hangs down, 90° points at you, 180° lies folded up. */
function hinged(c, pivotY, deg) {
  const k = Math.cos(rad(deg));
  return { ...c, cy: pivotY + c.r * k, ry: Math.abs(c.r * k) };
}
const stirrup = (c = LARGE) => `M${c.cx - c.r} ${c.cy}A${c.r} ${c.r} 0 0 1 ${c.cx + c.r} ${c.cy}L${c.cx + c.half} ${c.base}L${c.cx - c.half} ${c.base}Z`;

/* ---------- Drawing pieces ---------- */

/** Metal tube: dark outline, body, a thin shine along the middle. */
const tube = (d, w) => `<path class="d-ring-o" stroke-width="${n(w + 2.6)}" d="${d}"/><path class="d-ring-b" stroke-width="${w}" d="${d}"/><path class="d-ring-h" stroke-width="${n(w * 0.3)}" d="${d}"/>`;
const ring = (c) => tube(circle(c), c.w);
/** A wavy cut (the webbing goes on beyond the drawing). */
function wave(x0, x1, y, dir = 1) {
  const step = (x1 - x0) / 4;
  let d = `c${n(step / 3)} ${-4 * dir} ${n((2 * step) / 3)} ${-4 * dir} ${n(step)} 0`;
  for (let i = 1; i < 4; i++) d += `s${n((2 * step) / 3)} ${(i % 2 ? 4 : -4) * dir} ${n(step)} 0`;
  return d;
}

function riser({ top = 8, cut = true, end = RISER.end } = {}) {
  const r = { ...RISER, end };
  const head = cut ? `M${r.left} ${top}${wave(r.left, r.right, top)}` : `M${r.left} ${top}H${r.right}`;
  return `<path class="d-web" d="${head}V${r.taper}L${r.tabRight} ${r.tabTop}V${r.end}H${r.tabLeft}V${r.tabTop}L${r.left} ${r.taper}Z"/>`
    + `<path class="d-stitch" d="M${r.left + 4.5} ${top + 6}V${r.taper - 3}M${r.right - 4.5} ${top + 6}V${r.taper - 3}"/>`;
}
/**
 * The riser's end: it comes through the large ring's opening (from behind its top bar) and is
 * folded around the middle ring's bottom bar, in front of it.
 */
const endTab = (p = MIDDLE.cy + MIDDLE.r) => `<path class="d-tab" d="M85 ${n(p - 8)}H115V${n(p + 8)}Q115 ${n(p + 14)} 109 ${n(p + 14)}H91Q85 ${n(p + 14)} 85 ${n(p + 8)}Z"/><path class="d-fold" d="M87 ${n(p + 0.5)}H113"/>`;
/**
 * The small ring's tab: sewn to the riser under the middle ring (a bartack), it comes through the
 * middle ring's opening and is folded around the small ring's bottom bar.
 */
const smallTab = (p = SMALL.cy + SMALL.r) => `<rect class="d-tab" x="92.5" y="${n(p - 1)}" width="15" height="${n(214 - p)}"/><path class="d-fold" d="M94 207.5l2 3l2 -3l2 3l2 -3l2 3l2 -3l2 3"/>`;
const smallTabFront = (p = SMALL.cy + SMALL.r) => `<rect class="d-tab" x="91" y="${n(p - 3.5)}" width="18" height="8.5" rx="2.5"/>`;

function panel() {
  const p = PANEL;
  return `<rect class="d-tab" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="2"/>`
    + `<path class="d-stitch" d="M${p.x + 3.5} ${p.y + 3.5}h${p.w - 7}v${p.h - 7}h${-(p.w - 7)}zM${p.x + 3.5} ${p.y + 3.5}l${p.w - 7} ${p.h - 7}M${p.x + p.w - 3.5} ${p.y + 3.5}l${-(p.w - 7)} ${p.h - 7}"/>`;
}

function harness({ bottom = 470, cut = true } = {}) {
  const top = 316;
  // Body, then the folded-over layer that wraps the ring's flat base.
  return `<path class="d-web" d="M56 ${bottom}V${top + 10}Q56 ${top} 66 ${top}H134Q144 ${top} 144 ${top + 10}V${bottom}${cut ? mirrorWave(144, 56, bottom) : 'H56'}Z"/>`
    + `<path class="d-tab" d="M56 342V${top + 10}Q56 ${top} 66 ${top}H134Q144 ${top} 144 ${top + 10}V342Z"/>`
    + `<path class="d-stitch" d="M62 350h76v46h-76zM62 350l76 46M138 350l-76 46M59.5 346V${bottom - 6}M140.5 346V${bottom - 6}"/>`;
  function mirrorWave(x0, x1, y) {
    const step = (x0 - x1) / 4;
    let d = `c${n(-step / 3)} 4 ${n((-2 * step) / 3)} 4 ${n(-step)} 0`;
    for (let i = 1; i < 4; i++) d += `s${n((-2 * step) / 3)} ${i % 2 ? -4 : 4} ${n(-step)} 0`;
    return d;
  }
}

const grommet = (c = GROMMET) => `<circle class="d-metal" cx="${c.cx}" cy="${c.cy}" r="${c.r}"/>`;
const hole = (c = GROMMET) => `<circle class="d-hole" cx="${c.cx}" cy="${c.cy}" r="${c.hole}"/>`;

/** The locking loop, assembled: out from under the panel, over the small ring's top bar, into the grommet. */
const LOOP_D = 'M94.5 88C93.5 118 96.5 148 99.2 164.5M105.5 88C106.5 118 103.5 148 100.8 164.5';
const loop = (d = LOOP_D) => `<path class="d-loop-o" d="${d}"/><path class="d-loop-b" d="${d}"/>`;

function cable(d) {
  return `<path class="d-cable-o" d="${d}"/><path class="d-cable-b" d="${d}"/>`;
}
function housing(d) {
  return `<path class="d-housing-o" d="${d}"/><path class="d-housing-b" d="${d}"/><path class="d-housing-c" d="${d}"/>`;
}

/** A curved arrow ending at (x1, y1), its head along the last control point → end. */
function arrow(d, [cx2, cy2], [x1, y1]) {
  const a = Math.atan2(y1 - cy2, x1 - cx2);
  const len = 9;
  const wide = 5;
  const bx = x1 - len * Math.cos(a);
  const by = y1 - len * Math.sin(a);
  const p1 = [n(bx + wide * Math.sin(a)), n(by - wide * Math.cos(a))];
  const p2 = [n(bx - wide * Math.sin(a)), n(by + wide * Math.cos(a))];
  return `<path class="d-arrow" d="${d}"/><path class="d-arrow-head" d="M${n(x1)} ${n(y1)}L${p1[0]} ${p1[1]}L${p2[0]} ${p2[1]}Z"/>`;
}

/** A label to the right of the drawing, with a leader line to a point on the part. */
function label(key, ty, [px, py], x = 176) {
  return `<path class="d-leader" d="M${x - 5} ${ty - 4.5}L${px} ${py}"/><circle class="d-dot" cx="${px}" cy="${py}" r="2.2"/>`
    + `<text class="d-label" x="${x}" y="${ty}" data-i18n="threeRing.parts.diagram.${key}"></text>`;
}

/* ---------- The assembled release, front and rear ---------- */

/** Front view, bottom to top in the order things overlap. */
function frontAssembled({ loopD = LOOP_D } = {}) {
  return [
    riser(),
    grommet(),
    tube(stirrup(), LARGE.w),
    ring(MIDDLE),
    endTab(),
    smallTab(),
    ring(SMALL),
    smallTabFront(),
    loop(loopD),
    panel(),
    hole(),
    harness(),
  ].join('');
}

/** Where the cable comes out of the housing, just under the terminal. */
const CABLE_START = GROMMET.cy + 16;
const CHANNEL_MOUTH = 141;
const housingD = (dy = 0) => `M100 ${GROMMET.cy + 28 + dy}V292C100 330 84 352 84 380V402`;
const loopEndHalf = (sweep) => {
  const y = GROMMET.cy + 2.5;
  const d = `M95 ${y}A5 3.4 0 0 ${sweep} 105 ${y}`;
  return `<path class="d-loop-o" d="${d}"/><path class="d-loop-b" d="${d}"/>`;
};

/**
 * Rear view: the cable, its housing and the loop's end; the rings on the other side are dashed.
 * For the animation: `dy` lowers the terminal and housing (before they go onto the loop) and `tip`
 * is how far up the cable has gone (null: not out of the housing yet).
 */
function rearAssembled({ handle = true, dy = 0, tip = 70 } = {}) {
  const solid = tip === null ? '' : `M100 ${CABLE_START}V${n(Math.max(tip, CHANNEL_MOUTH))}`;
  return [
    tube(stirrup(), LARGE.w),
    riser(),
    // The channel the cable's end is stowed in.
    '<rect class="d-tab" x="83" y="58" width="34" height="84" rx="2"/>',
    '<path class="d-stitch" d="M86.5 61.5V138.5M113.5 61.5V138.5"/>',
    '<ellipse class="d-hole" cx="100" cy="141.5" rx="9" ry="2.6"/>',
    // The rings are on the front side: hidden lines.
    `<path class="d-hidden" d="${circle(MIDDLE)}${circle(SMALL)}"/>`,
    harness(),
    grommet(), hole(),
    `<circle class="d-metal" cx="${TERMINAL.cx}" cy="${TERMINAL.cy + dy}" r="${TERMINAL.r}"/>`,
    `<circle class="d-hole" cx="${TERMINAL.cx}" cy="${TERMINAL.cy + dy}" r="${TERMINAL.hole}"/>`,
    // The loop's end through the terminal, with the cable through it: back half, cable, front half.
    loopEndHalf(1),
    solid ? cable(solid) : '',
    loopEndHalf(0),
    tip !== null && tip < CHANNEL_MOUTH ? `<path class="d-cable-hidden" d="M100 ${CHANNEL_MOUTH - 3}V${n(tip)}"/>` : '',
    `<rect class="d-sleeve" x="95" y="${GROMMET.cy + 12 + dy}" width="10" height="16" rx="2"/>`,
    housing(housingD(dy)),
    handle ? handleParts() : '',
  ].join('');
}

function handleParts() {
  return [
    // Break in the housing: it runs on down the harness to the handle.
    '<path class="d-break" d="M74 404l20 -5M74 414l20 -5"/>',
    housing('M84 412V422'),
    '<rect class="d-sleeve" x="79" y="420" width="10" height="7" rx="1.5"/>',
    // The second housing goes to the other riser (cut off).
    housing('M108 422C108 404 128 396 150 392'),
    '<rect class="d-sleeve" x="103" y="420" width="10" height="7" rx="1.5"/>',
    '<path class="d-break" d="M151 384l-3 14M158 383l-3 14"/>',
    cable('M84 427V432'), cable('M108 427V432'),
    '<rect class="d-handle" x="62" y="431" width="68" height="28" rx="8"/>',
    '<path class="d-handle-h" d="M69 437H123"/>',
  ].join('');
}

/** The views' frame: from just left of the drawing to the end of the labels. */
const VIEW_BOX = '38 0 292 476';

function partsFront() {
  return `<svg class="tr-drawing" viewBox="${VIEW_BOX}" role="img" aria-labelledby="tr-front-alt">`
    + '<title id="tr-front-alt" data-i18n="threeRing.parts.diagram.alt"></title>'
    + frontAssembled()
    + label('riser', 34, [126, 30])
    + label('loop', 112, [105.2, 118])
    + label('grommet', 146, [105.6, 163])
    + label('small', 180, [117.5, 176])
    + label('middle', 216, [128, 212])
    + label('large', 268, [145.4, 292])
    + label('harness', 424, [144, 420])
    + '</svg>';
}

function partsRear() {
  return `<svg class="tr-drawing" viewBox="${VIEW_BOX}" role="img" aria-labelledby="tr-rear-alt">`
    + '<title id="tr-rear-alt" data-i18n="threeRing.parts.diagram.rearAlt"></title>'
    + rearAssembled()
    + label('channel', 92, [117, 96])
    + label('cable', 126, [101.6, 152])
    + label('loopEnd', 158, [105, 167])
    + label('terminal', 190, [110.5, 174])
    + label('ringsFront', 224, [128, 214])
    + label('housing', 302, [105, 302])
    + label('otherRiser', 384, [149, 392])
    + label('handle', 450, [130, 446])
    + '</svg>';
}

/* ---------- The four assembly steps ---------- */

const STEP_BOX = '36 86 128 262';
const step = (body) => `<svg class="tr-step-drawing" viewBox="${STEP_BOX}" aria-hidden="true">${body}</svg>`;
const ghost = (d) => `<path class="d-ghost" d="${d}"/>`;

/** Step 1: the riser's end and its middle ring, through the large ring (dashed, hanging down), folded up over its bar. */
function step1() {
  const hanging = { ...MIDDLE, cy: 262 };
  return step([
    riser({ top: 60, cut: false }), panel(), grommet(), hole(),
    tube(stirrup(), LARGE.w),
    ghost(circle(hanging)),
    ring(MIDDLE),
    endTab(),
    harness(),
    arrow('M124 284C162 282 164 226 135 212', [164, 226], [135, 212]),
  ].join(''));
}

/** Step 2: the small ring and its tab, through the middle ring (dashed, hanging down), folded up over its bar. */
function step2() {
  const hanging = { ...SMALL, cy: 206 };
  return step([
    riser({ top: 60, cut: false }), panel(), grommet(), hole(),
    tube(stirrup(), LARGE.w),
    ring(MIDDLE), endTab(),
    smallTab(),
    ghost(circle(hanging)),
    ring(SMALL),
    smallTabFront(),
    harness(),
    arrow('M115 221C146 226 148 178 122 167', [148, 178], [122, 167]),
  ].join(''));
}

/** Step 3: the loop, from loose (dashed) to over the small ring and into the grommet. */
function step3() {
  return step([
    frontAssembled(),
    ghost('M94.5 92C98 124 124 148 135 151C139 146 112 118 105.5 92'),
    arrow('M138 158C135 175 118 176 105.5 168', [118, 176], [105.5, 168]),
  ].join(''));
}

/** Step 4, from behind: the loop's end through the terminal, the cable through it and up into the channel. */
function step4() {
  return step([
    rearAssembled({ handle: false }),
    arrow('M118 200C121 182 120 160 112 147', [120, 160], [112, 147]),
  ].join(''));
}

/* ---------- Side view, between steps 3 and 4 (as in the FAA handbook's figure 4-44) ---------- */

/**
 * Seen from the side, the riser is a thin band: its back at x = 96, its front at x = 104 (the front
 * faces right). Each ring is seen edge on, as a bar: it rests on the bar of the ring below it (its
 * pivot) and its top lies against the riser. Heights are the front view's.
 */
const SIDE = { back: 96, front: 104, web: 8, cable: 87.5 };
/** The large ring's top bar, just in front of the riser (the riser comes down behind it). */
const APEX = { x: 110, y: LARGE.cy - LARGE.r, r: LARGE.w / 2 };

/** Where a ring's bottom bar is, for its top against the riser and its side resting on `pivot`. */
function edgeOn(ring, topY, bottomY, pivot, pivotR) {
  const top = [SIDE.front + ring.w / 2, topY];
  const gap = pivotR + ring.w / 2;
  const distance = (bx) => {
    const [dx, dy] = [bx - top[0], bottomY - top[1]];
    return ((pivot[0] - top[0]) * dy - (pivot[1] - top[1]) * dx) / Math.hypot(dx, dy);
  };
  // The bar passes in front of the pivot: find the bottom x where it just touches it.
  let lo = pivot[0];
  let hi = pivot[0] + 80;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (-distance(mid) < gap) lo = mid;
    else hi = mid;
  }
  return { top, bottom: [n((lo + hi) / 2), bottomY] };
}
const SIDE_MIDDLE = edgeOn(MIDDLE, MIDDLE.cy - MIDDLE.r, MIDDLE.cy + MIDDLE.r, [APEX.x, APEX.y], APEX.r);
const SIDE_SMALL = edgeOn(SMALL, SMALL.cy - SMALL.r, SMALL.cy + SMALL.r, SIDE_MIDDLE.top, MIDDLE.w / 2);

/** A ring seen edge on: a metal bar with round ends (the bars seen end on). */
const bar = ([x0, y0], [x1, y1], w) => {
  const d = `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`;
  return `<path class="d-ring-o" stroke-linecap="round" stroke-width="${n(w + 2.6)}" d="${d}"/><path class="d-ring-b" stroke-linecap="round" stroke-width="${w}" d="${d}"/><path class="d-ring-h" stroke-linecap="round" stroke-width="${n(w * 0.3)}" d="${d}"/>`;
};
/** Webbing seen edge on: a band `w` thick along a path. */
const band = (d, w = SIDE.web) => `<path class="d-web-edge" stroke-width="${w + 2}" d="${d}"/><path class="d-web-side" stroke-width="${w}" d="${d}"/>`;
const tabBand = (d, w = 4) => `<path class="d-web-edge" stroke-width="${w + 2}" d="${d}"/><path class="d-tab-side" stroke-width="${w}" d="${d}"/>`;

/**
 * The side view at a moment: `through` is how far the loop has gone through the grommet (0: at the
 * riser's front, 1: out behind, around where the cable goes), `dy` lowers the terminal and housing,
 * `tip` is how far up the cable has gone (null: still in the housing).
 */
function sideView({ through = 1, dy = 0, tip = 70 } = {}) {
  const [mx, my] = SIDE_MIDDLE.bottom;
  const [sx, sy] = SIDE_SMALL.bottom;
  const g = GROMMET.cy;
  const eye = { x: SIDE.cable - 0.5, y: g };
  // The loop: out from under the panel, down in front of the small ring's top, into the grommet and out behind.
  const loopEnd = n(lerp(SIDE.front, eye.x + 4.5, through));
  const loopD = `M106.5 92C108.5 118 112.2 140 112.2 ${SIDE_SMALL.top[1]}C112.2 ${g - 4} 108.5 ${g} ${SIDE.front} ${g}H${loopEnd}`;
  const eyeHalf = (sweep) => {
    const d = `M${eye.x + 4.5} ${g}A4.5 3 0 0 ${sweep} ${eye.x - 4.5} ${g}`;
    return `<path class="d-loop-o" d="${d}"/><path class="d-loop-b" d="${d}"/>`;
  };
  const showEye = through >= 1;
  const cableSolid = tip === null ? '' : `M${SIDE.cable} ${g + 12}V${n(Math.max(tip, CHANNEL_MOUTH))}`;
  return [
    // The riser, edge on: down behind the large ring's top bar, under it, and wrapped around the middle ring's bottom bar.
    band(`M100 60V214C100 232 108 ${my + 8} ${mx} ${my + 8}A8 8 0 0 0 ${mx + 8} ${my}A8 8 0 0 0 ${mx} ${my - 8}L${mx - 4} ${my - 7.5}`),
    // The stitched panel on its front, and the channel on its back.
    `<rect class="d-tab" x="${SIDE.front}" y="${PANEL.y}" width="3.5" height="${PANEL.h}"/>`,
    `<rect class="d-tab" x="82" y="58" width="2.5" height="84"/><path class="d-tab-side" stroke-width="2.5" d="M83.25 58Q83.25 55 96 55"/>`,
    // The grommet: a metal rim on each face of the riser.
    `<rect class="d-metal" x="${SIDE.front}" y="${n(g - GROMMET.r)}" width="1.6" height="${n(2 * GROMMET.r)}"/>`,
    `<rect class="d-metal" x="${SIDE.back - 1.6}" y="${n(g - GROMMET.r)}" width="1.6" height="${n(2 * GROMMET.r)}"/>`,
    // The harness, wrapped around the large ring's flat bottom bar.
    band(`M100 ${348}V${LARGE.base + 6}A9.5 9.5 0 0 1 100 ${LARGE.base - 13}`),
    // The large ring (both sides overlap, seen edge on): from the harness up to its top bar.
    bar([100, LARGE.base - 4], [APEX.x, APEX.y], LARGE.w),
    // The small ring's tab: from its bartack on the riser, through the middle ring, around the small ring's bottom bar.
    tabBand(`M${SIDE.front} 210C${SIDE.front + 6} 206 ${sx - 7} ${sy + 6} ${sx} ${sy + 4.75}A4.75 4.75 0 0 0 ${n(sx + 4.75)} ${sy}A4.75 4.75 0 0 0 ${sx} ${n(sy - 4.75)}`),
    // The middle and small rings, each resting on the bar below it.
    bar(SIDE_MIDDLE.bottom, SIDE_MIDDLE.top, MIDDLE.w),
    bar(SIDE_SMALL.bottom, SIDE_SMALL.top, SMALL.w),
    // Behind: the terminal (a washer, seen edge on) over the grommet, then the housing going down.
    `<rect class="d-metal" x="93.2" y="${g + 3 - 11 + dy}" width="2.8" height="22" rx="1"/>`,
    `<rect class="d-sleeve" x="${SIDE.cable - 5}" y="${g + 12 + dy}" width="10" height="16" rx="2"/>`,
    housing(`M${SIDE.cable} ${g + 28 + dy}V350`),
    // The loop, and its end around the cable: back half, cable, front half.
    `<path class="d-loop-o" d="${loopD}"/><path class="d-loop-b" d="${loopD}"/>`,
    showEye ? eyeHalf(0) : '',
    cableSolid ? cable(cableSolid) : '',
    showEye ? eyeHalf(1) : '',
    tip !== null && tip < CHANNEL_MOUTH ? `<path class="d-cable-hidden" d="M${SIDE.cable} ${CHANNEL_MOUTH - 3}V${n(tip)}"/>` : '',
  ].join('');
}

/**
 * The static side view: a close-up (same shape as the other steps' frames, 1.6 times closer) from the
 * stitched panel down to the middle ring: the loop through the riser, the cable inside it, "front"
 * and "back" marked.
 */
const SIDE_BOX = '62 88 80 164';
function stepSide() {
  return `<svg class="tr-step-drawing" viewBox="${SIDE_BOX}" aria-hidden="true">${[
    sideView(),
    '<text class="d-tag" x="140" y="95.5" text-anchor="end" data-i18n="threeRing.assembly.side.front"></text>',
    '<text class="d-tag" x="64" y="95.5" data-i18n="threeRing.assembly.side.back"></text>',
  ].join('')}</svg>`;
}

/* ---------- Section 4: the forces at each stage, seen from the side ---------- */

/*
 * Section 4 draws each stage on a close-up of the side view, with its forces. The parts are the side
 * view's, but here the rings sit as tight as on a real riser: each one rests on the bar below it just
 * above its own bottom bar. So the force that comes in at the bottom is close to the pivot and what
 * holds the top is far from it, like a seesaw standing on end. (Section 5's side view keeps the front
 * view's heights instead, so the animation can turn one view into the other.)
 */
const LEAN = 0.232;                            // how far both rings lean back (radians)
const DOWN = [Math.sin(LEAN), Math.cos(LEAN)]; // along a ring, from its top bar to its bottom bar
const OUT = [Math.cos(LEAN), -Math.sin(LEAN)]; // out of a ring's front face
const go = ([x, y], [dx, dy], s) => [n(x + dx * s), n(y + dy * s)];

/** The middle ring: its top bar against the riser, resting on the large ring's top bar (`pivot`) 7 above its bottom bar. */
const F_MIDDLE = (() => {
  const top = [SIDE.front + MIDDLE.w / 2, 170];
  const rest = go(top, DOWN, 2 * MIDDLE.r - 7);
  return { top, bottom: go(top, DOWN, 2 * MIDDLE.r), touch: go(rest, OUT, -MIDDLE.w / 2), pivot: go(rest, OUT, -(MIDDLE.w / 2 + LARGE.w / 2)) };
})();
/** The small ring: resting on the middle ring's top bar 4.25 above its own bottom bar, its top bar against the riser. */
const F_SMALL = (() => {
  const pivot = F_MIDDLE.top;
  const rest = go(pivot, OUT, MIDDLE.w / 2 + SMALL.w / 2);
  const top = go(rest, DOWN, -(2 * SMALL.r - 4.25));
  return { top, bottom: go(top, DOWN, 2 * SMALL.r), touch: go(rest, OUT, -SMALL.w / 2), pivot };
})();
/** The grommet's height: inside the small ring, under its top bar (as in the front view). */
const F_GROMMET = n(F_SMALL.top[1] + 11);

/** Every part of the close-up, bottom to top in the order they overlap. */
function forceParts() {
  const [ax, ay] = F_MIDDLE.pivot;
  const [mx, my] = F_MIDDLE.bottom;
  const [sx, sy] = F_SMALL.bottom;
  const [tx, ty] = F_SMALL.top;
  const g = F_GROMMET;
  const eye = SIDE.cable - 0.5;
  const front = n(tx + SMALL.w / 2 + 2.4); // the loop, where it goes over the small ring's top bar
  const loopD = `M106 ${n(g - 52)}C107.5 ${n(g - 30)} ${front} ${n(ty - 14)} ${front} ${ty}C${front} ${n(g - 4)} 108.5 ${g} ${SIDE.front} ${g}H${eye + 4.5}`;
  const eyeHalf = (sweep) => {
    const d = `M${eye + 4.5} ${g}A4.5 3 0 0 ${sweep} ${eye - 4.5} ${g}`;
    return `<path class="d-loop-o" d="${d}"/><path class="d-loop-b" d="${d}"/>`;
  };
  return [
    // The riser: down behind the large ring's top bar, under it, and wrapped around the middle ring's bottom bar.
    ['riser', band(`M100 20V${ay}A${n(ax - 100)} ${n(ax - 100)} 0 0 0 ${ax} ${n(ay + ax - 100)}L${mx} ${n(my + 7.5)}A7.5 7.5 0 0 0 ${n(mx + 7.5)} ${my}A7.5 7.5 0 0 0 ${mx} ${n(my - 7.5)}L${n(mx - 4)} ${n(my - 7.5)}`)],
    ['panel', `<rect class="d-tab" x="${SIDE.front}" y="${n(g - 104)}" width="3.5" height="52"/>`],
    ['channel', `<rect class="d-tab" x="82" y="${n(g - 108)}" width="2.5" height="84"/>`],
    ['grommet', `<rect class="d-metal" x="${SIDE.front}" y="${n(g - GROMMET.r)}" width="1.6" height="${n(2 * GROMMET.r)}"/>`
      + `<rect class="d-metal" x="${SIDE.back - 1.6}" y="${n(g - GROMMET.r)}" width="1.6" height="${n(2 * GROMMET.r)}"/>`],
    ['large', bar([n(ax - 10), n(ay + 106)], [ax, ay], LARGE.w)],
    ['tab', tabBand(`M${SIDE.front} ${n(sy + 21)}C${SIDE.front + 6} ${n(sy + 17)} ${n(sx - 7)} ${n(sy + 6)} ${sx} ${n(sy + 4.75)}A4.75 4.75 0 0 0 ${n(sx + 4.75)} ${sy}A4.75 4.75 0 0 0 ${sx} ${n(sy - 4.75)}`)],
    ['middle', bar(F_MIDDLE.bottom, F_MIDDLE.top, MIDDLE.w)],
    ['small', bar(F_SMALL.bottom, F_SMALL.top, SMALL.w)],
    ['housing', `<rect class="d-metal" x="93.2" y="${n(g - 8)}" width="2.8" height="22" rx="1"/>`
      + `<rect class="d-sleeve" x="${SIDE.cable - 5}" y="${n(g + 12)}" width="10" height="16" rx="2"/>`
      + housing(`M${SIDE.cable} ${n(g + 28)}V300`)],
    ['loop', `<path class="d-loop-o" d="${loopD}"/><path class="d-loop-b" d="${loopD}"/>${eyeHalf(0)}`],
    ['cable', cable(`M${SIDE.cable} ${n(g + 12)}V${n(g - 25)}`) + `<path class="d-cable-hidden" d="M${SIDE.cable} ${n(g - 28)}V${n(g - 70)}"/>`],
    ['loop', eyeHalf(1)],
  ];
}

/** A force: a straight arrow from (x0, y0) to its tip; `kind` is "load" (blue: what comes in) or "hold" (red: what holds). */
function force([x0, y0], [x1, y1], kind, w = 2.2) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const len = w * 2.7;
  const wide = w * 1.7;
  const [bx, by] = [x1 - len * Math.cos(a), y1 - len * Math.sin(a)];
  return `<path class="d-${kind}" stroke-width="${w}" d="M${n(x0)} ${n(y0)}L${n(bx)} ${n(by)}"/>`
    + `<path class="d-${kind}-head" d="M${n(x1)} ${n(y1)}L${n(bx + wide * Math.sin(a))} ${n(by - wide * Math.cos(a))}L${n(bx - wide * Math.sin(a))} ${n(by + wide * Math.cos(a))}Z"/>`;
}
/** A force's value in its colour and, under it, where it comes from. */
const value = (x, y, kind, size, what) => `<text class="d-value d-${kind}-text" x="${x}" y="${y}" data-i18n="threeRing.how.diagram.${size}"></text>`
  + `<text class="d-what" x="${x}" y="${n(y + 6.4)}" data-i18n="threeRing.how.diagram.${what}"></text>`;
/** The pivot: a dot where the ring rests on the bar below, with a leader line to its label. */
const pivotMark = ([px, py], [lx, ly], what) => `<path class="d-leader" d="M${n(lx - 2)} ${n(ly - 1.8)}L${px} ${py}"/><circle class="d-dot" cx="${px}" cy="${py}" r="1.7"/>`
  + `<text class="d-what" x="${lx}" y="${ly}" data-i18n="threeRing.how.diagram.pivot"></text>`
  + `<text class="d-what" x="${lx}" y="${n(ly + 6.4)}" data-i18n="threeRing.how.diagram.${what}"></text>`;

/** One stage's close-up: only the parts that stage needs, then its forces and labels on top. */
function forceStage(box, names, notes) {
  const [x, y, w] = box.split(' ').map(Number);
  const parts = forceParts().filter(([name]) => names.includes(name)).map(([, svg]) => svg).join('');
  return `<svg class="tr-force" viewBox="${box}" aria-hidden="true">${parts}${notes}`
    + `<text class="d-tag" x="${x + 2}" y="${y + 6}" data-i18n="threeRing.assembly.side.back"></text>`
    + `<text class="d-tag" x="${x + w - 2}" y="${y + 6}" text-anchor="end" data-i18n="threeRing.assembly.side.front"></text></svg>`;
}
const ratio = (x, y, text) => `<text class="d-ratio" x="${x}" y="${y}">${text}</text>`;

/** Stage 1: the middle ring, a lever on the large ring's top bar. The riser pulls its bottom; the small ring holds its top. */
function force1() {
  const [mx, my] = F_MIDDLE.bottom;
  const [, ty] = F_MIDDLE.top;
  // The small ring's front, where it lies over the middle ring's top bar.
  const hold = n(F_SMALL.top[0] + (ty - F_SMALL.top[1]) * Math.tan(LEAN) + 5);
  return forceStage('50 150 150 115', ['riser', 'large', 'middle', 'small'], [
    force([153, my], [n(mx + 12.6), my], 'load', 2.8),
    force([hold + 17, ty], [hold + 1, ty], 'hold', 1.8),
    value(156, n(my + 2.2), 'load', 'f45', 'riser'),
    value(hold + 20, n(ty + 2.2), 'hold', 'f4', 'small'),
    pivotMark(F_MIDDLE.touch, [140, 204], 'large'),
    ratio(53, 173, '÷ 10'),
  ].join(''));
}

/** Stage 2: the small ring, a lever on the middle ring's top bar. Its tab pulls its bottom; the loop holds its top. */
function force2() {
  const [sx, sy] = F_SMALL.bottom;
  const [tx, ty] = F_SMALL.top;
  const hold = n(tx + SMALL.w / 2 + 4.8);
  return forceStage('50 120 150 115', ['riser', 'grommet', 'large', 'tab', 'middle', 'small', 'loop', 'cable'], [
    force([n(sx + 26), sy], [n(sx + 8.2), sy], 'load', 2.8),
    force([hold + 17, ty], [hold + 1, ty], 'hold', 1.8),
    value(n(sx + 29), n(sy + 2.2), 'load', 'f4', 'tab'),
    value(hold + 20, n(ty + 2.2), 'hold', 'f045', 'loop'),
    pivotMark(F_SMALL.touch, [140, 158], 'middle'),
    ratio(53, 143, '÷ 10'),
  ].join(''));
}

/** Stage 3: the loop, a pulley over the small ring's top bar. One end is fixed to the riser, the cable holds the other. */
function force3() {
  const [tx, ty] = F_SMALL.top;
  const g = F_GROMMET;
  const front = n(tx + SMALL.w / 2 + 4.8);
  return forceStage('50 86 150 115', ['riser', 'panel', 'channel', 'grommet', 'tab', 'middle', 'small', 'housing', 'loop', 'cable'], [
    force([front + 1, ty], [front + 18, ty], 'load', 2.2),
    force([116.5, n(g - 25)], [114.6, n(g - 44)], 'hold', 1.8),
    force([81, g], [64, g], 'hold', 1.8),
    value(front + 21, n(ty + 2.2), 'load', 'f045', 'small'),
    value(121, n(g - 38), 'hold', 'f023', 'anchor'),
    value(53, n(g + 10), 'hold', 'f023', 'cable'),
    ratio(53, 109, '÷ 2'),
  ].join(''));
}

/* ---------- Section 5's animation: the four steps in motion ---------- */

/**
 * The page's light-theme styles, written out: a GIF frame is drawn on its own, outside the page.
 * Keep in step with the d-* rules in css/tres-argolas.css.
 */
const FRAME_STYLE = [
  '.d-web{fill:#2f343c;stroke:#1a1d22;stroke-width:1.2;stroke-linejoin:round}',
  '.d-tab{fill:#41474f;stroke:#1a1d22;stroke-width:1}',
  '.d-stitch{fill:none;stroke:#727a85;stroke-width:1;stroke-dasharray:3 2.4}',
  '.d-fold{fill:none;stroke:#1a1d22;stroke-width:1.2}',
  '.d-ring-o{fill:none;stroke:#2c3138;stroke-linejoin:round}',
  '.d-ring-b{fill:none;stroke:#b8c0ca;stroke-linejoin:round}',
  '.d-ring-h{fill:none;stroke:#f4f6f8;stroke-linejoin:round}',
  '.d-metal{fill:#b8c0ca;stroke:#2c3138;stroke-width:1.3}',
  '.d-hole{fill:#111317}',
  '.d-loop-o{fill:none;stroke:#6f6a5e;stroke-width:4.8;stroke-linecap:round}',
  '.d-loop-b{fill:none;stroke:#f7f4ec;stroke-width:3.1;stroke-linecap:round}',
  '.d-cable-o{fill:none;stroke:#7d5f00;stroke-width:4.6;stroke-linecap:round}',
  '.d-cable-b{fill:none;stroke:#F2C230;stroke-width:3.1;stroke-linecap:round}',
  '.d-cable-hidden{fill:none;stroke:#d9a90f;stroke-width:2;stroke-dasharray:3 3;stroke-linecap:round}',
  '.d-housing-o{fill:none;stroke:#3a4048;stroke-width:12.6}',
  '.d-housing-b{fill:none;stroke:#bcc3cc;stroke-width:10}',
  '.d-housing-c{fill:none;stroke:#6f7782;stroke-width:10;stroke-dasharray:1.3 2.1}',
  '.d-sleeve{fill:#1d2025;stroke:#0d0f11;stroke-width:1}',
  '.d-hidden{fill:none;stroke:#8b94a0;stroke-width:1.4;stroke-dasharray:3 2.5}',
  '.d-web-edge{fill:none;stroke:#1a1d22;stroke-linejoin:round}',
  '.d-web-side{fill:none;stroke:#2f343c;stroke-linejoin:round}',
  '.d-tab-side{fill:none;stroke:#41474f;stroke-linejoin:round}',
].join('');

/** The GIF's size: the steps' frame, 300 px wide (like the animation in section 1). */
export const FRAME = Object.freeze({ width: 300, height: 614 });

/** A yellow badge, top left: the step's number, an eye for the side view, or a check mark when it's all done. */
function badge(mark) {
  const marks = {
    done: '<path d="M43.6 98.2l3 3.2l5.8 -6.6" fill="none" stroke="#111317" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    side: '<path d="M42 98c1.8 -3.2 3.8 -4.6 6 -4.6s4.2 1.4 6 4.6c-1.8 3.2 -3.8 4.6 -6 4.6s-4.2 -1.4 -6 -4.6z" fill="none" stroke="#111317" stroke-width="1.5" stroke-linejoin="round"/><circle cx="48" cy="98" r="1.9" fill="#111317"/>',
  };
  const inner = marks[mark]
    ?? `<text x="48" y="102.3" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="12" fill="#111317">${mark}</text>`;
  return `<circle cx="48" cy="98" r="9" fill="#F5B400" stroke="#111317" stroke-width="1.2"/>${inner}`;
}

/** One standalone frame; `turn` < 1 squeezes the drawing sideways, as the riser turns over. */
function frameSvg(body, { mark, turn = 1 } = {}) {
  const content = turn === 1 ? body : `<g transform="translate(${CX} 0) scale(${n(Math.max(turn, 0.02))} 1) translate(${-CX} 0)">${body}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME.width}" height="${FRAME.height}" viewBox="${STEP_BOX}">`
    + `<style>${FRAME_STYLE}</style><rect x="36" y="86" width="128" height="262" fill="#ffffff"/>${content}${mark ? badge(mark) : ''}</svg>`;
}

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Step 1 at a moment: the riser's end and the middle ring come down behind the large ring's top
 * bar (`pivot`: where the ring's bottom bar is), then the ring turns up over it (`deg`).
 */
function step1Scene({ pivot, deg }) {
  const behind = deg === 0;
  const m = hinged(MIDDLE, pivot, deg);
  const middle = tube(ellipse(m), MIDDLE.w) + endTab(pivot);
  const base = [riser({ top: 60, cut: false, end: Math.max(pivot + 5, RISER.tabTop + 1) }), panel(), grommet(), hole()];
  const large = tube(stirrup(), LARGE.w);
  return [...base, behind ? middle : large, behind ? large : middle, harness()].join('');
}

/** Step 2 at a moment: the small ring and its tab come down behind the middle ring's top bar, then turn up over it. */
function step2Scene({ pivot, deg }) {
  const behind = deg === 0;
  const s = hinged(SMALL, pivot, deg);
  const small = smallTab(pivot) + tube(ellipse(s), SMALL.w) + smallTabFront(pivot);
  const base = [riser({ top: 60, cut: false }), panel(), grommet(), hole()];
  const rings = tube(stirrup(), LARGE.w) + ring(MIDDLE) + endTab();
  return [...base, behind ? small : rings, behind ? rings : small, harness()].join('');
}

/**
 * The loop at a moment `t` (0: loose beside the small ring, 1: over it and into the grommet). Each leg
 * is a curve from under the panel; the ends lift on the way, so the loop goes over the ring's top bar.
 */
function loopAt(t) {
  const loose = { a1: [98, 122], b1: [122, 146], e1: [133.5, 151.5], a2: [110, 114], b2: [128, 134], e2: [136.5, 148.5] };
  const done = { a1: [93.5, 118], b1: [96.5, 148], e1: [99.2, 164.5], a2: [106.5, 118], b2: [103.5, 148], e2: [100.8, 164.5] };
  const lift = Math.sin(Math.PI * t);
  const p = (k, up = 0) => [n(lerp(loose[k][0], done[k][0], t)), n(lerp(loose[k][1], done[k][1], t) - up * lift)];
  const [a1, b1, e1, a2, b2, e2] = [p('a1'), p('b1', 10), p('e1', 16), p('a2'), p('b2', 10), p('e2', 16)];
  // The loop's bend, from one leg's end to the other, bulging away from the panel.
  const mid = [(e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2];
  const dir = [mid[0] - 100, mid[1] - 88];
  const len = Math.hypot(dir[0], dir[1]);
  const tipC = [n(mid[0] + (3 * dir[0]) / len), n(mid[1] + (3 * dir[1]) / len)];
  return `M94.5 88C${a1} ${b1} ${e1}Q${tipC} ${e2}C${b2} ${a2} 105.5 88`.replace(/,/g, ' ');
}

/** Every frame of the animation, with how long it shows (ms). */
export function animationFrames() {
  const frames = [];
  const add = (body, ms, opts) => frames.push({ svg: frameSvg(body, opts), ms });
  const move = (count, draw) => {
    for (let i = 1; i <= count; i++) draw(ease(i / count));
  };
  const hold = (ms) => { frames[frames.length - 1].ms = ms; };

  // 1. The riser's end with the middle ring: down behind the large ring's bar, then folded up over it.
  add(step1Scene({ pivot: 200, deg: 0 }), 600, { mark: '1' });
  move(10, (t) => add(step1Scene({ pivot: lerp(200, 234, t), deg: 0 }), 60, { mark: '1' }));
  move(16, (t) => add(step1Scene({ pivot: 234, deg: 180 * t }), 60, { mark: '1' }));
  hold(900);

  // 2. The small ring and its tab: down behind the middle ring's top bar, then folded up over it.
  add(step2Scene({ pivot: 150, deg: 0 }), 500, { mark: '2' });
  move(10, (t) => add(step2Scene({ pivot: lerp(150, 189, t), deg: 0 }), 60, { mark: '2' }));
  move(16, (t) => add(step2Scene({ pivot: 189, deg: 180 * t }), 60, { mark: '2' }));
  hold(900);

  // 3. The loop: over the small ring's top bar and into the grommet.
  add(frontAssembled({ loopD: loopAt(0) }), 500, { mark: '3' });
  move(16, (t) => add(frontAssembled({ loopD: loopAt(t) }), 60, { mark: '3' }));
  hold(900);

  // The riser turns to its side: the loop goes through to the back, the terminal goes onto it,
  // and the cable goes up through the loop into the channel.
  move(6, (t) => add(frontAssembled(), 50, { mark: '3', turn: Math.cos((t * Math.PI) / 2) }));
  move(6, (t) => add(sideView({ through: 0, dy: 30, tip: null }), 50, { mark: 'side', turn: Math.sin((t * Math.PI) / 2) }));
  hold(500);
  move(10, (t) => add(sideView({ through: t, dy: 30, tip: null }), 60, { mark: 'side' }));
  move(10, (t) => add(sideView({ dy: lerp(30, 0, t), tip: null }), 60, { mark: 'side' }));
  move(16, (t) => add(sideView({ tip: lerp(CABLE_START, 70, t) }), 60, { mark: 'side' }));
  hold(1200);

  // 4. The same, from behind: the loop's end through the terminal, the cable through the loop.
  move(6, (t) => add(sideView(), 50, { mark: 'side', turn: Math.cos((t * Math.PI) / 2) }));
  move(6, (t) => add(rearAssembled({ handle: false }), 50, { mark: '4', turn: Math.sin((t * Math.PI) / 2) }));
  add(rearAssembled({ handle: false }), 1400, { mark: '4' });

  // Back to the front, all done.
  move(6, (t) => add(rearAssembled({ handle: false }), 50, { mark: '4', turn: Math.cos((t * Math.PI) / 2) }));
  move(6, (t) => add(frontAssembled(), 50, { mark: 'done', turn: Math.sin((t * Math.PI) / 2) }));
  hold(1600);
  return frames;
}

/** The still shown instead of the animation to people who turn animations off: all assembled. */
export const stillFrame = () => frameSvg(frontAssembled());

/** A fingerprint of the frames: the GIF carries it, so a test can tell when it needs remaking. */
export function animationHash(frames = animationFrames()) {
  return createHash('sha256').update(JSON.stringify(frames)).digest('hex');
}

/** The shapes the drawings are built from (the tests check how they fit together). */
export const GEOMETRY = Object.freeze({ SMALL, MIDDLE, LARGE, GROMMET, RISER, SIDE, APEX, SIDE_MIDDLE, SIDE_SMALL, F_MIDDLE, F_SMALL });

/** Every drawing, by marker name. */
export function drawings() {
  return {
    'parts-front': partsFront(),
    'parts-rear': partsRear(),
    'force-1': force1(),
    'force-2': force2(),
    'force-3': force3(),
    'step-1': step1(),
    'step-2': step2(),
    'step-3': step3(),
    'step-side': stepSide(),
    'step-4': step4(),
  };
}

/** The page with each marked drawing replaced. */
export function render(html, all = drawings()) {
  let out = html;
  for (const [name, svg] of Object.entries(all)) {
    const re = new RegExp(`(<!-- drawing:${name} -->\\n)[\\s\\S]*?(<!-- /drawing:${name} -->)`);
    if (!re.test(out)) throw new Error(`tres-argolas.html has no marker for "${name}"`);
    out = out.replace(re, `$1${svg}\n$2`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await readFile(PAGE, 'utf8');
  await writeFile(PAGE, render(html));
  // The drawings' labels are texts: write them in, and the English copy of the page.
  (await import('./build-pages.mjs')).writeAll();
  console.log('Drawings written to tres-argolas.html and its English copy');
}
