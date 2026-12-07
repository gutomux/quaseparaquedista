/**
 * Makes the 3-ring guide's assembly animation, images/tres-argolas/montagem.gif, from the frames
 * drawn by scripts/draw-tres-argolas.mjs (animationFrames), plus montagem.png, a still of the
 * finished assembly shown instead to people who turn animations off.
 *
 * Run `node scripts/animate-tres-argolas.mjs` after changing the drawings: the GIF carries a
 * fingerprint of its frames, and a test says when it no longer matches them.
 *
 * It needs Google Chrome: each frame (an SVG) is drawn by the browser, and the pixels are joined
 * into a GIF here (one 256-colour palette for all frames; each frame stores only what changed).
 * Set CHROME to the browser's path if it isn't in the usual macOS place.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { animationFrames, animationHash, stillFrame, FRAME } from './draw-tres-argolas.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT_GIF = new URL('../images/tres-argolas/montagem.gif', import.meta.url);
const OUT_PNG = new URL('../images/tres-argolas/montagem.png', import.meta.url);
/** The text the GIF's comment starts with, before the frames' fingerprint (read by the tests). */
export const HASH_LABEL = 'quaseparaquedista tres-argolas frames sha256:';

/* ---------- Drawing the frames in Chrome ---------- */

/** In the page: draws an SVG on a canvas and returns its pixels (RGBA) or a PNG, as base64. */
const RENDER = `window.renderFrame = async (svg, w, h, png) => {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(url);
  if (png) return canvas.toDataURL('image/png').split(',')[1];
  const data = ctx.getImageData(0, 0, w, h).data;
  let s = '';
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
  return btoa(s);
};`;

async function withChrome(work) {
  const dir = mkdtempSync(join(tmpdir(), 'tres-argolas-'));
  const port = 9500 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    let ws;
    for (let i = 0; i < 60 && !ws; i++) {
      try {
        const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
        if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
      } catch {
        await sleep(250);
      }
    }
    if (!ws) throw new Error(`Chrome did not start (looked for it at ${CHROME}; set CHROME to its path)`);
    await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
    let id = 0;
    const pending = new Map();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (pending.has(m.id)) {
        pending.get(m.id)(m);
        pending.delete(m.id);
      }
    });
    const evaluate = (expression) => new Promise((resolve, reject) => {
      const i = ++id;
      pending.set(i, (m) => {
        const r = m.result;
        if (m.error || r?.exceptionDetails) reject(new Error(JSON.stringify(m.error || r.exceptionDetails)));
        else resolve(r.result.value);
      });
      ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    await evaluate(RENDER);
    const result = await work(evaluate);
    ws.close();
    return result;
  } finally {
    chrome.kill();
    await sleep(300);
    rmSync(dir, { recursive: true, force: true });
  }
}

/* ---------- Joining them into a GIF ---------- */

/** The 256 colours used most across all frames (the drawings are flat, so these cover them). */
function buildPalette(frames) {
  const counts = new Map();
  for (const f of frames) {
    for (let i = 0; i < f.length; i += 4) {
      const k = (f[i] << 16) | (f[i + 1] << 8) | f[i + 2];
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 256).map(([k]) => k);
}

/** Each pixel → the index of the nearest palette colour. */
function toIndices(rgba, palette, cache) {
  const out = new Uint8Array(rgba.length / 4);
  for (let p = 0, i = 0; i < rgba.length; i += 4, p++) {
    const k = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
    let best = cache.get(k);
    if (best === undefined) {
      let d = Infinity;
      for (let j = 0; j < palette.length; j++) {
        const c = palette[j];
        const dr = (c >> 16) - rgba[i];
        const dg = ((c >> 8) & 255) - rgba[i + 1];
        const db = (c & 255) - rgba[i + 2];
        const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (dist < d) { d = dist; best = j; }
      }
      cache.set(k, best);
    }
    out[p] = best;
  }
  return out;
}

/** GIF's LZW compression of colour indices (8-bit), as in the GIF89a specification. */
function lzw(indices) {
  const MIN = 8;
  const clear = 1 << MIN;
  const eoi = clear + 1;
  let size = MIN + 1;
  let next = eoi + 1;
  let table = new Map();
  const bytes = [];
  let cur = 0;
  let bits = 0;
  const emit = (code) => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) {
      bytes.push(cur & 255);
      cur >>>= 8;
      bits -= 8;
    }
  };
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const code = table.get(key);
    if (code !== undefined) {
      prefix = code;
      continue;
    }
    emit(prefix);
    if (next === 4096) {
      emit(clear);
      table = new Map();
      next = eoi + 1;
      size = MIN + 1;
    } else {
      if (next >= 1 << size) size++;
      table.set(key, next++);
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) bytes.push(cur & 255);
  return bytes;
}

/** Data in GIF sub-blocks: up to 255 bytes each, with its length first, then an empty block. */
function subBlocks(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const part = bytes.slice(i, i + 255);
    out.push(part.length, ...part);
  }
  out.push(0);
  return out;
}

/** The smallest rectangle where two frames differ, or null if they're the same. */
function changed(a, b, w, h) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (a[y * w + x] !== b[y * w + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function encodeGif({ width, height, palette, frames, comment }) {
  const out = [];
  const u16 = (v) => [v & 255, (v >> 8) & 255];
  out.push(...Buffer.from('GIF89a'), ...u16(width), ...u16(height), 0xf7, 0, 0);
  for (let i = 0; i < 256; i++) {
    const c = palette[i] ?? 0;
    out.push((c >> 16) & 255, (c >> 8) & 255, c & 255);
  }
  out.push(0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 0x03, 0x01, 0x00, 0x00, 0x00); // loop forever
  out.push(0x21, 0xfe, ...subBlocks([...Buffer.from(comment)]));

  // Frames that change nothing just make the one before last longer.
  const kept = [];
  let previous = null;
  for (const f of frames) {
    const box = previous ? changed(previous, f.indices, width, height) : { x: 0, y: 0, w: width, h: height };
    if (!box) kept[kept.length - 1].ms += f.ms;
    else kept.push({ ...f, box });
    previous = f.indices;
  }
  for (const { indices, ms, box } of kept) {
    const delay = Math.max(2, Math.round(ms / 10));
    out.push(0x21, 0xf9, 0x04, 0x04, ...u16(delay), 0x00, 0x00); // keep the previous frame under this one
    out.push(0x2c, ...u16(box.x), ...u16(box.y), ...u16(box.w), ...u16(box.h), 0x00);
    const part = new Uint8Array(box.w * box.h);
    for (let y = 0; y < box.h; y++) part.set(indices.subarray((box.y + y) * width + box.x, (box.y + y) * width + box.x + box.w), y * box.w);
    out.push(8, ...subBlocks(lzw(part)));
  }
  out.push(0x3b);
  return { gif: Buffer.from(out), frames: kept.length };
}

async function main() {
  const frames = animationFrames();
  const { width, height } = FRAME;
  const { pixels, still } = await withChrome(async (evaluate) => {
    const pixels = [];
    for (const [i, f] of frames.entries()) {
      const b64 = await evaluate(`renderFrame(${JSON.stringify(f.svg)}, ${width}, ${height}, false)`);
      pixels.push(new Uint8Array(Buffer.from(b64, 'base64')));
      if ((i + 1) % 20 === 0) console.log(`Drawn ${i + 1} of ${frames.length} frames`);
    }
    const still = Buffer.from(await evaluate(`renderFrame(${JSON.stringify(stillFrame())}, ${width}, ${height}, true)`), 'base64');
    return { pixels, still };
  });
  const palette = buildPalette(pixels);
  const cache = new Map();
  const indexed = pixels.map((p, i) => ({ indices: toIndices(p, palette, cache), ms: frames[i].ms }));
  const { gif, frames: stored } = encodeGif({ width, height, palette, frames: indexed, comment: HASH_LABEL + animationHash(frames) });
  await writeFile(OUT_GIF, gif);
  await writeFile(OUT_PNG, still);
  console.log(`montagem.gif: ${stored} frames, ${(gif.length / 1024).toFixed(0)} KB; montagem.png: ${(still.length / 1024).toFixed(0)} KB`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
