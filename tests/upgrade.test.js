import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * An update must not break a visitor who was on the site just before it.
 *
 * Browsers keep each file for up to 10 minutes, so for a while after an update a visitor can run
 * a script of the published site together with a script of the new one. If the published script
 * takes a function from another script and the update removed or renamed that function, the
 * page's whole script stops (2026-12-13: the tools stopped loading after "switchLocale" was
 * removed from js/locale.js). So: whatever the published scripts take from each other must
 * still be there. To remove or rename something, keep the old name for one update (it can just
 * point at the new one), publish, and remove it in the next.
 *
 * "Published" is origin/main as this computer last saw it. Without git, or without that
 * branch, the test is skipped.
 */
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PUBLISHED = 'origin/main';
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6 });

/** What a script takes from other scripts of the site: [{from: 'js/locale.js', names: ['currentLocale']}]. */
export function taken(source, file) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const found = [];
  const add = (names, target) => {
    if (!/^\.\.?\//.test(target)) return;
    found.push({ from: path.posix.normalize(path.posix.join(path.posix.dirname(file), target)), names: names.split(',').map((n) => n.trim().split(/\s+as\s+|\s*:\s*/)[0]).filter(Boolean) });
  };
  for (const m of code.matchAll(/import\s*\{([\w$\s,]*)\}\s*from\s*['"]([^'"]+)['"]/g)) add(m[1], m[2]);
  for (const m of code.matchAll(/\{([\w$\s,:]*)\}\s*=\s*await\s+import\(\s*['"]([^'"]+)['"]\s*\)/g)) add(m[1], m[2]);
  return found;
}

/** The names a script gives to others, or null when it passes on everything from another file (export *). */
export function given(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  if (/export\s*\*\s*from/.test(code)) return null;
  const names = new Set();
  for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g)) names.add(m[1]);
  for (const m of code.matchAll(/export\s*\{([^}]*)\}/g)) for (const n of m[1].split(',')) if (n.trim()) names.add(n.trim().split(/\s+as\s+/).pop());
  if (/export\s+default\b/.test(code)) names.add('default');
  return names;
}

test('reading scripts: what one takes from another, and what one gives', () => {
  const source = `import { a, b as c } from './x.js';\nimport { d } from '../y.js';\nimport { e } from 'https://cdn/z.js';\n// import { no } from './x.js';\nconst { f, g: h } = await import('./lazy.js');`;
  assert.deepEqual(taken(source, 'js/sub/page.js'), [{ from: 'js/sub/x.js', names: ['a', 'b'] }, { from: 'js/y.js', names: ['d'] }, { from: 'js/sub/lazy.js', names: ['f', 'g'] }]);
  assert.deepEqual([...given('export function a() {}\nexport async function b() {}\nexport const c = 1;\nexport class D {}\nconst e = 1;\nexport { e, e as f };')], ['a', 'b', 'c', 'D', 'e', 'f']);
  assert.equal(given(`export * from '../vendor/three.js';`), null);
});

test('an update keeps everything the published scripts take from each other', (t) => {
  let files;
  try {
    files = git('ls-tree', '-r', '--name-only', PUBLISHED, 'js').split('\n').filter((f) => f.endsWith('.js') && !f.startsWith('js/vendor/'));
  } catch {
    t.skip(`no ${PUBLISHED} here (not a git copy, or never fetched)`);
    return;
  }
  const missing = [];
  for (const file of files) {
    for (const { from, names } of taken(git('show', `${PUBLISHED}:${file}`), file)) {
      if (!existsSync(path.join(ROOT, from))) { missing.push(`${from} (the published ${file} loads it) was removed`); continue; }
      const now = given(readFileSync(path.join(ROOT, from), 'utf8'));
      if (!now) continue;
      for (const name of names) if (!now.has(name)) missing.push(`"${name}" is gone from ${from}, but the published ${file} still takes it`);
    }
  }
  assert.deepEqual(missing, [], 'A visitor holding a published script would get a broken page. Keep the old name for one update (it can point at the new one), and remove it in the next.');
});
