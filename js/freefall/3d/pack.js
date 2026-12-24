/**
 * How the jumper's numbers are stored in data/jumper/jumper.bin, so that the file compresses well.
 *
 * Every list (positions, picture coordinates, bones, triangle corners...) is whole numbers of one or
 * two bytes. Stored as they are they look like noise to a compressor. Here each list is turned into
 * small numbers first:
 *   - "delta": every number as its step from the one before (neighbours on the body are close);
 *   - "corner": for triangle corners, how far back the vertex is from the newest one so far, 0 for a
 *     new vertex (the bake puts triangles and vertices in walking order, so that is small too);
 *   - "plain": as it is (bones and weights repeat as they are).
 * Each coordinate goes in a run of its own (all x, then all y...), and two-byte numbers as all their
 * low bytes, then all their high bytes, which are mostly zero.
 *
 * The bake (which writes) and the page (which reads) both use this file, so the two cannot drift.
 * Pure: no page needed.
 */

/** The file starts with these bytes ("QPJ2"): a file that does not is not the jumper's data. */
export const MAGIC = Object.freeze([0x51, 0x50, 0x4a, 0x32]);
/** Bytes before the first list: MAGIC, then four bytes that name the bake (fileId). */
export const HEADER = 8;
const GZIP = Object.freeze([0x1f, 0x8b]);
const TYPES = { Int8Array, Uint8Array, Int16Array, Uint16Array };

/**
 * @param {Int8Array|Uint8Array|Int16Array|Uint16Array} array
 * @param {number} itemSize Numbers per vertex (3 for a position).
 * @param {'delta'|'corner'|'plain'} pack
 * @returns {Uint8Array} As many bytes as the array has.
 */
export function packArray(array, itemSize, pack) {
  if (!TYPES[array.constructor.name]) throw new Error(`pack: ${array.constructor.name} is not stored`);
  const wide = array.BYTES_PER_ELEMENT === 2;
  const mask = wide ? 0xffff : 0xff;
  const count = array.length;
  const words = new Uint16Array(count);
  if (pack === 'corner') {
    let top = 0;
    for (let i = 0; i < count; i += 1) {
      const v = array[i];
      if (v === top) top += 1; // a new vertex: 0
      else if (v < top && top - v <= mask) words[i] = top - v;
      else throw new Error('pack: the vertices are not numbered in the order the triangles first use them');
    }
  } else if (pack === 'delta' || pack === 'plain') {
    const n = count / itemSize;
    for (let c = 0; c < itemSize; c += 1) {
      let before = 0;
      for (let i = 0; i < n; i += 1) {
        const v = array[i * itemSize + c] & mask;
        words[c * n + i] = pack === 'delta' ? (v - before) & mask : v;
        before = v;
      }
    }
  } else throw new Error(`pack: ${pack}?`);
  const out = new Uint8Array(count * array.BYTES_PER_ELEMENT);
  for (let i = 0; i < count; i += 1) {
    out[i] = words[i] & 0xff;
    if (wide) out[count + i] = words[i] >> 8;
  }
  return out;
}

/**
 * @param {Uint8Array} bytes The whole file.
 * @param {{type: string, offset: number, count: number, itemSize: number, pack: string}} a A list's entry in jumper.json.
 * @returns {Int8Array|Uint8Array|Int16Array|Uint16Array} The list as it was before packArray.
 */
export function unpackArray(bytes, a) {
  const Type = TYPES[a.type];
  if (!Type) throw new Error(`unpack: ${a.type}?`);
  const wide = Type.BYTES_PER_ELEMENT === 2;
  const { offset: at, count, itemSize, pack } = a;
  if (at + count * Type.BYTES_PER_ELEMENT > bytes.length) throw new Error('unpack: the file is too short');
  const word = wide ? (i) => bytes[at + i] | (bytes[at + count + i] << 8) : (i) => bytes[at + i];
  const out = new Type(count);
  if (pack === 'corner') {
    let top = 0;
    for (let i = 0; i < count; i += 1) {
      const back = word(i);
      if (back) out[i] = top - back;
      else {
        out[i] = top;
        top += 1;
      }
    }
  } else if (pack === 'delta' || pack === 'plain') {
    const n = count / itemSize;
    for (let c = 0; c < itemSize; c += 1) {
      let value = 0;
      for (let i = 0; i < n; i += 1) {
        value = pack === 'delta' ? (value + word(c * n + i)) & 0xffff : word(c * n + i);
        out[i * itemSize + c] = value; // the list's own type wraps it back (a negative number, for one)
      }
    }
  } else throw new Error(`unpack: ${pack}?`);
  return out;
}

/** Whether these bytes are a gzip file (the site publishes jumper.bin.gz: a web host cannot be counted on to compress a .bin file by itself). */
export const isGzip = (bytes) => bytes[0] === GZIP[0] && bytes[1] === GZIP[1];

/**
 * The file's bytes, ready for unpackArray: opened first if they are still gzip (a server may also
 * have opened them on the way; then they come as they are).
 * @param {Uint8Array} bytes As fetched.
 * @returns {Promise<Uint8Array>}
 */
export async function openFile(bytes) {
  let data = bytes;
  if (isGzip(data)) {
    const opened = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    data = new Uint8Array(await new Response(opened).arrayBuffer());
  }
  if (data.length < HEADER || !MAGIC.every((b, i) => data[i] === b)) throw new Error('The jumper\'s data file is not what was expected.');
  return data;
}

/** The bake's name as the file carries it (eight hex digits): the bake makes it from the file's own numbers. */
export const fileId = (data) => [...data.subarray(MAGIC.length, HEADER)].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * jumper.json says where each list lies in the file, so the two must come from the same bake. A browser
 * can hold one of them from before an update and fetch the other one new: old places read in new numbers
 * would draw a shattered body, with no error. So the bake writes the file's size and name into
 * jumper.json, and this throws when they are not the file's.
 * @param {{file?: {bytes: number, id: string}}} meta jumper.json.
 * @param {Uint8Array} data From openFile().
 */
export function checkPair(meta, data) {
  const file = meta?.file;
  if (!file || file.bytes !== data.length || file.id !== fileId(data)) throw new Error('The jumper\'s two data files are not from the same bake.');
}
