// The recipe that bakes the freefall simulator's realistic jumper (scripts/jumper/): its list of source
// files, the check that lets a file in, and, while the downloaded sources are in `.jumper-sources/`, that
// baking again gives the very files the page uses (data/jumper/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACKS, SOURCES, packOf, faultOf, checkSources } from '../scripts/jumper/sources.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const BAKE = join(repo, 'scripts/jumper/bake.mjs');
const DOWNLOADED = join(repo, '.jumper-sources');
const onMac = process.platform === 'darwin';
/** A new, empty folder outside the repository, taken away again when the test is over. */
const scratch = (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'jumper-bake-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};
const bake = (sources, out) => spawnSync(process.execPath, [BAKE, sources, out], { encoding: 'utf8' });

test('jumper bake: every source file is listed with where it comes from, its size and its fingerprint', () => {
  assert.ok(SOURCES.length > 0);
  const paths = SOURCES.map((source) => source.path);
  assert.equal(new Set(paths).size, paths.length, 'no file is listed twice');
  assert.equal(new Set(SOURCES.map((source) => source.sha256)).size, SOURCES.length, 'no two files have one fingerprint');
  for (const source of SOURCES) {
    // A plain path inside the sources folder: nothing that could lead out of it.
    assert.match(source.path, /^[\w.-]+(\/[\w.-]+)+$/, source.path);
    assert.equal(posix.normalize(source.path), source.path, source.path);
    assert.ok(!source.path.split('/').includes('..'), source.path);
    assert.ok(Number.isInteger(source.bytes) && source.bytes > 0, source.path);
    assert.match(source.sha256, /^[0-9a-f]{64}$/, source.path);
    const where = packOf(source);
    if (source.url) {
      // An address of its own: at one commit of MPFB2, never at a branch (which changes).
      assert.match(source.url, /^https:\/\/raw\.githubusercontent\.com\/makehumancommunity\/mpfb2\/[0-9a-f]{40}\/src\/mpfb\/data\//, source.path);
      assert.equal(where, null, source.path);
    } else {
      assert.ok(Object.hasOwn(PACKS, where.pack), `${source.path} is in a pack that has an address`);
      assert.ok(where.entry.length > 0, source.path);
      assert.equal(`${where.pack}/${where.entry}`, source.path);
    }
  }
  // The licences: all public domain but one pack, whose author is credited (CREDITS.txt and the page).
  for (const [pack, url] of Object.entries(PACKS)) {
    assert.match(url, /^https:\/\/files\.makehumancommunity\.org\/asset_packs\/[\w/-]+\.zip$/, pack);
    assert.match(url, pack === 'suits03' ? /_cc-by\.zip$/ : /_cc0\.zip$/, `${pack}: a pack under another licence needs its author credited`);
  }
});

test('jumper bake: a file is taken only with the right size and fingerprint', (t) => {
  // SHA-256 of "abc", from the standard's own examples.
  const source = { path: 'some/file.txt', bytes: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' };
  assert.equal(faultOf(source, Buffer.from('abc')), null);
  assert.match(faultOf(source, Buffer.from('abcd')), /some\/file\.txt has 4 bytes, not 3/);
  assert.match(faultOf(source, Buffer.from('abd')), /some\/file\.txt has another fingerprint/);
  assert.match(faultOf(source, Buffer.alloc(0)), /has 0 bytes, not 3/);

  const folder = scratch(t);
  assert.deepEqual(checkSources(folder), SOURCES.map((each) => `${each.path} is not there`));
  const first = SOURCES[0];
  mkdirSync(join(folder, posix.dirname(first.path)), { recursive: true });
  writeFileSync(join(folder, first.path), 'x');
  const faults = checkSources(folder);
  assert.equal(faults.length, SOURCES.length);
  assert.equal(faults[0], `${first.path} has 1 bytes, not ${first.bytes}`);
});

test('jumper bake: the recipe has no hidden switches', () => {
  // The same sources and the same gear must give the same files: nothing may come from the clock, from
  // chance, or from the environment of whoever runs it.
  for (const file of ['bake.mjs', 'makehuman.mjs', 'sources.mjs']) {
    const code = readFileSync(join(repo, 'scripts/jumper', file), 'utf8');
    assert.ok(!/process\.env|Math\.random|Date\.now|new Date\b/.test(code), file);
  }
  // Other people's files are downloaded, never committed.
  assert.match(readFileSync(join(repo, '.gitignore'), 'utf8'), /^\.jumper-sources\/$/m);
});

test('jumper bake: it does not start from files that are missing or changed', { skip: onMac ? false : 'the bake runs on a Mac only' }, (t) => {
  const folder = scratch(t);
  const [sources, out] = [join(folder, 'sources'), join(folder, 'out')];
  const first = SOURCES[0];
  mkdirSync(join(sources, posix.dirname(first.path)), { recursive: true });
  writeFileSync(join(sources, first.path), 'x');
  const run = bake(sources, out);
  assert.equal(run.status, 1);
  assert.ok(run.stderr.includes(`${first.path} has 1 bytes, not ${first.bytes}`), 'it names the file that is wrong');
  assert.ok(run.stderr.includes(`${SOURCES[1].path} is not there`), 'and the files that are missing');
  assert.match(run.stderr, /Run: node scripts\/jumper\/fetch\.mjs/);
  assert.ok(!existsSync(out), 'nothing was written');
});

const missing = onMac ? (existsSync(DOWNLOADED) ? checkSources(DOWNLOADED) : ['no downloads']) : ['not a Mac'];
test('jumper bake: baking again gives the files the page uses', {
  skip: missing.length ? 'needs a Mac and the downloaded sources (node scripts/jumper/fetch.mjs)' : false,
}, (t) => {
  const out = join(scratch(t), 'out');
  const run = bake(DOWNLOADED, out);
  assert.equal(run.status, 0, run.stderr.slice(0, 600));
  const [made, used] = [(file) => readFileSync(join(out, file)), (file) => readFileSync(join(repo, 'data/jumper', file))];
  const again = 'data/jumper/ is not what the bake makes now (did the gear, the fitting code or Node change?). Run `node scripts/jumper/bake.mjs`, then `npm test`, and give the pages a new ?v=';
  // (Compared with equals(), not with assert's own comparison: that would print the whole file.)
  for (const file of ['jumper.json', 'jumper.bin', 'CREDITS.txt']) assert.ok(made(file).equals(used(file)), `${file}: ${again}`);
  assert.ok(gunzipSync(made('jumper.bin.gz')).equals(used('jumper.bin')), 'the packed copy holds the same file');
  // The pictures are made by macOS, whose bytes may change with its version: here only that they are pictures.
  for (const file of ['skin.jpg', 'eye.jpg']) assert.deepEqual([...made(file).subarray(0, 3)], [0xff, 0xd8, 0xff], file);
  assert.deepEqual([...made('brow.png').subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'brow.png');
});
