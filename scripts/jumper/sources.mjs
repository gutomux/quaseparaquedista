/**
 * The files the freefall simulator's realistic jumper is baked from (bake.mjs): where each one comes
 * from, its size, and its SHA-256 fingerprint. They are other people's work (the MakeHuman project and
 * its community) and are not kept in this repository: fetch.mjs downloads them into a folder of their
 * own, and the bake reads a file only after its size and fingerprint were found right.
 *
 * Licences: MPFB2's data files and the pack "makehuman_system_assets" are CC0 (public domain); the pack
 * "suits03" is CC-BY (Elvaerwyn), credited on the page and in data/jumper/CREDITS.txt.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** MakeHuman's Blender add-on MPFB2, at the commit of 2026-12-20 these files were read from. */
const MPFB2 = 'https://raw.githubusercontent.com/makehumancommunity/mpfb2/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data/';
/** The MakeHuman community's asset packs: large ZIP files, of which only the files below are read (fetch.mjs). */
export const PACKS = Object.freeze({
  'system-assets': 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip',
  suits03: 'https://files.makehumancommunity.org/asset_packs/suits03/suits03_cc-by.zip',
});

/**
 * path: where the file is kept in the sources folder. A file of a pack is `<pack>/<its name in the pack>`;
 * the others have the address they are downloaded from.
 */
export const SOURCES = Object.freeze([
  { path: 'mpfb2/base.obj', bytes: 1749303, sha256: '8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c', url: `${MPFB2}3dobjs/base.obj` },
  { path: 'mpfb2/caucasian-male-young.target.gz', bytes: 127922, sha256: 'ffe69537e53148edff2776204ba48cf3bf1f3cbc72966592c8a562ab80b07333', url: `${MPFB2}targets/macrodetails/caucasian-male-young.target.gz` },
  { path: 'mpfb2/rig.game_engine.json', bytes: 40936, sha256: 'b324ddb4b707721c19630bfadb87c3e3b38eed3b6e4590bb3cead43ea918f799', url: `${MPFB2}rigs/standard/rig.game_engine.json` },
  { path: 'mpfb2/weights.game_engine.json', bytes: 3026778, sha256: '9f4a773e74ce5ba08415b4f30070338e9f75bae5971b5075b10cd6b9caa58473', url: `${MPFB2}rigs/standard/weights.game_engine.json` },
  { path: 'system-assets/skins/young_caucasian_male/young_caucasian_male.mhmat', bytes: 1462, sha256: '6eda60b07ff2afbde078a2535ef3913593d84e9de92b2eb76c30f396a181fe2e' },
  { path: 'system-assets/skins/young_caucasian_male/young_lightskinned_male_diffuse.png', bytes: 3693828, sha256: '862a26e335e958b70534cb5f0d7c47ef30ab148a56c42b3e9da969cf76f12963' },
  { path: 'system-assets/eyes/low-poly/low-poly.mhclo', bytes: 1344, sha256: '68582e28e9176cba7cfcf35208f671b6201b8d1bc95c32decff61a3160ec34d8' },
  { path: 'system-assets/eyes/low-poly/low-poly.obj', bytes: 6604, sha256: '783fe1e6331162c876520b4c2bed7a8ca06354ca15497e8ebd68bb1b59f4d3de' },
  { path: 'system-assets/eyes/materials/brown_eye.png', bytes: 610817, sha256: '4659691c7295ad6206c78b003e5fd0e5f91dcd53032fa914a229bb48cabe424b' },
  { path: 'system-assets/eyebrows/eyebrow001/eyebrow001.mhclo', bytes: 9141, sha256: '54c8892c2ba577f4152d779ce1f20f7cd323beb8cbd9cb701796165c221b4f5b' },
  { path: 'system-assets/eyebrows/eyebrow001/eyebrow001.obj', bytes: 8227, sha256: '88b13146395133f3901715e11706cdfd293e5d6087ad7c5e01efe1485a26b513' },
  { path: 'system-assets/eyebrows/eyebrow001/eyebrow001.png', bytes: 89619, sha256: '9940f7d0b1b223709a19b05156ba6f6e9e4dbdbced02d7574f4d51d72c58967b' },
  { path: 'system-assets/clothes/shoes05/shoes05.mhclo', bytes: 110217, sha256: '75fc467264b085d7a05ce0c9b5628bb364b246392c59524c556fa09f92b6cb16' },
  { path: 'system-assets/clothes/shoes05/shoes05.obj', bytes: 125457, sha256: '5726aabac42ff489998d0a769545dea013961bbb71b9c6024d75170181a98818' },
  { path: 'suits03/clothes/elvs_male_coveralls_1/elvs_male_coveralls_1.mhclo', bytes: 1085614, sha256: '485df177de375374b7a94f22426129e6cb8469c638439fab6d3bcf503fe932ca' },
  { path: 'suits03/clothes/elvs_male_coveralls_1/elvs_male_mechanics_coverall1a.obj', bytes: 2294696, sha256: 'e9520302fb3470cb8b37a90dc793da79603cb6aa627721cfd5a899bfbaebc97e' },
]);

/** The pack a source is in (null: it has an address of its own), and its name inside the pack. */
export function packOf(source) {
  if (source.url) return null;
  const [pack, ...rest] = source.path.split('/');
  return { pack, entry: rest.join('/') };
}

/**
 * What is wrong with these bytes as that source, in words; null when they are the file.
 * @param {{path: string, bytes: number, sha256: string}} source
 * @param {Uint8Array} data
 */
export function faultOf(source, data) {
  if (data.length !== source.bytes) return `${source.path} has ${data.length} bytes, not ${source.bytes}`;
  const print = createHash('sha256').update(data).digest('hex');
  return print === source.sha256 ? null : `${source.path} has another fingerprint (${print.slice(0, 12)}…, not ${source.sha256.slice(0, 12)}…)`;
}

/**
 * Checks every source file in a folder.
 * @param {string} folder
 * @returns {string[]} What is wrong, one line per file; empty when all are there and right.
 */
export function checkSources(folder) {
  return SOURCES.map((source) => {
    const file = join(folder, source.path);
    return existsSync(file) ? faultOf(source, readFileSync(file)) : `${source.path} is not there`;
  }).filter(Boolean);
}
