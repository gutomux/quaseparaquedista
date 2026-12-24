// node scripts/jumper/bake.mjs [sources folder] [out folder]
//
// Bakes the freefall simulator's realistic jumper into data/jumper/ (or the out folder given): a MakeHuman
// body (CC0: base mesh hm08, macro target, "game engine" rig and weights, skin, eyes, eyebrows, shoes)
// wearing a one-piece suit from the MakeHuman community's asset packs (CC-BY, Elvaerwyn), written as
// jumper.json + jumper.bin (+ .gz) + three small pictures + CREDITS.txt.
//
// The rig is NOT baked: the page builds it with the 3D gear page's own js/gear3d/model.js and puts it on
// this body (js/freefall/3d/wear.js). Here the suit is only pressed in under where the rig will lie, so
// cloth and gear do not cut through each other. So: BAKE AGAIN WHEN THE RIG'S SHAPE CHANGES on the gear
// page (a test in tests/freefall3d.test.js fails until then), and run `npm test` afterwards.
//
// The source files are other people's and are not in the repository: `node scripts/jumper/fetch.mjs`
// downloads them (sources.mjs lists them with their fingerprints) into `.jumper-sources/`. The same
// sources and the same gear give the same files, byte for byte. Needs macOS (its `sips` makes the pictures).
import { writeFileSync, mkdirSync, readFileSync, statSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync, inflateSync, deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { join, dirname, resolve, posix } from 'node:path';
import { readObj, applyTarget, mean, readMhclo, fitProxy, proxyWeights } from './makehuman.mjs';
import { SOURCES, checkSources } from './sources.mjs';
// The same fitting code the page uses (one copy): where each point of the rig goes on this body.
import { makeFit, rigSurface, rigSamples, gridOf, rigPrint, RIG_PARTS } from '../../js/freefall/3d/wearfit.js';
// And the same packing the page unpacks with.
import { packArray, fileId, MAGIC, HEADER } from '../../js/freefall/3d/pack.js';
// The gear this person will wear, from the 3D gear page.
import * as THREE from '../../js/gear3d/three.js';
import * as model from '../../js/gear3d/model.js';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const DL = resolve(process.argv[2] ?? join(repo, '.jumper-sources'));
const OUT = resolve(process.argv[3] ?? join(repo, 'data/jumper'));
if (process.platform !== 'darwin') throw new Error('The bake makes its pictures with macOS\'s sips: run it on a Mac.');
const faults = checkSources(DL);
if (faults.length) {
  console.error(`The bake's source files in ${DL} are not all there and right:\n  ${faults.join('\n  ')}\nRun: node scripts/jumper/fetch.mjs`);
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
/** Where a source file is. Only the files on the checked list are ever opened, also when one file names another. */
const listed = new Set(SOURCES.map((source) => source.path));
const src = (...parts) => {
  const path = posix.normalize(parts.join('/'));
  if (!listed.has(path)) throw new Error(`The bake asked for a file that is not on its list of sources (sources.mjs): ${path}`);
  return join(DL, path);
};
/** The owner's choices of 2026-12-23: this suit ("the coverall") and this face. */
const SUIT = { file: 'suits03/clothes/elvs_male_coveralls_1/elvs_male_coveralls_1.mhclo', title: 'Male coveralls 1', page: 'https://static.makehumancommunity.org/assets/assetpacks/suits03.html' };
const SKIN = 'young_caucasian_male';
const BROW = 'eyebrow001';
const HEIGHT = 1.76;

// ---- tiny vector helpers (points are [x, y, z])
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- the body: metres, feet on the ground, y up, facing +z, its LEFT at +x (as the gear page's jumper)
const base = readObj(src('mpfb2/base.obj'));
applyTarget(base.V, src('mpfb2/caucasian-male-young.target.gz'), 1);
const bodyFaces = base.groups.get('body');
const bodyIds = [...new Set(bodyFaces.flatMap((f) => f.v))];
let [lo, hi] = [Infinity, -Infinity];
for (const i of bodyIds) { lo = Math.min(lo, base.V[i][1]); hi = Math.max(hi, base.V[i][1]); }
const S = HEIGHT / (hi - lo);
const P = base.V.map((v) => [v[0] * S, (v[1] - lo) * S, v[2] * S]);
const J = {};
for (const [name, faces] of base.groups) if (name.startsWith('joint-')) J[name] = mean(P, [...new Set(faces.flatMap((f) => f.v))]);

// ---- bones (rest rotation = identity; a bone sits at its head joint)
const rigJson = JSON.parse(readFileSync(src('mpfb2/rig.game_engine.json'), 'utf8'));
const weightsJson = JSON.parse(readFileSync(src('mpfb2/weights.game_engine.json'), 'utf8')).weights;
const posOf = (end) => (end.strategy === 'CUBE' ? J[end.cube_name] : mean(P, end.vertex_indices));
const order = [];
const visit = (name) => { if (order.includes(name)) return; const p = rigJson[name].parent; if (p) visit(p); order.push(name); };
Object.keys(rigJson).forEach(visit);
const bones = order.map((name) => ({ name, parent: rigJson[name].parent ? order.indexOf(rigJson[name].parent) : -1, head: posOf(rigJson[name].head), tail: posOf(rigJson[name].tail) }));
const B = Object.fromEntries(bones.map((b, i) => [b.name, i]));
const W = P.map(() => new Map());
for (const [bone, list] of Object.entries(weightsJson)) for (const [vi, w] of list) if (w > 0) W[vi].set(B[bone], (W[vi].get(B[bone]) || 0) + w);
for (const m of W) { let s = 0; for (const w of m.values()) s += w; if (s > 0) for (const [k, w] of m) m.set(k, w / s); }
// A bone at each wrist that takes the hand's twist, so the forearm turns with the hand instead of pinching.
for (const s of ['l', 'r']) {
  const [el, wr] = [J[`joint-${s}-elbow`], J[`joint-${s}-hand`]];
  bones.push({ name: `lowerarm_twist_${s}`, parent: B[`lowerarm_${s}`], head: wr, tail: wr });
  B[`lowerarm_twist_${s}`] = bones.length - 1;
  const d = sub(wr, el); const l2 = dot(d, d);
  for (let vi = 0; vi < P.length; vi += 1) {
    const w = W[vi].get(B[`lowerarm_${s}`]);
    if (!w) continue;
    const k = smooth(0.15, 0.95, dot(sub(P[vi], el), d) / l2);
    if (k <= 0) continue;
    W[vi].set(B[`lowerarm_${s}`], w * (1 - k));
    W[vi].set(B[`lowerarm_twist_${s}`], (W[vi].get(B[`lowerarm_twist_${s}`]) || 0) + w * k);
  }
}
const wOf = (map, names) => names.reduce((s, n) => s + (map.get(B[n]) || 0), 0);
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((k) => `${f}_0${k}`));
const handBones = (s) => [`hand_${s}`, ...FINGERS.map((f) => `${f}_${s}`)];

// ---- meshes: each is a list of render vertices (a source vertex may be split by its UVs) and triangles
const meshes = {};
function makeMesh(name, { uv = false, normal = false, color = false } = {}) {
  const m = { name, pos: [], w: [], uv: uv ? [] : null, nrm: normal ? [] : null, col: color ? [] : null, index: [], src: [], keys: new Map() };
  meshes[name] = m;
  return m;
}
function vertex(m, key, position, weights, { uv, color } = {}) {
  let i = m.keys.get(key);
  if (i === undefined) {
    i = m.pos.length;
    m.keys.set(key, i);
    m.pos.push(position); m.w.push(weights);
    if (m.uv) m.uv.push(uv);
    if (m.col) m.col.push(color);
  }
  return i;
}
const triangles = (ids) => (ids.length === 3 ? [ids] : [[ids[0], ids[1], ids[2]], [ids[0], ids[2], ids[3]]]);

// ---- the suit
const suitClo = readMhclo(src(SUIT.file));
const suitObj = readObj(src(dirname(SUIT.file), suitClo.obj));
const suitP = fitProxy(suitClo, P);
const suitW = proxyWeights(suitClo, W);
const suitFaces = suitObj.faces.flatMap((f) => triangles(f.v));

// ---- shoes (the geometry only: their photo texture carries a sports brand's marks)
const shoeClo = readMhclo(src('system-assets/clothes/shoes05/shoes05.mhclo'));
const shoeObj = readObj(src('system-assets/clothes/shoes05', shoeClo.obj));
const shoeP = fitProxy(shoeClo, P);
const shoeW = proxyWeights(shoeClo, W);

// ---- the skin that shows: the head and neck above the collar, the hands beyond the cuffs
const collarTop = Math.max(...suitP.filter((p) => Math.abs(p[0]) < 0.09).map((p) => p[1]));
const cuff = {};
for (const s of ['l', 'r']) {
  const [el, wr] = [J[`joint-${s}-elbow`], J[`joint-${s}-hand`]];
  const axis = norm(sub(wr, el));
  const side = s === 'l' ? 1 : -1;
  // How far the sleeve reaches along the forearm (0 at the wrist joint, positive toward the fingers).
  const reach = Math.max(...suitP.filter((p) => p[0] * side > 0.3).map((p) => dot(sub(p, wr), axis)));
  cuff[s] = { wr, axis, reach };
}
// Each piece of clothing lists the body's vertices it hides (delete_verts). The skin that shows is the rest: the
// head and neck down into the collar, and the hands. A face stays when any of its corners does, so the skin
// always reaches a little under the cloth.
const hidden = new Set([...suitClo.deleteVerts, ...shoeClo.deleteVerts]);
const skinFaces = bodyFaces.filter((f) => f.v.some((i) => !hidden.has(i)));
// Normals per source vertex, so the skin shades smoothly across the seams of its UVs.
const skinN = new Map();
for (const f of skinFaces) {
  for (const t of triangles(f.v)) {
    const n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]));
    for (const i of t) skinN.set(i, add(skinN.get(i) || [0, 0, 0], n));
  }
}
const skin = makeMesh('skin', { uv: true, normal: true });
for (const f of skinFaces) {
  const ids = f.v.map((vi, k) => {
    const i = vertex(skin, `${vi}/${f.t[k]}`, P[vi], W[vi], { uv: base.VT[f.t[k]] });
    skin.nrm[i] = norm(skinN.get(vi));
    return i;
  });
  for (const t of triangles(ids)) skin.index.push(...t);
}

const suit = makeMesh('suit');
suitP.forEach((p, i) => vertex(suit, i, p, suitW[i]));
for (const t of suitFaces) suit.index.push(...t);

// Above the ankle these shoes are only a tube that fills the leg: the trousers hide it, so it is left out.
const SHOE_TOP = 0.14;
const shoes = makeMesh('shoes', { color: true });
{
  const floor = Math.min(...shoeP.map((p) => p[1]));
  for (const f of shoeObj.faces) {
    if (f.v.every((i) => shoeP[i][1] > SHOE_TOP)) continue;
    const sole = f.v.every((i) => shoeP[i][1] < floor + 0.03);
    const ids = f.v.map((vi) => vertex(shoes, `${vi}/${sole ? 1 : 0}`, shoeP[vi], shoeW[vi], { color: sole ? 1 : 0 }));
    for (const t of triangles(ids)) shoes.index.push(...t);
  }
}

// ---- eyes and eyebrows (MakeHuman's own, fitted like clothes)
function proxyMesh(name, file, options = {}) {
  const clo = readMhclo(src(file));
  const obj = readObj(src(dirname(file), clo.obj));
  const p = fitProxy(clo, P);
  const w = proxyWeights(clo, W);
  const m = makeMesh(name, { uv: true, ...options });
  for (const f of obj.faces) {
    const ids = f.v.map((vi, k) => vertex(m, `${vi}/${f.t[k]}`, p[vi], w[vi].size ? w[vi] : new Map([[B.head, 1]]), { uv: obj.VT[f.t[k]] }));
    for (const t of triangles(ids)) m.index.push(...t);
  }
  return { clo, p };
}
const eyeFit = proxyMesh('eyes', 'system-assets/eyes/low-poly/low-poly.mhclo');
proxyMesh('brows', `system-assets/eyebrows/${BROW}/${BROW}.mhclo`);

// ---- where the gear page's head gear goes: its goggles are a band 0.107 m in front of the head's middle
const eyeIds = (s) => [...new Set(base.groups.get(`helper-${s}-eye`).flatMap((f) => f.v))];
const eyeC = mean(P, eyeIds('l'));
const eyeFront = Math.max(...eyeIds('l').map((i) => P[i][2]));
const headIds = bodyIds.filter((i) => (W[i].get(B.head) || 0) > 0.9 && P[i][1] > J['joint-head'][1]);
const headBox = [0, 1, 2].map((k) => [Math.min(...headIds.map((i) => P[i][k])), Math.max(...headIds.map((i) => P[i][k]))]);
// The face's middle line, to find the chin: its front (under the lips) and its lowest point.
const profile = bodyIds.filter((i) => Math.abs(P[i][0]) < 0.006 && P[i][2] > 0.06 && P[i][1] < eyeC[1] + 0.02 && P[i][1] > eyeC[1] - 0.17).sort((a, b) => P[b][1] - P[a][1]);
const lowFace = profile.filter((i) => P[i][1] < eyeC[1] - 0.095);
const chinFront = lowFace.reduce((a, i) => (P[i][2] > P[a][2] ? i : a), lowFace[0]);
const chinLow = lowFace.filter((i) => P[i][2] > P[chinFront][2] - 0.035).reduce((a, i) => (P[i][1] < P[a][1] ? i : a), chinFront);
// Where a chin cup rests: the point of the chin furthest forward and down (the cup of the gear page's helmet faces that way).
const CUP_OUT = [-0.8, 0.6]; // (y, z)
const chinRest = lowFace.filter((i) => P[i][1] >= P[chinLow][1] - 1e-6 && P[i][2] >= P[chinLow][2] - 1e-6).reduce((a, i) => (P[i][1] * CUP_OUT[0] + P[i][2] * CUP_OUT[1] > P[a][1] * CUP_OUT[0] + P[a][2] * CUP_OUT[1] ? i : a), chinFront);
const meta = {
  head: { box: headBox, eye: eyeC, eyeFront, top: headBox[1][1], chin: { front: [P[chinFront][1], P[chinFront][2]], bottom: [P[chinLow][1], P[chinLow][2]], rest: [P[chinRest][1], P[chinRest][2]], out: CUP_OUT } },
  collarTop,
  cuff: Object.fromEntries(Object.entries(cuff).map(([s, c]) => [s, c.reach])),
};
// The left sleeve's radius where the altimeter sits (3 to 8 cm before the wrist).
{
  const { wr, axis } = cuff.l;
  const radii = [];
  for (const p of suitP) { const t = dot(sub(p, wr), axis); if (p[0] > 0.3 && t > -0.08 && t < -0.03) radii.push(len(sub(sub(p, wr), mul(axis, t)))); }
  radii.sort((a, b) => a - b);
  meta.sleeve = { mean: radii.reduce((t, x) => t + x, 0) / radii.length, p80: radii[Math.floor(radii.length * 0.8)], max: radii.at(-1) };
}

// ---- the rig from the gear page, placed on this body; the suit is pressed under it
{
  // The left thigh's middle and size where the leg strap goes round it (the bare leg: the cloth is cinched to it).
  const thigh = (y) => {
    let [x0, x1, z0, z1] = [9, -9, 9, -9];
    for (const i of bodyIds) { const p = P[i]; if (p[0] > 0.004 && Math.abs(p[1] - y) < 0.012) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); } }
    return { c: [(x0 + x1) / 2, (z0 + z1) / 2], r: (x1 - x0 + z1 - z0) / 4 };
  };
  meta.thigh = thigh(0.8);
}
const rigBuilt = model.buildRig();
rigBuilt.rig.updateMatrixWorld(true);
// The gear this person is fitted to, as short prints of each part's shape (wearfit.js rigPrint). A test compares
// them with the gear page as it is: when a part changes there, the person must be baked again.
meta.rig = rigPrint(THREE, rigBuilt.parts, [...RIG_PARTS, 'helmet', 'radio', 'goggles', 'altimeter']);
const surface = rigSurface(THREE, rigBuilt.parts, { spacing: 0.006 });

// Smoothed outward directions of the suit, and who is next to whom.
const neighbours = suitP.map(() => new Set());
for (const [a, b, c] of suitFaces) { neighbours[a].add(b).add(c); neighbours[b].add(a).add(c); neighbours[c].add(a).add(b); }
function suitNormals(positions, passes = 6) {
  let n = positions.map(() => [0, 0, 0]);
  for (const [a, b, c] of suitFaces) {
    const f = cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]));
    for (const i of [a, b, c]) n[i] = add(n[i], f);
  }
  n = n.map(norm);
  for (let k = 0; k < passes; k += 1) n = n.map((x, i) => { let s = x; for (const j of neighbours[i]) s = add(s, n[j]); return norm(s); });
  return n;
}
const legSide = suitW.map((m) => { const d = wOf(m, ['thigh_l', 'calf_l']) - wOf(m, ['thigh_r', 'calf_r']); return d > 0.01 ? 1 : d < -0.01 ? -1 : 0; });
/**
 * For each suit vertex: how far along its outward direction the lowest piece of gear over it is
 * (null where no gear lies over it), looking from `below` under the cloth to `above` over it.
 */
function gearOver(positions, normals, samples, grid, { radius = 0.011, below = 0.05, above = 0.03, stride = 1 } = {}) {
  const out = new Array(positions.length).fill(null);
  const hard = new Array(positions.length).fill(false);
  for (let i = 0; i < positions.length; i += stride) {
    const [p, n] = [positions[i], normals[i]];
    let best = Infinity; let bestHard = false;
    const seen = new Set();
    for (let h = -below; h <= above + 1e-9; h += 0.02) {
      grid.near([p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h], (k) => {
        if (seen.has(k)) return;
        seen.add(k);
        if (samples.side[k] && legSide[i] && samples.side[k] !== legSide[i]) return; // the other leg's strap
        const d = sub(samples.points[k], p);
        const along = dot(d, n);
        if (along < -below || along > above) return;
        const off = Math.hypot(...sub(d, mul(n, along)));
        if (off > radius) return;
        if (along < best) { best = along; bestHard = samples.hard[k]; }
      });
    }
    if (best < Infinity) { out[i] = best; hard[i] = bestHard; }
  }
  return { over: out, hard };
}
const GAP = 0.0025; // the cloth ends this far under the gear
const SLOPE = 0.7; // how steeply the cloth may step between two of its neighbouring points
const edge = (i, j) => len(sub(suitP[i], suitP[j]));
const restNormals = suitNormals(suitP);
function pressUnder(fitNow, { report = false, stride = 1 } = {}) {
  const samples = rigSamples(surface, fitNow);
  const { over, hard } = gearOver(suitP, restNormals, samples, gridOf(samples.points, 0.02), { stride });
  // How well the rig sits: where gear lies over the cloth, how far the cloth is from just under it.
  const all = over.filter((h) => h !== null).map((h) => clamp(h - GAP, -0.05, 0.05));
  const cost = all.reduce((s, t) => s + t * t, 0) / (all.length || 1);
  if (stride > 1) return { cost };
  // Where gear lies over the cloth, the cloth goes to just under it: pushed in wherever it would cut through,
  // lifted to meet a soft piece (a strap, a pad) that would otherwise float up to 2.5 cm above it.
  const want = over.map((h, i) => {
    if (h === null) return null;
    const t = h - GAP;
    if (t <= 0) return t;
    return !hard[i] && t < 0.025 ? t : null;
  });
  // Around those places the cloth follows, fading out over a few centimetres.
  let move = want.map((t) => t ?? 0);
  for (let k = 0; k < 24; k += 1) {
    move = move.map((t, i) => {
      if (want[i] !== null) return want[i];
      let s = 0; for (const j of neighbours[i]) s += move[j];
      return 0.86 * (s / (neighbours[i].size || 1));
    });
  }
  // No steps in the cloth: next to a place that is pushed in, the cloth comes back out no steeper than SLOPE
  // (it only ever goes further in, so it still never cuts through the gear).
  for (let pass = 0, changed = true; changed && pass < 60; pass += 1) {
    changed = false;
    for (let i = 0; i < move.length; i += 1) {
      for (const j of neighbours[i]) {
        const limit = move[j] + SLOPE * edge(i, j);
        if (move[i] > limit + 1e-6) { move[i] = limit; changed = true; }
      }
    }
  }
  if (report) {
    const sorted = [...all].sort((a, b) => a - b);
    const q = (t) => (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * t))] * 100).toFixed(1);
    console.log(`press: ${samples.points.length} gear samples; ${all.length} of ${suitP.length} suit vertices under gear; cloth to move (cm, + out) p5 ${q(0.05)} p25 ${q(0.25)} median ${q(0.5)} p75 ${q(0.75)} p95 ${q(0.95)}; rms ${(Math.sqrt(cost) * 100).toFixed(2)} cm`);
  }
  return { move, cost, covered: want.map((t) => t !== null) };
}
// Place the rig where the cloth has to move least: a little up or down, forward or back (the rig keeps its size).
let placed = null;
for (const dy of [-0.005, 0.003, 0.011, 0.019, 0.027]) for (const dz of [0.02, 0.028, 0.036, 0.044]) {
  const candidate = makeFit({ dy, dz, s: 1, thigh: meta.thigh });
  const { cost } = pressUnder(candidate, { stride: 6 });
  if (!placed || cost < placed.cost) placed = { cost, fit: candidate, dz };
}
const { fit } = placed;
console.log(`rig placed: scale 1, up ${(fit.params.dy * 100).toFixed(1)} cm, forward ${(placed.dz * 100).toFixed(1)} cm (rms move ${(Math.sqrt(placed.cost) * 100).toFixed(2)} cm)`);
{
  const { move, covered } = pressUnder(fit, { report: true });
  suitP.forEach((p, i) => { suit.pos[i] = add(p, mul(restNormals[i], move[i])); });
  // Under the gear the cloth is held by the harness: it stays with the trunk when an arm moves.
  const armBones = ['l', 'r'].flatMap((s) => [`clavicle_${s}`, `upperarm_${s}`, `lowerarm_${s}`]).map((n) => B[n]);
  let hold = covered.map((c) => (c ? 1 : 0));
  for (let k = 0; k < 6; k += 1) hold = hold.map((h, i) => { if (covered[i]) return 1; let s = 0; for (const j of neighbours[i]) s += hold[j]; return 0.8 * (s / (neighbours[i].size || 1)); });
  suit.w = suit.w.map((m, i) => {
    if (hold[i] < 0.02 || suit.pos[i][1] < 1.2) return m;
    const next = new Map(m);
    let moved = 0;
    for (const b of armBones) { const w = next.get(b); if (w) { next.set(b, w * (1 - hold[i])); moved += w * hold[i]; } }
    if (moved > 0) next.set(B.spine_03, (next.get(B.spine_03) || 0) + moved);
    return next;
  });
}
meta.rigFit = fit.params;

// ---- the trouser legs go over the shoes: where a shoe would show through the cloth, the cloth moves out to just over it
{
  const MARGIN = 0.005;
  const samples = []; const normals = [];
  for (const side of [1, -1]) {
    const faces = shoeObj.faces.filter((f) => !f.v.every((i) => shoeP[i][1] > SHOE_TOP) && shoeP[f.v[0]][0] * side > 0).flatMap((f) => triangles(f.v));
    const middle = mul(faces.reduce((c, t) => add(c, add(add(shoeP[t[0]], shoeP[t[1]]), shoeP[t[2]])), [0, 0, 0]), 1 / (3 * faces.length));
    const list = faces.map((t) => { const [a, bb, c] = t.map((i) => shoeP[i]); return { a, bb, c, n: cross(sub(bb, a), sub(c, a)) }; });
    // Which way is out: away from the shoe's middle, for most of its surface.
    const sign = list.reduce((t, f) => t + dot(f.n, sub(mul(add(add(f.a, f.bb), f.c), 1 / 3), middle)), 0) < 0 ? -1 : 1;
    for (const f of list) {
      const area = len(f.n) / 2;
      const n = mul(norm(f.n), sign);
      const count = clamp(Math.round(area / (0.004 * 0.004)), 1, 80);
      for (let k = 0; k < count; k += 1) {
        const [u, v] = count === 1 ? [1 / 3, 1 / 3] : [(k + 0.5) / count, (k * 0.6180339887) % 1];
        const r = Math.sqrt(u);
        const [wa, wb, wc] = count === 1 ? [1 / 3, 1 / 3, 1 / 3] : [1 - r, r * (1 - v), r * v];
        samples.push(add(add(mul(f.a, wa), mul(f.bb, wb)), mul(f.c, wc))); normals.push(n);
      }
    }
  }
  const grid = gridOf(samples, 0.03);
  const now = suit.pos.map((p) => p);
  const need = now.map((p, i) => {
    if (p[1] > SHOE_TOP + 0.08) return 0;
    let best = Infinity; let at = -1;
    grid.near(p, (k) => { const d = len(sub(samples[k], p)); if (d < best) { best = d; at = k; } });
    if (at < 0 || best > 0.03) return 0;
    const depth = MARGIN - dot(sub(p, samples[at]), normals[at]); // how far the cloth is short of lying MARGIN over the shoe
    if (depth <= 0) return 0;
    return Math.min(0.035, depth / Math.max(0.5, dot(normals[at], restNormals[i])));
  });
  // Round those places the cloth follows, coming back no steeper than SLOPE.
  const out = [...need];
  for (let pass = 0, changed = true; changed && pass < 60; pass += 1) {
    changed = false;
    for (let i = 0; i < out.length; i += 1) for (const j of neighbours[i]) {
      const least = out[j] - SLOPE * edge(i, j);
      if (out[i] < least - 1e-6) { out[i] = least; changed = true; }
    }
  }
  let moved = 0;
  now.forEach((p, i) => { if (out[i] > 0) { suit.pos[i] = add(p, mul(restNormals[i], out[i])); moved += 1; } });
  console.log(`shoes: ${samples.length} surface points; ${need.filter((x) => x > 0).length} cloth points were on or under a shoe (deepest ${(Math.max(0, ...need) * 100).toFixed(1)} cm); ${moved} moved`);
}

// ---- textures (resized with macOS's sips; the page loads these, never the originals)
const sips = (args) => execFileSync('/usr/bin/sips', args, { stdio: 'ignore' });
/** A PNG's pixels (8 bits a channel, RGB or RGBA, not interlaced: what the skins are). */
function readPng(file) {
  const bytes = readFileSync(file);
  let at = 8; let header = null; const packed = [];
  while (at < bytes.length) {
    const size = bytes.readUInt32BE(at); const type = bytes.toString('latin1', at + 4, at + 8);
    if (type === 'IHDR') header = { width: bytes.readUInt32BE(at + 8), height: bytes.readUInt32BE(at + 12), depth: bytes[at + 16], kind: bytes[at + 17], interlace: bytes[at + 20] };
    if (type === 'IDAT') packed.push(bytes.subarray(at + 8, at + 8 + size));
    at += 12 + size;
  }
  if (!header || header.depth !== 8 || ![2, 6].includes(header.kind) || header.interlace) throw new Error(`readPng: ${file} is not a plain 8-bit RGB picture`);
  const { width, height } = header; const c = header.kind === 2 ? 3 : 4; const row = width * c;
  const lines = inflateSync(Buffer.concat(packed));
  const data = new Uint8Array(row * height);
  for (let y = 0; y < height; y += 1) {
    const filter = lines[y * (row + 1)]; const from = y * (row + 1) + 1; const to = y * row;
    for (let x = 0; x < row; x += 1) {
      const left = x >= c ? data[to + x - c] : 0; const up = y ? data[to + x - row] : 0; const corner = x >= c && y ? data[to + x - row - c] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) { const p = left + up - corner; const [a, b, d] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)]; guess = a <= b && a <= d ? left : b <= d ? up : corner; }
      data[to + x] = (lines[from + x] + guess) & 255;
    }
  }
  return { width, height, channels: c, data };
}
function writePng(file, { width, height, channels, data }) {
  const row = width * channels;
  const lines = Buffer.alloc((row + 1) * height); // every line with filter 0
  for (let y = 0; y < height; y += 1) lines.set(data.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  const chunk = (type, body) => { const b = Buffer.alloc(12 + body.length); b.writeUInt32BE(body.length, 0); b.write(type, 4, 'latin1'); body.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + body.length)), 8 + body.length); return b; };
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = channels === 3 ? 2 : 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(lines, { level: 3 })), chunk('IEND', Buffer.alloc(0))]));
}
/** The parts of its picture a mesh uses: one box per connected piece, in picture fractions (v grows upward), with room round it. */
function usedRects(m, margin = 0.012) {
  const parent = Int32Array.from({ length: m.pos.length }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let t = 0; t < m.index.length; t += 3) { const r = find(m.index[t]); parent[find(m.index[t + 1])] = r; parent[find(m.index[t + 2])] = r; }
  const boxes = new Map();
  for (const i of new Set(m.index)) {
    const r = find(i); const [u, v] = m.uv[i]; const b = boxes.get(r) ?? [1, 1, 0, 0];
    boxes.set(r, [Math.min(b[0], u), Math.min(b[1], v), Math.max(b[2], u), Math.max(b[3], v)]);
  }
  return [...boxes.values()].map(([u0, v0, u1, v1]) => [u0 - margin, v0 - margin, u1 + margin, v1 + margin]);
}
const skinSource = `system-assets/skins/${SKIN}`;
const skinPng = readFileSync(src(skinSource, `${SKIN}.mhmat`), 'utf8').match(/^diffuseTexture\s+(\S+)/m)[1];
// The skin picture shows the whole body, and the suit and shoes hide most of it. What the skin mesh does
// not use (trunk, arms, legs, feet) is painted over with the picture's own background colour: nothing
// moves, so the mesh's picture coordinates stay as they are, and the JPEG gets much smaller.
{
  const png = readPng(src(skinSource, skinPng));
  const rects = usedRects(meshes.skin);
  const keep = new Uint8Array(png.width * png.height);
  for (const [u0, v0, u1, v1] of rects) {
    const [x0, x1] = [Math.max(0, Math.floor(u0 * png.width)), Math.min(png.width, Math.ceil(u1 * png.width))];
    const [y0, y1] = [Math.max(0, Math.floor((1 - v1) * png.height)), Math.min(png.height, Math.ceil((1 - v0) * png.height))]; // v grows upward
    for (let y = y0; y < y1; y += 1) keep.fill(1, y * png.width + x0, y * png.width + x1);
  }
  const c = png.channels;
  const fill = png.data.subarray(2 * (png.width * c) + 2 * c, 2 * (png.width * c) + 3 * c); // the background, near a corner
  let kept = 0;
  for (let i = 0; i < keep.length; i += 1) { if (keep[i]) kept += 1; else png.data.set(fill, i * c); }
  const used = join(OUT, 'skin-used.png');
  writePng(used, png);
  sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1024', used, '--out', join(OUT, 'skin.jpg')]);
  rmSync(used);
  console.log(`skin picture: ${rects.length} used parts, ${(100 * kept / keep.length).toFixed(0)}% of it kept`);
}
sips(['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', '256', src('system-assets/eyes/materials/brown_eye.png'), '--out', join(OUT, 'eye.jpg')]);
sips(['-Z', '256', src(`system-assets/eyebrows/${BROW}/${BROW}.png`), '--out', join(OUT, 'brow.png')]);

// ---- write
// The numbers are packed (js/freefall/3d/pack.js) so that the file compresses well; `pack` says how each list was.
const chunks = [Buffer.alloc(HEADER)]; let offset = HEADER; // the header is filled in when the lists are all there
const push = (array, itemSize, pack, extra = {}) => {
  const bytes = Buffer.from(packArray(array, itemSize, pack));
  const entry = { type: array.constructor.name, offset, count: array.length, itemSize, pack, ...extra };
  chunks.push(bytes); offset += bytes.length;
  const padding = (4 - (offset % 4)) % 4;
  if (padding) { chunks.push(Buffer.alloc(padding)); offset += padding; }
  return entry;
};
/** A mesh's triangles in walking order: each one beside a triangle just before it, so that neighbours in the file are neighbours on the body. */
function walkOrder(index) {
  const triangles = index.length / 3;
  const key = (a, b) => (a < b ? a * 2097152 + b : b * 2097152 + a);
  const edges = new Map();
  for (let t = 0; t < triangles; t += 1) for (let e = 0; e < 3; e += 1) {
    const k = key(index[t * 3 + e], index[t * 3 + (e + 1) % 3]);
    if (!edges.has(k)) edges.set(k, []);
    edges.get(k).push(t);
  }
  const seen = new Uint8Array(triangles);
  const walked = [];
  for (let seed = 0; seed < triangles; seed += 1) {
    if (seen[seed]) continue;
    const stack = [seed];
    seen[seed] = 1;
    while (stack.length) {
      const t = stack.pop();
      walked.push(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]);
      for (let e = 2; e >= 0; e -= 1) {
        for (const n of edges.get(key(index[t * 3 + e], index[t * 3 + (e + 1) % 3]))) if (!seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
  }
  return walked;
}
const out = {};
for (const m of Object.values(meshes)) {
  m.index = walkOrder(m.index);
  // Vertices numbered in the order the triangles first use them (pack.js counts on it); those no triangle uses are dropped.
  const map = new Int32Array(m.pos.length).fill(-1); let count = 0;
  for (const i of m.index) if (map[i] < 0) { map[i] = count; count += 1; }
  const pick = (list) => { const r = new Array(count); list.forEach((x, i) => { if (map[i] >= 0) r[map[i]] = x; }); return r; };
  const [pos, w, uv, nrm, col] = [pick(m.pos), pick(m.w), m.uv && pick(m.uv), m.nrm && pick(m.nrm), m.col && pick(m.col)];
  const index = m.index.map((i) => map[i]);
  const skinIndex = new Uint8Array(count * 4); const skinWeight = new Uint8Array(count * 4);
  w.forEach((weights, i) => {
    const top = [...weights.entries()].filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, x]) => s + x, 0);
    const q = top.map(([, x]) => Math.round((x / sum) * 255));
    q[0] += 255 - q.reduce((s, x) => s + x, 0);
    top.forEach(([b], k) => { skinIndex[i * 4 + k] = b; skinWeight[i * 4 + k] = q[k]; });
  });
  const a = {};
  if (count > 65535) throw new Error(`${m.name}: more vertices than two bytes can number`);
  a.position = push(Int16Array.from(pos.flat(), (x) => Math.round(x * 10000)), 3, 'delta', { div: 10000 }); // tenths of a millimetre
  a.skinIndex = push(skinIndex, 4, 'plain');
  a.skinWeight = push(skinWeight, 4, 'plain');
  if (uv) a.uv = push(Uint16Array.from(uv.flat(), (x) => Math.round(clamp(x, 0, 1) * 65535)), 2, 'delta', { div: 65535 });
  if (nrm) a.normal = push(Int8Array.from(nrm.flat(), (x) => Math.round(x * 127)), 3, 'delta', { div: 127 });
  if (col) a.shade = push(Uint8Array.from(col), 1, 'plain');
  a.index = push(Uint16Array.from(index), 3, 'corner');
  out[m.name] = { vertices: count, triangles: index.length / 3, attributes: a };
}
// jumper.bin.gz is what the page asks for (a web host cannot be counted on to compress a .bin file by itself); jumper.bin is the
// same data for a browser that cannot open gzip by itself.
const packedFile = Buffer.concat(chunks);
// The header: what the file is, then the bake's name, made from the file's own numbers (the same bake always
// has the same name). jumper.json carries the name and the size too, so the page can tell the two belong together.
Buffer.from(MAGIC).copy(packedFile, 0);
packedFile.writeUInt32BE(crc32(packedFile.subarray(HEADER)), MAGIC.length);
meta.file = { bytes: packedFile.length, id: fileId(packedFile) };
writeFileSync(join(OUT, 'jumper.bin'), packedFile);
writeFileSync(join(OUT, 'jumper.bin.gz'), gzipSync(packedFile, { level: 9 }));
const round = (x) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : Array.isArray(x) ? x.map(round) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, round(v)])) : x);
const joints = Object.fromEntries(Object.entries(J).filter(([k]) => /(toe-2-4|foot-1|ankle|hand|elbow|finger-\d-1|knee|shoulder|upper-leg|neck|head|spine|pelvis|clavicle)/.test(k)).map(([k, p]) => [k.replace('joint-', ''), p]));
writeFileSync(join(OUT, 'jumper.json'), JSON.stringify(round({
  about: 'A MakeHuman body (CC0) in a suit by Elvaerwyn (CC-BY), baked by scripts/jumper/bake.mjs. See CREDITS.txt.',
  height: HEIGHT, suit: 'coverall', skin: SKIN,
  bones: bones.map((b) => ({ name: b.name, parent: b.parent, head: b.head })),
  joints, meshes: out, ...meta,
})));
writeFileSync(join(OUT, 'CREDITS.txt'), `# What this jumper is made from

- Body, skeleton, skin, eyes, eyebrows and shoe shapes: the MakeHuman project (base mesh hm08, targets, "game engine"
  rig and weights from MPFB2; skin "${SKIN}", eyes, "${BROW}" and "shoes05" from the MakeHuman system assets), all
  released as CC0 1.0 (public domain). Nothing is required; a credit is given anyway.
  https://static.makehumancommunity.org/
- Suit: "${SUIT.title}" by Elvaerwyn, from the MakeHuman community asset pack "suits03", licence CC-BY.
  ${SUIT.page}
  The shape is used with a plain colour of our own (its texture is not used), and it is pressed in under the harness.
  CC-BY needs a visible credit: the author's name, the licence, and that it was changed.
- Rig, helmet, goggles, radio and altimeter: this site's own 3D gear page (js/gear3d/model.js), not stored here.
`);
const size = (f) => `${f} ${statSync(join(OUT, f)).size} bytes (${gzipSync(readFileSync(join(OUT, f)), { level: 9 }).length} gzip)`;
console.log(['jumper.bin', 'jumper.bin.gz', 'jumper.json', 'skin.jpg', 'eye.jpg', 'brow.png'].filter((f) => existsSync(join(OUT, f))).map(size).join('; '));
console.log(Object.entries(out).map(([k, m]) => `${k}: ${m.vertices} vertices, ${m.triangles} triangles`).join('; '), `; bones ${bones.length}`);
console.log(`collar top ${collarTop.toFixed(3)}; sleeve radius near the wrist ${meta.sleeve.mean.toFixed(3)} (p80 ${meta.sleeve.p80.toFixed(3)}); thigh at 0.80: middle ${meta.thigh.c.map((x) => x.toFixed(3))} radius ${meta.thigh.r.toFixed(3)}`);
