/**
 * Builds js/vendor/three-<version>.min.js: Three.js and the few add-ons the 3D gear page uses
 * (orbit controls, rounded boxes, the outline effect), bundled into one minified ES module that the
 * page loads like any of its own files. Three.js is MIT licensed: its notice stays in the file, and
 * its LICENSE file is copied next to it.
 *
 * Run `node scripts/build-three.mjs` to rebuild it, e.g. after changing VERSION or ADDONS below (then
 * update the file name in js/gear3d/three.js). It fetches the npm package and bundles it with esbuild,
 * both through npm/npx, in a temporary folder: nothing is installed in the site.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION = '0.187.0';
const ESBUILD = '0.28.2';
const VENDOR = fileURLToPath(new URL('../js/vendor/', import.meta.url));
export const OUT_FILE = `three-${VERSION}.min.js`;

/** What the page imports besides Three.js itself (paths under three/addons/). */
const ADDONS = {
  OrbitControls: 'controls/OrbitControls.js',
  RoundedBoxGeometry: 'geometries/RoundedBoxGeometry.js',
  EffectComposer: 'postprocessing/EffectComposer.js',
  RenderPass: 'postprocessing/RenderPass.js',
  OutlinePass: 'postprocessing/OutlinePass.js',
  OutputPass: 'postprocessing/OutputPass.js',
};

function main() {
  const dir = mkdtempSync(join(tmpdir(), 'three-build-'));
  try {
    execFileSync('npm', ['pack', `three@${VERSION}`, '--silent'], { cwd: dir });
    mkdirSync(join(dir, 'node_modules', 'three'), { recursive: true });
    execFileSync('tar', ['-xzf', join(dir, `three-${VERSION}.tgz`), '-C', join(dir, 'node_modules', 'three'), '--strip-components=1']);
    const entry = ["export * from 'three';", ...Object.entries(ADDONS).map(([name, path]) => `export { ${name} } from 'three/addons/${path}';`)].join('\n');
    writeFileSync(join(dir, 'entry.js'), `${entry}\n`);
    mkdirSync(VENDOR, { recursive: true });
    execFileSync('npx', ['--yes', `esbuild@${ESBUILD}`, 'entry.js', '--bundle', '--minify', '--format=esm', '--legal-comments=eof',
      `--banner:js=/* Three.js ${VERSION} (MIT License, see three-LICENSE.txt) with ${Object.keys(ADDONS).join(', ')}; built by scripts/build-three.mjs */`,
      `--outfile=${join(VENDOR, OUT_FILE)}`], { cwd: dir, stdio: 'inherit' });
    copyFileSync(join(dir, 'node_modules', 'three', 'LICENSE'), join(VENDOR, 'three-LICENSE.txt'));
    console.log(`${OUT_FILE}: ${(statSync(join(VENDOR, OUT_FILE)).size / 1024).toFixed(0)} KB`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main();
