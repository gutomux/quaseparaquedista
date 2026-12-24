// Readers for MakeHuman's data files, for the bake of the freefall simulator's jumper (bake.mjs): the base
// mesh (OBJ with UVs), targets, clothes (.mhclo + OBJ). Paths are passed in; nothing here knows where the
// files are. The files are only read as text and numbers: nothing in them is run.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

/** An OBJ with UVs: V (positions), VT (UVs) and faces { v: [...], t: [...] | null, g, n } (n = the face's number in the file). */
export function readObj(path) {
  const V = []; const VT = []; const faces = []; const groups = new Map(); let g = 'default';
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') V.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'vt') VT.push([+p[1], +p[2]]);
    else if (p[0] === 'g') g = p[1] || 'default';
    else if (p[0] === 'f') {
      const corners = p.slice(1).map((c) => c.split('/'));
      const face = { v: corners.map((c) => parseInt(c[0], 10) - 1), t: corners[0][1] ? corners.map((c) => parseInt(c[1], 10) - 1) : null, g, n: faces.length };
      faces.push(face);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(face);
    }
  }
  return { V, VT, faces, groups };
}

/** Adds `weight` times a target's offsets to V. Returns how many vertices it moves. */
export function applyTarget(V, path, weight) {
  const text = (path.endsWith('.gz') ? gunzipSync(readFileSync(path)) : readFileSync(path)).toString('utf8');
  let n = 0;
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const p = line.trim().split(/\s+/);
    if (p.length < 4) continue;
    const v = V[+p[0]];
    v[0] += weight * +p[1]; v[1] += weight * +p[2]; v[2] += weight * +p[3];
    n += 1;
  }
  return n;
}

export const mean = (V, ids) => {
  const c = [0, 0, 0];
  for (const i of ids) { c[0] += V[i][0]; c[1] += V[i][1]; c[2] += V[i][2]; }
  return c.map((x) => x / ids.length);
};

/**
 * A clothes file: each of its vertices is tied to the base mesh, either to one base vertex or to
 * three of them (weights) plus an offset that scales with the body (x_scale, y_scale, z_scale).
 */
export function readMhclo(path) {
  const clo = { name: '', obj: '', material: '', scale: {}, verts: [], deleteVerts: new Set(), author: '', license: '' };
  let section = 'head';
  for (const raw of readFileSync(path, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line[0] === '#') {
      const m = line.match(/^#\s*(author|license):\s*(.+)$/i);
      if (m) clo[m[1].toLowerCase()] = m[2].trim();
      continue;
    }
    const p = line.split(/\s+/);
    if (/^[a-z_]+$/i.test(p[0]) && Number.isNaN(Number(p[0]))) {
      if (p[0] === 'verts') { section = 'verts'; continue; }
      if (p[0] === 'delete_verts') { section = 'delete'; continue; }
      if (p[0] === 'name') clo.name = p.slice(1).join(' ');
      else if (p[0] === 'obj_file') clo.obj = p[1];
      else if (p[0] === 'material') clo.material = p[1];
      else if (/^[xyz]_scale$/.test(p[0])) clo.scale[p[0][0]] = [+p[1], +p[2], +p[3]];
      else if (p[0] === 'vertexboneweights_file') clo.weightsFile = p[1];
      // Any other keyword (tag, uuid, z_depth, max_pole, basemesh...) ends nothing: the sections follow each other.
      continue;
    }
    if (section === 'verts') {
      if (p.length === 1) clo.verts.push({ ref: [+p[0]], w: [1], d: [0, 0, 0] });
      else clo.verts.push({ ref: [+p[0], +p[1], +p[2]], w: [+p[3], +p[4], +p[5]], d: [+p[6], +p[7], +p[8]] });
    } else if (section === 'delete') {
      for (let i = 0; i < p.length; i += 1) {
        if (p[i + 1] === '-') { for (let k = +p[i]; k <= +p[i + 2]; k += 1) clo.deleteVerts.add(k); i += 2; } else clo.deleteVerts.add(+p[i]);
      }
    }
  }
  return clo;
}

/** The clothes' vertices on a body: P are the base mesh's vertices (any unit; the offsets scale with it). */
export function fitProxy(clo, P) {
  const s = ['x', 'y', 'z'].map((k, i) => {
    const d = clo.scale[k];
    return d ? Math.abs(P[d[0]][i] - P[d[1]][i]) / d[2] : 1;
  });
  return clo.verts.map(({ ref, w, d }) => {
    const out = [d[0] * s[0], d[1] * s[1], d[2] * s[2]];
    for (let k = 0; k < ref.length; k += 1) for (let i = 0; i < 3; i += 1) out[i] += w[k] * P[ref[k]][i];
    return out;
  });
}

/** The clothes' skin weights, carried over from the base vertices each of its vertices is tied to. W: per base vertex, Map(bone -> weight). */
export function proxyWeights(clo, W) {
  return clo.verts.map(({ ref, w }) => {
    const out = new Map();
    for (let k = 0; k < ref.length; k += 1) for (const [bone, x] of W[ref[k]]) out.set(bone, (out.get(bone) || 0) + w[k] * x);
    for (const [bone, x] of out) if (x <= 1e-5) out.delete(bone);
    return out;
  });
}
