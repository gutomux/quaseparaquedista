// node scripts/jumper/fetch.mjs [folder]
//
// Downloads the files the freefall simulator's realistic jumper is baked from (sources.mjs) into a folder
// of their own: `.jumper-sources/` in the repository unless another is given (it is in .gitignore: other
// people's files are not committed). Every file's size and fingerprint is checked before it is written;
// a file that is already there and right is left alone, so running this twice downloads nothing more.
//
// The two asset packs are large ZIP files (the larger is about 280 MB). They are not downloaded whole:
// the pack's list of contents is read from its end, and then only the bytes of the files wanted.
import { inflateRawSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACKS, SOURCES, faultOf, packOf } from './sources.mjs';

const folder = resolve(process.argv[2] ?? fileURLToPath(new URL('../../.jumper-sources/', import.meta.url)));
const pause = (ms) => new Promise((resolved) => setTimeout(resolved, ms));

/** Asks for an address, a few times if the server does not answer; `range` asks for some of its bytes only. */
async function ask(url, { range = null, method = 'GET' } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const answer = await fetch(url, { method, headers: range ? { range: `bytes=${range[0]}-${range[1]}` } : {} });
      if (answer.status !== (range ? 206 : 200)) throw new Error(`${url} answered ${answer.status}`);
      return method === 'HEAD' ? answer : Buffer.from(await answer.arrayBuffer());
    } catch (error) {
      if (attempt >= 3) throw error;
      await pause(1500 * (attempt + 1));
    }
  }
}

const lists = new Map();
/** A pack's list of contents (the ZIP's central directory), read once: name, how it is packed, sizes, and where it starts. */
async function contentsOf(pack) {
  if (lists.has(pack)) return lists.get(pack);
  const url = PACKS[pack];
  const size = Number((await ask(url, { method: 'HEAD' })).headers.get('content-length'));
  const tail = await ask(url, { range: [Math.max(0, size - 70000), size - 1] });
  let end = tail.length - 22;
  while (end >= 0 && tail.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error(`${url} does not end like a ZIP file`);
  const [listSize, listStart] = [tail.readUInt32LE(end + 12), tail.readUInt32LE(end + 16)];
  const list = await ask(url, { range: [listStart, listStart + listSize - 1] });
  const entries = new Map();
  for (let at = 0; at < list.length && list.readUInt32LE(at) === 0x02014b50;) {
    const [method, packed, bytes, name, extra, comment, offset] = [list.readUInt16LE(at + 10), list.readUInt32LE(at + 20), list.readUInt32LE(at + 24), list.readUInt16LE(at + 28), list.readUInt16LE(at + 30), list.readUInt16LE(at + 32), list.readUInt32LE(at + 42)];
    entries.set(list.toString('utf8', at + 46, at + 46 + name), { method, packed, bytes, offset });
    at += 46 + name + extra + comment;
  }
  lists.set(pack, entries);
  return entries;
}

/** One file out of a pack. */
async function fromPack({ pack, entry }) {
  const found = (await contentsOf(pack)).get(entry);
  if (!found) throw new Error(`the pack ${pack} has no file ${entry}`);
  const url = PACKS[pack];
  const local = await ask(url, { range: [found.offset, found.offset + 29] });
  const start = found.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  const raw = found.packed ? await ask(url, { range: [start, start + found.packed - 1] }) : Buffer.alloc(0);
  if (found.method !== 8 && found.method !== 0) throw new Error(`${entry} is packed in a way this script does not read (${found.method})`);
  return found.method === 8 ? inflateRawSync(raw, { maxOutputLength: found.bytes + 1 }) : raw;
}

let fetched = 0;
for (const source of SOURCES) {
  const file = resolve(join(folder, source.path));
  if (!file.startsWith(folder + sep)) throw new Error(`${source.path} would be written outside ${folder}`);
  if (existsSync(file) && !faultOf(source, readFileSync(file))) continue;
  const where = packOf(source);
  const data = where ? await fromPack(where) : await ask(source.url);
  const fault = faultOf(source, data);
  if (fault) throw new Error(`Not written: ${fault}. The file changed where it is published: look at it before trusting it, then update sources.mjs.`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  fetched += 1;
  console.log(`${String(data.length).padStart(8)} bytes  ${source.path}`);
}
console.log(`${SOURCES.length} source files are in ${folder}, each with the right size and fingerprint (${fetched} downloaded now).`);
