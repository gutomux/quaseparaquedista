/**
 * The RSL guide's scene (rsl-skyhook.html): a jumper seen from behind, from the waist up, under a
 * main that has malfunctioned, drawn at one moment of a cutaway. What the rig has (an RSL, a Collins
 * lanyard, a Skyhook) and where everything is at that moment come in a plain object, a "state" (see
 * frame()); js/rsl.js lists the states of each cutaway, step by step.
 *
 * Pure functions that return SVG markup: the page draws them in the browser (js/rsl.js), and the
 * tests draw them in Node. Colors and line styles are CSS classes (css/rsl.css), so they follow the
 * theme; the few words in a frame (the times) are filled from the i18n files (data-i18n).
 *
 * Seen from behind, the jumper's right is on the right of the drawing. The geometry is schematic: the
 * parts are where a student finds them on a rig (the RSL from the right riser over the shoulder to
 * the reserve pin, the Collins loop on the left riser's cutaway cable, the Skyhook's red lanyard going
 * into the reserve), drawn bigger than life so they show.
 */

const r1 = (n) => Math.round(n * 10) / 10;
const attrs = (a) => Object.entries(a)
  .filter(([, v]) => v !== undefined && v !== null && v !== false)
  .map(([k, v]) => ` ${k}="${typeof v === 'number' ? r1(v) : v}"`)
  .join('');
/** An SVG element as text: <name a="…"/>, or with what goes inside it. */
export const tag = (name, a = {}, inner) => (inner === undefined ? `<${name}${attrs(a)}/>` : `<${name}${attrs(a)}>${inner}</${name}>`);
const pt = ({ x, y }) => `${r1(x)} ${r1(y)}`;
const add = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });

/** The frame's size and where the jumper is in it (x grows right, y grows down). */
export const SCENE = Object.freeze({
  width: 200,
  height: 250,
  head: { cx: 100, cy: 159, r: 13 },
  /** The container, its top at the base of the neck; it runs off the bottom of the frame. */
  container: { x: 74, y: 181, w: 52, h: 80, seam: 216 },
  /** Where the main risers leave the harness, over each shoulder. */
  shoulders: { left: { x: 79, y: 181 }, right: { x: 121, y: 181 } },
  /** Where the reserve's lines start (its risers, along the shoulders). */
  reserveRisers: [{ x: 81, y: 182 }, { x: 85, y: 182 }, { x: 115, y: 182 }, { x: 119, y: 182 }],
  /** The reserve pin, upright at the top of the container, with its ring on top. */
  pin: { x: 100, ring: 184, bottom: 198 },
  /** Where the RSL is fastened to the right riser (in front, over the shoulder), and where it comes over the shoulder. */
  rslRing: { x: 124, y: 172 },
  overShoulder: { x: 117, y: 183 },
  /** The left riser's cutaway cable, coming out of its housing to the riser (and the Collins loop on it). */
  leftCable: { from: { x: 72, y: 198 }, to: { x: 79.5, y: 172 }, loop: { x: 75.8, y: 185 } },
  /** The main: riser tops, the canopy's bottom and top edges (quadratic curves), its 9 cells. */
  main: { riserTop: { left: { x: 74, y: 128 }, right: { x: 126, y: 128 } }, left: 46, right: 154, bottom: 60, belly: 52, top: 40, crown: 26, cells: 9 },
});

/** How far the main has gone up, by its state: attached, leaving, pulling the reserve, far away, gone. */
const LIFT = Object.freeze({ malfunction: 0, leftFirst: 0, oneRiser: 0, leaving: 60, pulling: 92, away: 135, gone: 400, none: 0 });

/** The main canopy, from behind: a curved box with its cells. */
function mainCanopy() {
  const m = SCENE.main;
  const width = m.right - m.left;
  const cells = [];
  for (let i = 1; i < m.cells; i += 1) {
    const x = m.left + (width * i) / m.cells;
    const tb = (x - m.left) / width;
    const tt = (m.right - 2 - x) / (width - 4);
    cells.push(`M${r1(x)} ${r1(m.bottom - 2 * (m.bottom - m.belly) * tb * (1 - tb))}L${r1(x)} ${r1(m.top - 2 * (m.top - m.crown) * tt * (1 - tt))}`);
  }
  return tag('path', { class: 'r-main', d: `M${m.left} ${m.bottom}Q100 ${m.belly} ${m.right} ${m.bottom}L${m.right - 2} ${m.top}Q100 ${m.crown} ${m.left + 2} ${m.top}Z` })
    + tag('path', { class: 'r-main-cell', d: cells.join('') });
}

/** The main's lines, from each riser's top to the canopy's bottom edge. */
function mainLines() {
  const { riserTop, left, right } = SCENE.main;
  const span = right - left;
  const ends = (top, xs) => xs.map((x) => `M${pt(top)}L${r1(x)} 58.5`).join('');
  return tag('path', { class: 'r-line', d: ends(riserTop.left, [left + 6, left + span * 0.17, left + span * 0.33, left + span * 0.47]) + ends(riserTop.right, [left + span * 0.53, left + span * 0.67, left + span * 0.83, right - 6]) });
}

/** Which main risers are still on the harness. */
function attachedRisers(main) {
  return {
    left: ['malfunction', 'oneRiser', 'none'].includes(main),
    right: ['malfunction', 'leftFirst', 'none'].includes(main),
  };
}

/**
 * The main, its lines and its risers. A malfunction is marked by line twists and a red "!"; a riser
 * that has let go hangs free, its end open.
 */
function main(state) {
  if (state.main === 'none' || state.main === 'gone') return '';
  const lift = LIFT[state.main];
  const { riserTop } = SCENE.main;
  const { left, right } = SCENE.shoulders;
  const on = attachedRisers(state.main);
  const end = (side) => {
    const base = side === 'left' ? left : right;
    if (lift) return add(base, 0, -lift);
    return on[side] ? base : add(base, side === 'left' ? -4 : 4, -26);
  };
  const riser = (side) => {
    const top = add(riserTop[side], 0, -lift);
    const bottom = end(side);
    return tag('path', { class: 'r-riser', d: `M${pt(top)}L${pt(bottom)}` })
      + (on[side] && !lift ? '' : tag('circle', { class: 'r-riser-end', cx: bottom.x, cy: bottom.y, r: 2.6 }));
  };
  const hanging = ['malfunction', 'leftFirst', 'oneRiser'].includes(state.main);
  // Hanging from one riser, the canopy tilts toward it.
  const tilt = state.main === 'oneRiser' ? `rotate(-5 ${pt(left)})` : state.main === 'leftFirst' ? `rotate(5 ${pt(right)})` : '';
  const group = (inner, transform) => (transform ? `<g transform="${transform}">${inner}</g>` : inner);
  const marks = hanging
    ? tag('path', { class: 'r-twist', d: 'M70 113c3.5 2.5 3.5 6 0 8.5s-3.5 6 0 8.5M77 113c-3.5 2.5-3.5 6 0 8.5s3.5 6 0 8.5M123 113c3.5 2.5 3.5 6 0 8.5s-3.5 6 0 8.5M130 113c-3.5 2.5-3.5 6 0 8.5s3.5 6 0 8.5' })
      + tag('circle', { class: 'r-alert', cx: 164, cy: 32, r: 8.5 }) + tag('path', { class: 'r-alert-mark', d: 'M164 27v6M164 36.6v.4' })
    : '';
  const going = lift && lift < 200
    ? tag('path', { class: 'r-motion', d: `M58 ${r1(150 - lift * 0.45)}v-18M142 ${r1(150 - lift * 0.45)}v-18M53.5 ${r1(140 - lift * 0.45)}l4.5 -8 4.5 8M137.5 ${r1(140 - lift * 0.45)}l4.5 -8 4.5 8` })
    : '';
  return group(mainCanopy() + mainLines(), lift ? `translate(0 ${-lift})` : tilt) + group(marks, tilt) + riser('left') + riser('right') + going;
}

/** The jumper from behind, from the waist up: suit and arms, the container (reserve on top, main below) and the helmet. */
function jumper(state) {
  const { container: c, head } = SCENE;
  const body = tag('path', { class: 'r-suit', d: 'M60 196Q60 180 76 177H124Q140 180 140 196L139 250H61Z' })
    + tag('path', { class: 'r-limb', d: 'M64 192L50 228L54 250M136 192L150 228L146 250' });
  const open = state.reserve && state.reserve !== 'closed';
  const pack = tag('rect', { class: 'r-container', x: c.x, y: c.y, width: c.w, height: c.h, rx: 7 })
    + tag('path', { class: 'r-seam', d: `M${c.x + 3} ${c.seam}H${c.x + c.w - 3}` });
  // The reserve open: its flaps thrown out to the sides, the inside showing (the bag while it's still in).
  const inside = ['opening', 'pcOut', 'hooked'].includes(state.reserve);
  const opened = open
    ? tag('path', { class: 'r-flap', d: `M${c.x + 2} ${c.y + 3}L${c.x - 9} ${c.y - 10}M${c.x + c.w - 2} ${c.y + 3}L${c.x + c.w + 9} ${c.y - 10}` })
      + tag('rect', { class: 'r-inside', x: c.x + 4, y: c.y + 2, width: c.w - 8, height: 14, rx: 3 })
      + (inside ? tag('rect', { class: 'r-bag', x: c.x + 8, y: c.y + 5, width: c.w - 16, height: 9, rx: 2 }) : '')
    : '';
  const helmet = tag('circle', { class: 'r-helmet', cx: head.cx, cy: head.cy, r: head.r });
  return body + pack + opened + helmet;
}

/** A pilot chute: squashed on its spring (just out), or open and pulling. */
function pilotChute(at, open) {
  const p = (dx, dy) => pt(add(at, dx, dy));
  if (!open) {
    return tag('path', { class: 'r-spring', d: `M${p(-7, 15)}L${p(7, 12)}L${p(-7, 9)}L${p(7, 6)}L${p(-7, 3)}` })
      + tag('path', { class: 'r-pc', d: `M${p(-11, 2)}C${p(-10, -10)} ${p(10, -10)} ${p(11, 2)}Z` });
  }
  return tag('path', { class: 'r-pc', d: `M${p(-14, 3)}C${p(-13, -14)} ${p(13, -14)} ${p(14, 3)}C${p(6, 0)} ${p(-6, 0)} ${p(-14, 3)}Z` })
    + tag('path', { class: 'r-pc-mesh', d: `M${p(-11, 2)}L${p(0, 11)}M${p(-4, 1)}L${p(0, 11)}M${p(4, 1)}L${p(0, 11)}M${p(11, 2)}L${p(0, 11)}` });
}

/** The reserve's bag (its freebag), with the canopy folded inside. */
const bag = (x, y, w = 20, h = 24) => tag('rect', { class: 'r-bag', x: x - w / 2, y, width: w, height: h, rx: 3.5 })
  + tag('path', { class: 'r-bag-fold', d: `M${r1(x - w / 2 + 4)} ${r1(y + h * 0.35)}H${r1(x + w / 2 - 4)}M${r1(x - w / 2 + 4)} ${r1(y + h * 0.65)}H${r1(x + w / 2 - 4)}` });

/** Reserve lines from the shoulders to a span above. */
function reserveLines(left, right, y) {
  const tops = [left, left + (right - left) / 3, left + (2 * (right - left)) / 3, right];
  return tag('path', { class: 'r-line', d: SCENE.reserveRisers.map((p, i) => `M${pt(p)}L${r1(tops[i])} ${r1(y)}`).join('') });
}

/** The reserve canopy: opening (still narrow, bulging) or open (7 cells). */
function reserveCanopy(open) {
  if (!open) {
    return reserveLines(74, 126, 110)
      + tag('path', { class: 'r-reserve', d: 'M72 110Q86 103 100 106Q114 103 128 110L123 91Q116 82 106 87Q100 80 94 87Q84 82 77 91Z' });
  }
  const shape = (x, edge, rise) => r1(edge - rise * 4 * ((x - 46) / 108) * (1 - (x - 46) / 108));
  const cells = [1, 2, 3, 4, 5, 6].map((i) => {
    const x = 48 + (104 * i) / 7;
    return `M${r1(x)} ${shape(x, 88, 8)}L${r1(x)} ${shape(x, 66, 12)}`;
  }).join('');
  return reserveLines(52, 148, 87)
    + tag('path', { class: 'r-reserve', d: 'M46 88Q100 80 154 88L151 66Q100 54 49 66Z' })
    + tag('path', { class: 'r-reserve-cell', d: cells });
}

/** Where the pilot chute springs to: off to the side of the head, or into the main's lines (danger). */
const pcSpot = (state) => (state.danger ? { x: 96, y: 128 } : { x: 136, y: 146 });

/**
 * The reserve, from closed to open. Pulled by its own pilot chute ('pc'), or by the departing main
 * through the Skyhook ('main'): then the bag goes up with the main, the pilot chute beside it.
 */
function reserve(state) {
  const by = state.pulledBy ?? 'pc';
  const c = SCENE.container;
  const out = { x: 100, y: c.y + 4 }; // where the bridle leaves the container
  switch (state.reserve) {
    case 'pcOut': {
      const at = pcSpot(state);
      return tag('path', { class: 'r-bridle', d: `M${pt(out)}Q${r1(at.x - 6)} ${r1(c.y - 2)} ${pt(add(at, 0, 15))}` }) + pilotChute(at, false);
    }
    case 'hooked': // Skyhook, a total malfunction: the pilot chute out and pulling, the bridle still on the hook
      return tag('path', { class: 'r-bridle', d: `M${pt(out)}C112 160 126 130 134 108` }) + pilotChute({ x: 136, y: 96 }, true);
    case 'bagOut': {
      const top = 116;
      return reserveLines(94, 106, top + 24) + bag(100, top)
        + (by === 'main' ? tag('path', { class: 'r-bridle', d: `M100 ${top}Q88 106 76 110` }) + pilotChute({ x: 72, y: 98 }, true)
          : tag('path', { class: 'r-bridle', d: `M100 ${top}V${top - 22}` }) + pilotChute({ x: 100, y: top - 34 }, true));
    }
    case 'lines': {
      const top = 70;
      return reserveLines(94, 106, top + 24) + bag(100, top)
        + (by === 'main' ? tag('path', { class: 'r-bridle', d: `M100 ${top}Q88 60 76 64` }) + pilotChute({ x: 72, y: 52 }, true)
          : tag('path', { class: 'r-bridle', d: `M100 ${top}V${top - 20}` }) + pilotChute({ x: 100, y: top - 32 }, true));
    }
    case 'inflating': {
      const top = 52;
      const up = by === 'main'
        ? tag('path', { class: 'r-skyhook', d: `M100 ${top}L106 0` }) + tag('path', { class: 'r-bridle', d: `M100 ${top}Q88 44 76 48` }) + pilotChute({ x: 72, y: 36 }, true)
        : tag('path', { class: 'r-bridle', d: `M100 ${top}V${top - 18}` }) + pilotChute({ x: 100, y: top - 30 }, true);
      return reserveCanopy(false) + tag('path', { class: 'r-line', d: `M100 ${top + 18}V86` }) + bag(100, top, 16, 18) + up;
    }
    case 'open': {
      // The empty bag and the pilot chute: drifting off on their own, or going away with the main.
      const leftovers = by === 'main'
        ? tag('path', { class: 'r-skyhook', d: 'M100 24L106 0' }) + bag(100, 24, 12, 14) + tag('path', { class: 'r-bridle', d: 'M100 24Q92 18 86 20' }) + pilotChute({ x: 82, y: 12 }, true)
        : bag(30, 26, 12, 14) + tag('path', { class: 'r-bridle', d: 'M30 26V16' }) + pilotChute({ x: 30, y: 6 }, true);
      return reserveCanopy(true) + leftovers;
    }
    default: // closed, or the pin just out and the flaps opening: nothing out yet
      return '';
  }
}

/** Where the RSL's riser end is: over the right shoulder while that riser is on; going up with it after. */
function rslEnd(state) {
  const lift = LIFT[state.main] ?? 0;
  if (state.main === 'oneRiser') return add(SCENE.shoulders.right, 4, -26);
  if (lift >= 200) return null; // out of the frame, with the main
  if (lift) return add(SCENE.shoulders.right, 0, -lift - 2);
  return SCENE.rslRing;
}

/** A lanyard: a dark edge under a white middle, so it shows on the container and on the page. */
const lanyard = (d) => tag('path', { class: 'r-rsl-o', d }) + tag('path', { class: 'r-rsl', d });

/**
 * The RSL and what hangs from it: the pin (on its lanyard), the Collins loop on the left cable, the
 * Skyhook's red lanyard. Over the shoulder and along the top of the container while the main is on;
 * straight from the riser once a riser pulls it.
 */
function rsl(state) {
  const { pin, leftCable, overShoulder } = SCENE;
  const has = state.has ?? {};
  const pinIn = state.pin !== 'out';
  const pinInPlace = tag('path', { class: 'r-pin', d: `M${pin.x} ${pin.ring + 2.2}V${pin.bottom}` }) + tag('circle', { class: 'r-pin-ring', cx: pin.x, cy: pin.ring, r: 2.4 });
  // No RSL: the pin in its loop, or gone with the reserve handle's cable.
  if (!has.rsl) return pinIn ? pinInPlace : '';
  const end = rslEnd(state);
  if (!end && !pinIn) return ''; // the RSL went with the main, and the pin with it
  const taut = state.rsl === 'taut';
  // The junction, where the pin's lanyard, the Collins loop and the Skyhook lanyard meet the RSL.
  let at = { x: pin.x, y: pin.ring };
  if (!pinIn) at = taut ? add(end, -4, 16) : { x: 112, y: 176 };
  let d;
  if (pinIn && !taut) d = `M${pt(end)}Q${pt(add(overShoulder, 4, -4))} ${pt(overShoulder)}Q108 186 ${pt(at)}`;
  else if (pinIn) d = `M${pt(end)}L${pt(overShoulder)}L${pt(at)}`;
  else d = `M${pt(end)}L${pt(at)}`;
  let out = lanyard(d);
  out += pinIn
    ? pinInPlace
    : tag('path', { class: 'r-pin', d: `M${pt(add(at, 0, 2.2))}L${pt(add(at, 1.5, 14))}` }) + tag('circle', { class: 'r-pin-ring', cx: at.x, cy: at.y, r: 2.4 });
  // The Collins loop: on the left cable while that riser is on; empty, hanging from the RSL, after.
  if (has.collins) {
    const leftOn = attachedRisers(state.main).left;
    if (leftOn) {
      const pulled = state.leftCable === 'out';
      const loop = pulled ? add(leftCable.loop, 9, -8) : leftCable.loop;
      // After the cutaway handle, the cable is out: the loop rests empty.
      const cable = state.cut ? '' : pulled ? `M${pt(leftCable.from)}Q73 182 ${pt(add(loop, 3, -2.5))}` : `M${pt(leftCable.from)}L${pt(leftCable.to)}`;
      const reach = taut ? `M${pt(at)}L${pt(loop)}` : `M${pt(at)}Q88 191 ${pt(loop)}`;
      out = (cable ? tag('path', { class: 'r-cable', d: cable }) : '') + lanyard(reach) + out
        + tag('ellipse', { class: 'r-collins', cx: loop.x, cy: loop.y, rx: 4, ry: 2.8 })
        // Pulled out by the loop: an arrow along the cable's way out.
        + (pulled ? tag('path', { class: 'r-motion', d: `M${r1(loop.x - 14)} ${r1(loop.y + 13)}L${r1(loop.x - 5)} ${r1(loop.y + 4)}M${r1(loop.x - 10.5)} ${r1(loop.y + 3.5)}L${r1(loop.x - 5)} ${r1(loop.y + 4)}L${r1(loop.x - 5.5)} ${r1(loop.y + 9.5)}` }) : '');
    } else {
      const loop = add(at, -8, 9);
      out += lanyard(`M${pt(at)}L${pt(loop)}`) + tag('ellipse', { class: 'r-collins', cx: loop.x, cy: loop.y, rx: 4, ry: 2.8 });
    }
  }
  // The Skyhook's red lanyard: into the reserve to its hook while closed; to the bag while the main pulls it out.
  if (has.skyhook) {
    const hookAt = { x: 105, y: 204 };
    let sd;
    if (state.hook === 'off') sd = `M${pt(at)}q7 7 4 16`;
    else if (pinIn) sd = `M${pt(at)}Q103 185 105 188`;
    else if (state.reserve === 'bagOut') sd = `M${pt(at)}L100 116`;
    else if (state.reserve === 'lines') sd = `M${pt(at)}L100 70`;
    else if (state.reserve === 'hooked') sd = `M${pt(at)}Q120 160 124 132`;
    else sd = `M${pt(at)}Q${r1(at.x + 6)} ${r1(SCENE.container.y - 9)} 101 ${SCENE.container.y + 6}`; // around the head, into the open reserve
    out += tag('path', { class: 'r-skyhook', d: sd });
    if (pinIn) out += tag('path', { class: 'r-skyhook-in', d: `M105 188L${pt(hookAt)}` }) + tag('rect', { class: 'r-hook', x: hookAt.x - 3.5, y: hookAt.y, width: 7, height: 4, rx: 1.2 });
  }
  return out;
}

/** Air rushing past: the jumper is falling with nothing open above. */
const speedLines = () => tag('path', { class: 'r-speed', d: 'M40 144v26M160 144v26M30 184v28M170 184v28M38 222v20M162 222v20' });

/**
 * The handle being pulled, in the bottom left corner: the cutaway handle (a red pillow) or the reserve
 * handle (metal), each pulled down, to the full length of the arms (CBPq AFF handbook p. 37).
 */
function handle(which) {
  const arrow = tag('path', { class: 'r-handle-pull', d: 'M17 233V246M12 241l5 5 5-5' });
  if (which === 'cutaway') return tag('rect', { class: 'r-handle-cutaway', x: 4, y: 216, width: 26, height: 12, rx: 6 }) + arrow;
  if (which === 'reserve') return tag('rect', { class: 'r-handle-reserve', x: 4, y: 215, width: 26, height: 14, rx: 3 }) + tag('path', { class: 'r-handle-reserve-grip', d: 'M9 222H25' }) + arrow;
  return '';
}

/** The time since the risers let go (UPT's figures for the Skyhook), top right. */
const time = (key) => (key ? tag('text', { class: 'r-time', x: 194, y: 20, 'text-anchor': 'end', 'data-i18n': `rsl.scene.time.${key}` }, '') : '');

/** Danger: the reserve coming out while the main is still on one riser. */
const danger = () => tag('ellipse', { class: 'r-danger', cx: 92, cy: 128, rx: 40, ry: 30 })
  + tag('circle', { class: 'r-alert', cx: 132, cy: 104, r: 8.5 }) + tag('path', { class: 'r-alert-mark', d: 'M132 99v6M132 108.6v.4' });

/**
 * One frame of a cutaway, as SVG.
 * @param {object} state
 * @param {{rsl: boolean, collins: boolean, skyhook: boolean}} state.has What the rig has.
 * @param {string} state.main 'malfunction', 'leftFirst' (the left riser has let go), 'oneRiser' (the
 *   RSL riser has let go alone), 'leaving', 'pulling', 'away', 'gone', or 'none' (still in its container).
 * @param {string} [state.rsl] 'taut' once a riser pulls it.
 * @param {string} [state.leftCable] 'out' once the Collins loop has pulled it.
 * @param {boolean} [state.cut] The cutaway handle has been pulled: its cables are out (of the Collins loop too).
 * @param {string} [state.pin] 'out' once pulled.
 * @param {string} [state.reserve] 'opening', 'pcOut', 'hooked', 'bagOut', 'lines', 'inflating' or 'open'.
 * @param {string} [state.pulledBy] 'main' when the Skyhook pulls the bag out; the pilot chute otherwise.
 * @param {string} [state.hook] 'off' once the Skyhook has let the bridle go (a total malfunction).
 * @param {boolean} [state.freefall] Falling with nothing open above.
 * @param {string} [state.handle] 'cutaway' or 'reserve': the handle being pulled.
 * @param {string} [state.time] 't02', 't04' or 't05'.
 * @param {boolean} [state.danger] The reserve coming out with the main still on.
 * @param {string} [className] The <svg>'s class.
 */
export function frame(state, className = 'rsl-frame') {
  const { width, height } = SCENE;
  const body = (state.freefall ? speedLines() : '')
    + main(state)
    + reserve(state)
    + jumper(state)
    + rsl(state)
    + (state.danger ? danger() : '')
    + handle(state.handle)
    + time(state.time);
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${body}</svg>`;
}
