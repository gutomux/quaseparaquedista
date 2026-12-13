import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRich } from '../js/view.js';
import { QUANTITY, parseQuantity } from '../js/units.js';
import { GEAR, HAS, SITUATIONS, OUTCOME, STRIPS, steps, strip } from '../js/rsl.js';
import { frame } from '../js/rsl-scene.js';
import { MENU } from '../js/nav.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const html = read('rsl-skyhook.html');
const LOCALES = ['pt_BR', 'en_US'];
const messages = (locale) => JSON.parse(read(`i18n/${locale}.json`));
const get = (obj, key) => key.split('.').reduce((o, k) => o?.[k], obj);
const texts = (value) => (typeof value === 'string' ? [value] : Object.values(value).flatMap(texts));
const plainKeys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
const richKeys = [...html.matchAll(/data-i18n-rich="([^"]+)"/g)].map((m) => m[1]);
const attrKeys = [...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) => m[1].split(';').map((pair) => pair.split(':')[1].trim()));
const links = (text) => parseRich(text).filter((p) => p.type === 'link').map((p) => p.href);
const quantities = (text) => [...text.matchAll(QUANTITY)].map((m) => parseQuantity(m[1]));
const every = () => GEAR.flatMap((gear) => SITUATIONS.map((situation) => ({ gear, situation, list: steps(gear, situation) })));

test('RSL guide: every text on the page and in its script exists in every locale, and the English keeps every link', () => {
  assert.ok(richKeys.length > 80 && plainKeys.length > 60, 'the page reads its texts from the i18n files');
  const scriptKeys = [
    ...['gear', 'situation', 'stepsLabel', 'back', 'next', 'again'].map((k) => `rsl.lab.${k}`),
    ...GEAR.flatMap((g) => [`rsl.lab.gears.${g}`, `rsl.lab.adds.${g}`, ...SITUATIONS.map((s) => `rsl.lab.verdict.${g}.${s}`)]),
    ...SITUATIONS.map((s) => `rsl.lab.situations.${s}`),
    ...every().flatMap(({ list }) => list.map((s) => `rsl.lab.steps.${s.caption}`)),
    ...['t02', 't04', 't05'].map((k) => `rsl.scene.time.${k}`),
    ...[1, 2, 3, 4, 5].map((n) => `rsl.diff.strip.stages.${n}`),
    ...Object.keys(STRIPS).flatMap((g) => [`rsl.diff.strip.titles.${g}`, ...STRIPS[g].map((_, i) => `rsl.diff.strip.${g}.${i + 1}`)]),
    ...['title', 'altitude', 'names.ft', 'names.m'].map((k) => `units.switch.${k}`),
    'nav.menu.rsl.name', 'gear3d.info.pages.rsl-skyhook',
  ];
  const [pt, en] = LOCALES.map(messages);
  for (const [locale, m] of [['pt_BR', pt], ['en_US', en]]) {
    for (const key of [...plainKeys, ...richKeys, ...attrKeys, ...scriptKeys]) assert.equal(typeof get(m, key), 'string', `${locale}: ${key}`);
  }
  for (const key of [...richKeys, ...scriptKeys]) assert.deepEqual(links(get(en, key)), links(get(pt, key)), key);
  for (const key of plainKeys) assert.ok(!/\*\*|\]\(|\{\{/.test(get(pt, key) + get(en, key)), `${key} is plain text`);
  // The name says what the page compares (the owner found "rsl" alone misleading); Collins is the same word in both languages.
  assert.equal(pt.rsl.heading, 'RSL, Collins e Skyhook');
  assert.equal(en.rsl.heading, 'RSL, Collins and Skyhook');
  assert.match(html, /<link rel="canonical" href="https:\/\/quaseparaquedista\.com\.br\/rsl-skyhook">/);
});

test('RSL guide: every altitude in its texts is a quantity the page can show in feet or meters, the same in both languages', () => {
  const [pt, en] = LOCALES.map(messages);
  for (const text of [...texts(pt.rsl), ...texts(en.rsl)]) {
    for (const m of text.matchAll(QUANTITY)) {
      const q = parseQuantity(m[1]);
      assert.ok(q, `"${m[0]}" is a quantity`);
      assert.equal(q.kind, 'altitude', `"${m[0]}": the page only has altitudes`);
      assert.ok(q.values.ft && q.values.m, `"${m[0]}" gives feet and meters`);
    }
    assert.doesNotMatch(text.replace(QUANTITY, ''), /\d\s?(ft|pés|feet|m\/s|km\/h|mph)\b/, text);
  }
  const all = (m) => texts(m.rsl).map((text) => [...text.matchAll(QUANTITY)].map((q) => q[1]).join(' ')).join(' ');
  assert.equal(all(pt), all(en), 'the same quantities in the same places');
  // Its units switch only offers altitudes.
  assert.match(html, /data-units-switch="rsl-units" data-units-kinds="altitude"/);
});

test('RSL cutaways: each rig adds a piece to the one before, and the Skyhook never comes without a Collins lanyard', () => {
  assert.deepEqual(GEAR, ['none', 'rsl', 'collins', 'skyhook']);
  for (const [i, gear] of GEAR.entries()) {
    const pieces = Object.values(HAS[gear]).filter(Boolean).length;
    assert.equal(pieces, i, gear);
  }
  assert.ok(HAS.skyhook.collins && HAS.collins.rsl, 'UPT: "The Skyhook should not be used without a Collins lanyard"');
});

test('RSL cutaways: the rules from the sources hold in every rig and situation', () => {
  const attached = ['malfunction', 'leftFirst', 'oneRiser'];
  for (const { gear, situation, list } of every()) {
    const where = `${gear} ${situation}`;
    assert.ok(list.length >= 3, where);
    const firstPin = list.findIndex((s) => s.state.pin === 'out');
    assert.ok(firstPin > 0, `${where}: the reserve opens in the end`);
    const pinStep = list[firstPin].state;
    if (situation === 'total' || !HAS[gear].rsl) {
      // Nothing pulls the reserve pin but its handle: in a total malfunction the risers have nowhere to go.
      assert.equal(pinStep.handle, 'reserve', `${where}: the reserve handle pulls the pin`);
      assert.ok(list.every((s) => s.state.rsl !== 'taut' || !HAS[gear].rsl || situation !== 'total'), `${where}: the RSL never pulls`);
      assert.equal(OUTCOME[`${gear}.${situation}`], 'you', where);
    } else if (situation === 'oneRiser' && !HAS[gear].collins) {
      // An RSL without a Collins lanyard opens the reserve with the main still on the other riser (FAA p. 2-24).
      assert.equal(pinStep.main, 'oneRiser', where);
      assert.ok(pinStep.danger, where);
      assert.equal(OUTCOME[`${gear}.${situation}`], 'danger', where);
    } else {
      // With an RSL, the pin comes out only once the main has let go on both sides.
      assert.ok(!attached.includes(pinStep.main), `${where}: the pin comes out with the main gone (${pinStep.main})`);
      assert.equal(OUTCOME[`${gear}.${situation}`], 'ok', where);
      if (situation === 'oneRiser') assert.ok(list.slice(0, firstPin).some((s) => s.state.leftCable === 'out'), `${where}: the Collins loop pulls the left cable first`);
      if (situation === 'normal') assert.ok(list.some((s) => s.state.main === 'leftFirst'), `${where}: the left riser lets go first (its cable is shorter)`);
    }
    // After an RSL cutaway the reserve handle is pulled anyway: the last step shows it.
    if (HAS[gear].rsl && situation === 'normal') assert.equal(list.at(-1).state.handle, 'reserve', `${where}: pull the reserve handle anyway`);
    // Only the Skyhook's normal cutaway has times (UPT's), and in order.
    const times = list.map((s) => s.state.time).filter(Boolean);
    assert.deepEqual(times, gear === 'skyhook' && situation === 'normal' ? ['t02', 't04', 't05'] : [], where);
    // The Skyhook pulls the bag out in a normal cutaway; in a total malfunction it lets the bridle go.
    if (gear === 'skyhook' && situation !== 'total') assert.ok(list.some((s) => s.state.pulledBy === 'main' && s.state.reserve === 'bagOut'), where);
    if (gear === 'skyhook' && situation === 'total') assert.ok(list.some((s) => s.state.hook === 'off') && list.every((s) => s.state.pulledBy !== 'main'), where);
  }
  assert.deepEqual(Object.entries(OUTCOME).filter(([, o]) => o === 'danger').map(([k]) => k), ['rsl.oneRiser']);
});

test('RSL cutaways: every frame draws, and the two cutaways side by side have the same stages', () => {
  for (const { gear, situation, list } of every()) {
    for (const s of list) {
      const svg = frame(s.state);
      assert.match(svg, /^<svg class="rsl-frame" viewBox="0 0 200 250" aria-hidden="true">/, `${gear} ${situation} ${s.moment}`);
      assert.doesNotMatch(svg, /NaN|undefined/, `${gear} ${situation} ${s.moment}`);
    }
  }
  assert.equal(STRIPS.rsl.length, STRIPS.skyhook.length);
  for (const gear of Object.keys(STRIPS)) {
    const frames = strip(gear);
    assert.equal(frames[0].state.main, 'malfunction', gear);
    assert.ok(frames.every((f) => f.state.has === HAS[gear]), gear);
  }
  assert.ok(strip('skyhook').some((f) => f.state.pulledBy === 'main'));
  assert.ok(strip('rsl').every((f) => f.state.pulledBy !== 'main'));
});

test('RSL guide: the drawings in the page are the ones the script draws, numbered as the table says', async () => {
  const { drawings, render } = await import('../scripts/draw-rsl.mjs');
  for (const name of Object.keys(drawings())) assert.match(html, new RegExp(`<!-- drawing:${name} -->`), name);
  // The page holds the drawings with their Portuguese labels written in (scripts/build-pages.mjs).
  const { fillSource } = await import('../scripts/build-pages.mjs');
  assert.ok(html === fillSource(render(html), 'rsl-skyhook'), 'run "node scripts/draw-rsl.mjs" to update the drawings in rsl-skyhook.html');
  const labels = [...Object.values(drawings()).join('').matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(labels.length >= 10);
  for (const locale of LOCALES) for (const key of labels) assert.equal(typeof get(messages(locale), key), 'string', `${locale}: ${key}`);
  // Each numbered part is drawn on the rigs the table says have it.
  const numbers = (svg) => [...svg.matchAll(/class="r-num-text"[^>]*>(\d)</g)].map((m) => Number(m[1]));
  const d = drawings();
  const rows = [...html.matchAll(/<tr data-look="(\d) (\d) (\d)"><th scope="row" data-i18n-rich="rsl\.diff\.see\.table\.rows\.(\d)">/g)].map((m) => [Number(m[4]), m.slice(1, 4).map(Number)]);
  assert.deepEqual(rows.map((r) => r[0]), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(numbers(d.shackle), [1]);
  ['check-rsl', 'check-collins', 'check-skyhook'].forEach((name, rig) => {
    const drawn = numbers(d[name]).sort();
    const listed = rows.filter(([n, has]) => n >= 2 && n <= 6 && has[rig]).map(([n]) => n);
    assert.deepEqual(drawn, listed, name);
  });
  // The hook (7) is inside: only the Skyhook's cut drawing shows it.
  assert.match(d['inside-skyhook'], /r-hook/);
  assert.doesNotMatch(d['inside-rsl'], /r-hook|r-skyhook/);
});

test('RSL guide: the timeline goes forward in time, the RSL first, then the Collins lanyard, then the Skyhook', () => {
  const items = [...html.matchAll(/<li data-year="(\d{4})"(?: class="is-key")?><p class="rsl-year" data-i18n="rsl\.history\.items\.(\w+)\.year">/g)].map((m) => [Number(m[1]), m[2]]);
  assert.ok(items.length >= 8);
  const years = items.map(([y]) => y);
  assert.deepEqual(years, [...years].sort((a, b) => a - b), 'years in order');
  const order = items.map(([, key]) => key);
  assert.ok(order.indexOf('rsl') < order.indexOf('collins') && order.indexOf('collins') < order.indexOf('skyhook'), 'the sources\' order: RSL 1964, Collins 1998, Skyhook 2003');
  for (const locale of LOCALES) assert.deepEqual(Object.keys(messages(locale).rsl.history.items), order, locale);
  const year = (key) => items.find(([, k]) => k === key)[0];
  assert.deepEqual([year('rsl'), year('collins'), year('skyhook')], [1964, 1998, 2003]);
});

test('RSL guide: the altimeter strips are drawn to the heights in their texts', () => {
  const top = 1100;
  const cases = [...html.matchAll(/<div class="rsl-fall" data-cut="(\d+)" data-pull="(\d+)">\s*<p class="rsl-fall-year">(\d{4})<\/p>([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/g)];
  assert.equal(cases.length, 2);
  const pct = (ft) => Math.round((ft / top) * 1000) / 10;
  for (const [, cut, pull, year, body] of cases) {
    assert.match(body, new RegExp(`class="rsl-fall-gap" style="bottom:${pct(+pull)}%;height:${Math.round((pct(+cut) - pct(+pull)) * 10) / 10}%"`), year);
    assert.match(body, new RegExp(`class="rsl-fall-mark" style="bottom:${pct(+cut)}%"`), year);
    assert.match(body, new RegExp(`class="rsl-fall-mark is-pull" style="bottom:${pct(+pull)}%"`), year);
    for (const locale of LOCALES) {
      const notes = messages(locale).rsl.why.chart.cases[year];
      assert.equal(quantities(notes.cut)[0].values.ft[0], +cut, `${locale} ${year}: cut away`);
      assert.equal(quantities(notes.pull)[0].values.ft[0], +pull, `${locale} ${year}: reserve`);
      assert.equal(quantities(notes.fall)[0].values.ft[0], cut - pull, `${locale} ${year}: the fall between`);
      // The same case in the texts under it.
      assert.deepEqual(quantities(messages(locale).rsl.why.cases[year]).map((q) => q.values.ft[0]), [+cut, +pull], `${locale} ${year}`);
    }
  }
  assert.equal(quantities(messages('en_US').rsl.why.chart.note)[0].values.ft[0], top);
});

test('RSL guide: every "On this page" link goes to its section, every source is listed, and the menu and the 3D gear link to it', () => {
  const targets = [...html.matchAll(/<a href="#([\w-]+)" data-i18n="rsl\.toc\./g)].map((m) => m[1]);
  const sections = [...html.matchAll(/<section id="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['o-que-e', 'evolucao', 'por-que', 'como-funciona', 'diferenca', 'desativar', 'limites', 'fontes']);
  assert.deepEqual(sections, targets, 'one link per section, in page order');
  const sources = [...html.matchAll(/data-i18n-rich="rsl\.sources\.(\d+)"/g)].map((m) => m[1]);
  for (const locale of LOCALES) assert.deepEqual(Object.keys(messages(locale).rsl.sources).filter((k) => k !== 'title'), sources, locale);
  // In the Guides menu after the AAD guide, with its icon; the 3D gear's RSL parts link to it.
  assert.deepEqual(MENU.filter((m) => m.group === 'guides').map((m) => m.href), ['traveling', 'tres-argolas', 'aad', 'rsl-skyhook']);
  assert.match(read('js/nav.js'), /\n {2}rsl: '<path/, 'the menu has its icon');
  const parts = read('js/gear3d/parts.js');
  for (const id of ['rsl', 'rslRelease', 'skyhook']) assert.match(parts, new RegExp(`id: '${id}',[^}]*page: 'rsl-skyhook'`), id);
  assert.match(read('sitemap.xml'), /<loc>https:\/\/quaseparaquedista\.com\.br\/rsl-skyhook<\/loc>/);
});
