import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { GROUPS, PARTS, partById, flapOf, glossaryLink } from '../js/gear3d/parts.js';
import { VERSION, OUT_FILE } from '../scripts/build-three.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const messages = (locale) => JSON.parse(read(`i18n/${locale}.json`));
const get = (obj, key) => key.split('.').reduce((o, k) => o?.[k], obj);
const LOCALES = ['pt_BR', 'en_US'];

test('3D gear: every part has its own id, a group in the list, and its name and text in every locale', () => {
  const ids = PARTS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const part of PARTS) assert.ok(GROUPS.includes(part.group), part.id);
  for (const group of GROUPS) assert.ok(PARTS.some((p) => p.group === group), `${group} has parts`);
  for (const locale of LOCALES) {
    const { gear3d } = messages(locale);
    for (const { id } of PARTS) assert.ok(gear3d.parts[id]?.name && gear3d.parts[id]?.text, `${locale}: gear3d.parts.${id}`);
    for (const group of GROUPS) assert.ok(gear3d.groups[group], `${locale}: gear3d.groups.${group}`);
  }
});

test('3D gear: glossary links lead to entries the glossary has, and page links to pages the site has', () => {
  const entries = new Set(JSON.parse(read('data/glossary.json')).entries.map((e) => e.id));
  for (const part of PARTS.filter((p) => p.glossary)) {
    assert.ok(entries.has(part.glossary), `${part.id}: ${part.glossary}`);
    assert.equal(glossaryLink(part), `glossary#${part.glossary}`);
  }
  assert.equal(glossaryLink(partById('seal')), null);
  for (const part of PARTS.filter((p) => p.page)) assert.ok(existsSync(new URL(`../${part.page}.html`, import.meta.url)), part.page);
});

test('3D gear: the flaps of a gear check, each hiding parts the rig has', () => {
  const flaps = PARTS.filter((p) => p.flap);
  assert.deepEqual(flaps.map((p) => p.id), ['reservePinFlap', 'mainPinFlap', 'riserCovers']);
  for (const flap of flaps) {
    for (const id of flap.flap) {
      assert.ok(partById(id), `${flap.id} hides ${id}`);
      assert.equal(flapOf(id), flap.id);
    }
  }
  assert.deepEqual(['reservePin', 'reserveLoop', 'seal', 'skyhook'].map(flapOf), ['reservePinFlap', 'reservePinFlap', 'reservePinFlap', 'reservePinFlap']);
  assert.deepEqual(['mainPin', 'mainLoop'].map(flapOf), ['mainPinFlap', 'mainPinFlap']);
  assert.equal(flapOf('cutawayHandle'), null);
});

test('3D gear: every text on the page, and every text its script uses, exists in every locale', () => {
  const html = read('equipamento.html');
  const keys = [
    ...[...html.matchAll(/data-i18n(?:-rich)?="([^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) => m[1].split(';').map((pair) => pair.split(':')[1].trim())),
    ...['empty', 'under', 'open', 'close', 'dismiss', 'more', 'less', 'glossary', 'pages.tres-argolas', 'pages.aad', 'pages.rsl-skyhook'].map((k) => `gear3d.info.${k}`),
    'gear3d.viewer.noWebgl', 'gear3d.viewer.exitFullscreen', 'nav.menu.gear3d.name',
  ];
  assert.ok(keys.length > 30);
  for (const locale of LOCALES) for (const key of keys) assert.equal(typeof get(messages(locale), key), 'string', `${locale}: ${key}`);
  assert.match(messages('pt_BR').gear3d.info.under, /\{flap\}/);
});

test('3D gear: on phones, tablets and in full screen, the chosen part is explained in a card inside the 3D view', () => {
  const html = read('equipamento.html');
  const view = html.slice(html.indexOf('data-view>'), html.indexOf('class="g3-toolbar"'));
  assert.match(view, /<div class="g3-card" data-card aria-live="polite" hidden><\/div>\s*<\/div>/, 'the card is the last thing in the view');
  const css = read('css/gear3d.css');
  const wide = css.slice(css.indexOf('/* Wide screens: the panel beside the view explains the part'));
  assert.match(wide, /\.g3-card\{display:none\}/, 'wide screens: the panel explains the part');
  assert.match(wide, /\.g3-stage:fullscreen \.g3-card:not\(\[hidden\]\)\{display:block\}/, 'and the card does in full screen, where the panel is out of sight');
});

test('3D gear: the page loads the pinned Three.js bundle, which keeps its MIT license', () => {
  const html = read('equipamento.html');
  assert.ok(html.includes(`<link rel="modulepreload" href="js/vendor/${OUT_FILE}">`), 'the page preloads the bundle');
  assert.ok(read('js/gear3d/three.js').includes(`'../vendor/${OUT_FILE}'`), 'the page code imports that same file');
  const bundle = read(`js/vendor/${OUT_FILE}`);
  assert.ok(bundle.startsWith(`/* Three.js ${VERSION} (MIT License`), 'it says what it is');
  assert.match(bundle, /SPDX-License-Identifier: MIT/);
  assert.match(read('js/vendor/three-LICENSE.txt'), /The MIT License/);
});

test('3D gear model: every part is in the model, its pieces tagged with its id', async () => {
  const { buildRig } = await import('../js/gear3d/model.js');
  const { parts } = buildRig();
  assert.deepEqual(Object.keys(parts).sort(), PARTS.map((p) => p.id).sort());
  const { Vector3 } = await import('../js/gear3d/three.js');
  const p = new Vector3();
  for (const group of Object.values(parts)) group.updateMatrixWorld(true);
  for (const [id, group] of Object.entries(parts)) {
    let pieces = 0;
    let farthest = 0;
    group.traverse((o) => {
      if (!o.isMesh) return;
      pieces += 1;
      assert.equal(o.userData.part, id);
      const position = o.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) farthest = Math.max(farthest, p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).distanceTo(group.userData.anchor));
    });
    assert.ok(pieces > 0, `${id} has pieces`);
    assert.ok(group.userData.anchor && group.userData.normal, `${id} has a place for its name`);
    // Every piece is on the rig, near where the part's name goes (none left behind elsewhere).
    assert.ok(farthest < 0.65, `${id} has a piece ${farthest.toFixed(2)} m from its name`);
  }
  for (const part of PARTS.filter((p) => p.flap)) assert.ok(parts[part.id].userData.flap?.pivots.length, `${part.id} opens`);
});

test('3D gear model: handles and devices where the CBPq guide shows them (the jumper faces +z: the right is -x)', async () => {
  const { buildRig } = await import('../js/gear3d/model.js');
  const { parts } = buildRig();
  const at = (id) => parts[id].userData.anchor;
  assert.ok(at('cutawayHandle').x < 0, 'cutaway handle on the right');
  assert.ok(at('reserveHandle').x > 0, 'reserve handle on the left');
  assert.ok(at('mainHandle').x < 0 && at('mainHandle').y < at('mainPin').y, 'main deployment handle at the bottom right');
  assert.ok(at('rsl').x < 0, 'the RSL on the right riser');
  assert.ok(at('aad').y > at('reservePin').y && at('reservePin').y > at('mainPin').y, 'the AAD on top, the reserve pin above the main pin');
});

test('3D gear model: the student wears the mandatory helmet, radio and goggles: the helmet over the head and ears, the radio in its pocket, the goggles in front of the eyes', async () => {
  const THREE = await import('../js/gear3d/three.js');
  const { buildRig, HEAD, insideHelmet } = await import('../js/gear3d/model.js');
  const { rig, parts } = buildRig();
  rig.updateMatrixWorld(true);
  const [hx, hy, hz] = HEAD.center;
  const helmet = new THREE.Box3().setFromObject(parts.helmet);
  assert.ok(helmet.max.y > hy + HEAD.radius + 0.01, 'the helmet covers the top of the head');
  assert.ok(helmet.min.x < hx - HEAD.radius && helmet.max.x > hx + HEAD.radius, 'and both sides');
  const lensMesh = parts.goggles.children[0];
  const lens = new THREE.Box3().setFromObject(lensMesh);
  const position = lensMesh.geometry.getAttribute('position');
  const head = new THREE.Vector3(hx, hy, hz);
  let nearest = Infinity;
  for (let i = 0; i < position.count; i++) nearest = Math.min(nearest, new THREE.Vector3().fromBufferAttribute(position, i).distanceTo(head));
  assert.ok(lens.max.z > hz + HEAD.radius && nearest > HEAD.radius, 'the goggles in front of the face, clear of it');
  assert.ok(lens.min.y < hy + 0.01 && lens.max.y > hy + 0.02, 'at the height of the eyes');
  assert.ok(lens.max.y < parts.helmet.userData.anchor.y - 0.05, 'well under the top of the helmet');
  // Their strap goes round the head under the helmet, not over it: past the sides of the face, all of it is under the shell.
  const strapPoints = parts.goggles.children[2].geometry.getAttribute('position');
  for (let i = 0; i < strapPoints.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(strapPoints, i);
    if (Math.abs(Math.atan2(p.x - hx, p.z - hz)) > (80 * Math.PI) / 180) assert.ok(insideHelmet(p) > 0, `the goggles' strap is under the helmet (at ${p.toArray().map((c) => c.toFixed(3))})`);
  }
  // The radio: its body all under the shell, in the pocket on the left side; only the antenna comes out, upwards.
  const [body, , whip] = parts.radio.children;
  const points = (piece) => {
    const p = piece.geometry.getAttribute('position');
    return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(piece.matrixWorld));
  };
  const deepest = Math.min(...points(body).map(insideHelmet));
  assert.ok(deepest > 0, `the radio is inside the helmet (its farthest corner ${(-deepest * 1000).toFixed(1)} mm out)`);
  assert.ok(points(body).every((p) => p.x > hx + 0.08), 'in the pocket on the left side');
  const tip = points(whip).reduce((a, b) => (b.y > a.y ? b : a));
  assert.ok(insideHelmet(tip) < -0.03 && tip.y > hy + HEAD.radius, 'its antenna sticks up out of the helmet');
});

test('3D gear model: the rig lies on the jumper, never inside them, with its flaps closed or open', async () => {
  const THREE = await import('../js/gear3d/three.js');
  const { buildRig, insideJumper } = await import('../js/gear3d/model.js');
  const { rig, parts } = buildRig();
  const p = new THREE.Vector3();
  for (const open of [false, true]) {
    for (const group of Object.values(parts)) {
      for (const { object, axis, angle, base = 0 } of group.userData.flap?.pivots ?? []) object.rotation[axis] = base + (open ? angle : 0);
    }
    rig.updateMatrixWorld(true);
    for (const [id, group] of Object.entries(parts)) {
      let deepest = 0;
      group.traverse((o) => {
        if (!o.isMesh) return;
        const position = o.geometry.getAttribute('position');
        for (let i = 0; i < position.count; i++) deepest = Math.max(deepest, insideJumper(p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)));
      });
      assert.ok(deepest < 0.0015, `${id}${open ? ' (open)' : ''} goes ${(deepest * 1000).toFixed(1)} mm into the jumper`);
    }
  }
});

test('3D gear model: a closed pin cover flap covers its pin, loop and seal, and opening it uncovers them', async () => {
  const THREE = await import('../js/gear3d/three.js');
  const { buildRig, FLAPS, containerSurface: surface } = await import('../js/gear3d/model.js');
  const { rig, parts } = buildRig();
  const points = (id) => {
    rig.updateMatrixWorld(true);
    const all = [];
    parts[id].traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) all.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
    });
    return all;
  };
  // How far a point stands out from the container's back, measured along the way out there.
  const out = (p) => {
    const e = 0.002;
    const n = new THREE.Vector3((surface(p.x + e, p.y) - surface(p.x - e, p.y)) / (2 * e), (surface(p.x, p.y + e) - surface(p.x, p.y - e)) / (2 * e), -1).normalize();
    return p.clone().sub(new THREE.Vector3(p.x, p.y, surface(p.x, p.y))).dot(n);
  };
  for (const [flapId, f] of Object.entries(FLAPS)) {
    const halfWidth = (y) => (f.wTop + ((f.wBottom - f.wTop) * (f.top - y)) / (f.top - f.bottom)) / 2;
    for (const id of partById(flapId).flap.filter((p) => p !== 'bridle')) {
      const under = points(id);
      assert.ok(under.every((p) => p.y <= f.top && p.y >= f.bottom && Math.abs(p.x) <= halfWidth(p.y)), `${flapId} spans ${id}`);
      assert.ok(under.every((p) => out(p) < f.lift - 0.002), `${flapId} lies over ${id}, clear of it`);
    }
    // Opened, it turns out of the way: all of it above its pin, or below it for the one that opens down.
    const { object, axis, angle, base } = parts[flapId].userData.flap.pivots[0];
    object.rotation[axis] = base + angle;
    const pin = points(flapId === 'mainPinFlap' ? 'mainPin' : 'reservePin').map((p) => p.y);
    const away = f.opensDown ? (p) => p.y < Math.min(...pin) : (p) => p.y > Math.max(...pin);
    assert.ok(points(flapId).every(away), `${flapId} opens away from its pin`);
  }
});
