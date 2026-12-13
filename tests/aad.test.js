import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRich } from '../js/view.js';
import { QUANTITY, parseQuantity, valuesIn, formatQuantity, loadUnits, DEFAULT_UNITS, UNITS_KEY } from '../js/units.js';
import { BRANDS, JUMPS, MODEL, checks, firesNow, simulate, decisiveMoment, outcome, token, spreadLabels, chartFrame } from '../js/aad.js';
import { createTranslator } from '../js/i18n.js';
import { MENU } from '../js/nav.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const html = read('aad.html');
const LOCALES = ['pt_BR', 'en_US'];
const messages = (locale) => JSON.parse(read(`i18n/${locale}.json`));
const get = (obj, key) => key.split('.').reduce((o, k) => o?.[k], obj);
const texts = (value) => (typeof value === 'string' ? [value] : Object.values(value).flatMap(texts));
const plainKeys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
const richKeys = [...html.matchAll(/data-i18n-rich="([^"]+)"/g)].map((m) => m[1]);
const attrKeys = [...html.matchAll(/data-i18n-attr="[^:"]+:\s*([^"]+)"/g)].map((m) => m[1].trim());
const links = (text) => parseRich(text).filter((p) => p.type === 'link').map((p) => p.href);
const quantities = (text) => [...text.matchAll(QUANTITY)].map((m) => parseQuantity(m[1]));
const mode = (brand, id) => BRANDS.find((b) => b.id === brand).modes.find((m) => m.id === id);

test('AAD guide: every text on the page and in its script exists in every locale, and the English keeps every link', () => {
  assert.ok(richKeys.length > 50 && plainKeys.length > 40, 'the page reads its texts from the i18n files');
  const scriptKeys = [
    ...['brand', 'mode', 'jump', 'replay', 'fires', 'fired', 'pull', 'closest', 'ground', 'axisAltitude', 'axisSpeed', 'alt'].map((k) => `aad.chart.${k}`),
    ...['freefall', 'canopy', 'partial', 'turn', 'reserve', 'twoCanopies'].map((k) => `aad.chart.phases.${k}`),
    ...['now', 'fired', 'closest', 'below', 'belowSlower', 'faster', 'and', 'yes', 'no'].map((k) => `aad.chart.rule.${k}`),
    'aad.chart.verdict.notYet',
    ...JUMPS.map((j) => `aad.chart.jumps.${j}`),
    ...['zone', 'band', 'slower', 'path'].map((k) => `aad.chart.legend.${k}`),
    ...['fired', 'notFired'].flatMap((v) => [`aad.chart.verdict.${v}`, ...JUMPS.map((j) => `aad.chart.outcome.${v}.${j}`)]),
    'aad.chart.outcome.vigilBelly', 'aad.chart.outcome.studentSwitch',
    ...['altitude', 'speed', 'names.ft', 'names.m', 'names.kmh', 'names.mph', 'names.ms'].map((k) => `units.switch.${k}`),
    ...['ft', 'm', 'kmh', 'mph', 'ms'].map((u) => `units.${u}`),
    'nav.menu.aad.name', 'gear3d.info.pages.aad',
  ];
  const [pt, en] = LOCALES.map(messages);
  for (const [locale, m] of [['pt_BR', pt], ['en_US', en]]) {
    for (const key of [...plainKeys, ...richKeys, ...attrKeys, ...scriptKeys]) assert.equal(typeof get(m, key), 'string', `${locale}: ${key}`);
  }
  for (const key of richKeys) assert.deepEqual(links(get(en, key)), links(get(pt, key)), key);
  for (const key of plainKeys) assert.ok(!/\*\*|\]\(|\{\{/.test(get(pt, key) + get(en, key)), `${key} is plain text`);
  // DAA in Portuguese, AAD in English (the owner's choice), in the menu and the title.
  assert.equal(pt.nav.menu.aad.name, 'DAA');
  assert.equal(en.nav.menu.aad.name, 'AAD');
  assert.match(pt.aad.heading, /^DAA \(Dispositivo de Abertura Automático\)$/);
  assert.match(en.aad.heading, /^AAD /);
});

test('AAD guide: every altitude and speed in its texts is a quantity the page can show in any units, the same in both languages', () => {
  const [pt, en] = LOCALES.map(messages);
  for (const text of [...texts(pt.aad), ...texts(en.aad)]) {
    for (const m of text.matchAll(QUANTITY)) {
      const q = parseQuantity(m[1]);
      assert.ok(q, `"${m[0]}" is a quantity`);
      // Altitudes as the source gives them, in feet and in meters: neither is a rounded conversion.
      if (q.kind === 'altitude') assert.ok(q.values.ft && q.values.m, `"${m[0]}" gives feet and meters`);
    }
    // A number of feet or meters left out of the braces would not change with the switch.
    assert.doesNotMatch(text.replace(QUANTITY, ''), /\d\s?(ft|pés|feet|m\/s|km\/h|mph)\b/, text);
  }
  const all = (m) => texts(m.aad).map((text) => [...text.matchAll(QUANTITY)].map((q) => q[1]).join(' ')).join(' ');
  assert.equal(all(pt), all(en), 'the same quantities in the same places');
});

test('units: feet and km/h unless the reader picked others, kept on the device', () => {
  assert.deepEqual(DEFAULT_UNITS, { altitude: 'ft', speed: 'kmh' });
  const storage = (value) => ({ getItem: (key) => (key === UNITS_KEY ? value : null) });
  assert.deepEqual(loadUnits(storage(null)), { altitude: 'ft', speed: 'kmh' });
  assert.deepEqual(loadUnits(storage('{"altitude":"m","speed":"ms"}')), { altitude: 'm', speed: 'ms' });
  assert.deepEqual(loadUnits(storage('{"altitude":"yards","speed":"mph"}')), { altitude: 'ft', speed: 'mph' }, 'an unknown unit is ignored');
  assert.deepEqual(loadUnits(storage('not json')), { altitude: 'ft', speed: 'kmh' });
  assert.deepEqual(loadUnits({ getItem: () => { throw new Error('blocked'); } }), { altitude: 'ft', speed: 'kmh' });
});

test('units: speeds worked out from m/s, altitudes as written, numbers in the reader\'s language', () => {
  const t = (locale) => createTranslator(messages(locale), locale);
  const show = (spec, units, locale = 'pt_BR') => formatQuantity(parseQuantity(spec), units, t(locale)).replace('\u00a0', ' ').replaceAll('\u2060', '');
  assert.equal(show('35 m/s', { speed: 'kmh' }), '126 km/h');
  assert.equal(show('35 m/s', { speed: 'mph' }), '78 mph');
  assert.equal(show('35 m/s', { speed: 'ms' }), '35 m/s');
  assert.equal(show('13 m/s', { speed: 'kmh' }), '47 km/h');
  assert.equal(show('46 m/s|102 mph', { speed: 'mph' }), '102 mph', 'the manual\'s own mph');
  assert.equal(show('46 m/s|102 mph', { speed: 'kmh' }), '166 km/h');
  assert.equal(show('750 ft|225 m', { altitude: 'ft' }), '750 pés');
  assert.equal(show('750 ft|225 m', { altitude: 'm' }), '225 m', 'not 229: the manual\'s metres');
  assert.equal(show('840-1100 ft|256-335 m', { altitude: 'ft' }), '840–1.100 pés');
  assert.equal(show('840-1100 ft|256-335 m', { altitude: 'ft' }, 'en_US'), '840–1,100 ft');
  assert.equal(show('90 ft|27.5 m', { altitude: 'm' }), '27,5 m');
  assert.equal(show('188 m', { altitude: 'ft' }), '620 pés', 'a height in meters only: feet to the nearest 10');
  assert.equal(parseQuantity('750 ft|35 m/s'), null, 'an altitude and a speed at once');
  assert.equal(parseQuantity('750 yards'), null);
  assert.deepEqual(valuesIn(parseQuantity('5000 ft|1524 m'), 'm'), [1524]);
});

test('AAD guide: the modes table says what the manuals say (the same numbers the chart uses)', () => {
  const brands = ['cypres', 'vigil', 'm2'];
  const rows = [...html.matchAll(/<tr[^>]* data-modes="([\w-]+) ([\w-]+) ([\w-]+)">[\s\S]*?aad\.modes\.table\.(\w+)\.for/g)].map((m) => [m[4], m.slice(1, 4)]);
  assert.deepEqual(rows.map((r) => r[0]), ['licensed', 'student', 'intermediate', 'tandem', 'canopy']);
  // Every mode of every brand has its cell, in the row of its place.
  const listed = rows.flatMap(([, ids]) => ids.map((id, i) => `${brands[i]} ${id}`)).filter((name) => !name.endsWith(' -'));
  assert.deepEqual(listed.sort(), BRANDS.flatMap((b) => b.modes.map((m) => `${b.id} ${m.id}`)).sort());
  for (const locale of LOCALES) {
    const table = messages(locale).aad.modes.table;
    for (const [row, ids] of rows) {
      ids.forEach((id, i) => {
        const brand = brands[i];
        const text = table[row][brand];
        const where = `${locale} ${row} ${brand}`;
        if (id === '-') {
          assert.equal(text, '—', `${where}: no such mode`);
          return;
        }
        const m = mode(brand, id);
        assert.equal(m.slot, row, `${where}: in the row of its place`);
        assert.ok(text.startsWith(`**${m.name}:**`), `${where}: starts with its name`);
        // Below the altitude, faster than the speed (the CYPRES Student says the speed first), then where it stops.
        const q = quantities(text);
        const [alt, spd, ...rest] = m.slower ? [q[1], q[0], ...q.slice(2)] : q;
        assert.deepEqual(alt.values, m.altitude.values, `${where}: altitude`);
        assert.deepEqual(spd.values, m.speed.values, `${where}: speed`);
        if (m.slower) {
          assert.deepEqual(rest.map((r) => r.values), [m.slower.values, m.canopy.speed.values], `${where}: slower, and under a good canopy`);
        } else if (rest.length) {
          assert.deepEqual(rest.map((r) => r.values), [m.stops.values], `${where}: where it stops`);
        }
      });
    }
    // Where a cell doesn't say, the note does: the CYPRES and Vigil modes that stop at the brand's usual height.
    const [cypresStops, vigilStops] = quantities(messages(locale).aad.modes.stops);
    assert.deepEqual(cypresStops.values, mode('cypres', 'expert').stops.values);
    assert.deepEqual(vigilStops.values, mode('vigil', 'pro').stops.values);
  }
});

test('AAD guide: it only works once the plane has climbed, as each manual says', () => {
  for (const locale of LOCALES) {
    const arming = quantities(messages(locale).aad.how['5']).map((q) => q.values);
    const expected = [mode('cypres', 'expert'), mode('cypres', 'tandem'), mode('vigil', 'pro'), mode('m2', 'professional'), mode('m2', 'tandem')].map((m) => m.arms.values);
    assert.deepEqual(arming, expected, locale);
  }
  // One height per brand, and a higher one for Tandem.
  for (const brand of BRANDS) {
    const heights = new Set(brand.modes.filter((m) => m.slot !== 'tandem').map((m) => m.arms.values.ft[0]));
    assert.equal(heights.size, 1, brand.id);
    assert.ok(brand.modes.find((m) => m.slot === 'tandem').arms.values.ft[0] >= [...heights][0], brand.id);
  }
});

test('AAD model: a normal jump never fires it, and a jumper who never pulls is caught by every mode at its altitude', () => {
  for (const brand of BRANDS) {
    for (const m of brand.modes) {
      assert.equal(simulate('normal', brand.id, m.id).fired, null, `${brand.id} ${m.id}: normal jump`);
      const { fired } = simulate('noPull', brand.id, m.id);
      assert.ok(fired, `${brand.id} ${m.id}: no pull`);
      // Face to earth: the CYPRES at its altitude, the Vigil at the bottom of its range (§3.4).
      assert.ok(Math.abs(fired.h - m.altitude.values.m[0]) < 2, `${brand.id} ${m.id}: fires at ${fired.h} m`);
      assert.ok(simulate('lowPull', brand.id, m.id).fired, `${brand.id} ${m.id}: low pull, main still opening`);
    }
  }
});

test('AAD model: only the modes for students catch a main that opened badly, and only Speed, Xtreme and Canopy Piloting let a hard turn through', () => {
  const fires = (jump) => BRANDS.flatMap((b) => b.modes.filter((m) => simulate(jump, b.id, m.id).fired).map((m) => `${b.id} ${m.id}`));
  assert.deepEqual(fires('partial'), ['cypres student', 'vigil student', 'm2 student', 'm2 intermediate']);
  assert.deepEqual(fires('swoop'), ['cypres expert', 'cypres student', 'cypres tandem', 'vigil pro', 'vigil student', 'vigil tandem', 'm2 professional', 'm2 student', 'm2 intermediate', 'm2 tandem']);
  // The CYPRES Student fires higher when slower than freefall (1,000 ft), and the Vigil Student upright at the top of its range.
  assert.ok(Math.abs(simulate('partial', 'cypres', 'student').fired.h - 300) < 2);
  assert.ok(Math.abs(simulate('partial', 'vigil', 'student').fired.h - 396) < 2);
  // Under a good canopy for 10 s between 2,700 and 1,000 ft, the CYPRES Student fires only above 20 m/s.
  const { switched } = simulate('normal', 'cypres', 'student');
  assert.ok(switched && switched.h < 800 && switched.h > 300, 'switches in its window');
  const student = mode('cypres', 'student');
  assert.equal(firesNow('cypres', student, { h: 250, v: 16, belly: false }), true);
  assert.equal(firesNow('cypres', student, { h: 250, v: 16, belly: false, switched: true }), false);
  // Below where they stop, nothing fires, whatever the speed.
  for (const b of BRANDS) for (const m of b.modes) assert.equal(firesNow(b.id, m, { h: m.stops.values.m[0] - 1, v: 60, belly: true }), false, `${b.id} ${m.id}`);
  // Freefall is about 50 m/s (CYPRES manual); the jumps start above the AFF pull, and the chart shows the last 3,000 ft.
  assert.equal(MODEL.freefall, 50);
  assert.ok(MODEL.start > MODEL.pull);
  assert.equal(Math.round(MODEL.top / 0.3048), 3000);
});

test('AAD chart: every outcome has its text, with the values it needs, in both languages', () => {
  for (const locale of LOCALES) {
    const t = createTranslator(messages(locale), locale);
    for (const brand of BRANDS) {
      for (const m of brand.modes) {
        for (const jump of JUMPS) {
          const { key, params, notes } = outcome(jump, brand.id, m.id);
          for (const [textKey, values] of [[key, params], ...notes]) {
            const text = t(`aad.chart.outcome.${textKey}`, values);
            assert.doesNotMatch(text, /\{\w+\}/, `${locale} ${brand.id} ${m.id} ${jump}: ${text}`);
            for (const q of quantities(text)) assert.ok(q, `${locale} ${textKey}: every value is a quantity`);
          }
        }
      }
    }
  }
  assert.equal(token(mode('cypres', 'speed').speed), '{{102 mph|46 m/s}}');
  assert.equal(token(mode('vigil', 'pro').altitude), '{{840-1100 ft|256-335 m}}');
});

test('AAD chart: labels that would overlap are spread apart', () => {
  const spread = spreadLabels([{ y: 100 }, { y: 95 }, { y: 200 }]);
  assert.deepEqual(spread.map((l) => l.y), [91, 104, 200]);
});

test('AAD guide: two units switches with their own labels, the chart, and the page in the Guides menu after the 3-ring guide', () => {
  const switches = [...html.matchAll(/data-units-switch="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(switches, ['aad-units', 'aad-chart-units']);
  assert.equal((html.match(/data-aad-chart/g) || []).length, 1);
  const guides = MENU.filter((m) => m.group === 'guides').map((m) => m.href);
  assert.deepEqual(guides.slice(0, 3), ['traveling', 'tres-argolas', 'aad']);
  assert.match(read('js/nav.js'), /\n {2}aad: '<rect/, 'the menu has its icon');
  assert.match(read('js/gear3d/parts.js'), /id: 'aad',[^}]*page: 'aad'/, 'the 3D gear links its AAD to the guide');
});

test('AAD guide: the bars are drawn to the numbers they show', () => {
  const bars = [...html.matchAll(/<div class="aad-bar" data-share="([\d.]+)">[\s\S]*?<i style="width:([\d.]+)%"><\/i>[\s\S]*?data-i18n="aad\.why\.chart\.(\w+)\.value"/g)];
  assert.deepEqual(bars.map((m) => m[3]), ['then', 'now']);
  for (const [, share, width, row] of bars) {
    assert.equal(width, share);
    assert.equal(messages('en_US').aad.why.chart[row].value, `${share}%`);
    assert.equal(messages('pt_BR').aad.why.chart[row].value, `${share.replace('.', ',')}%`);
  }
});

test('AAD guide: every "On this page" link goes to its section, and every source is listed', () => {
  const targets = [...html.matchAll(/<a href="#([\w-]+)"/g)].map((m) => m[1]);
  const sections = [...html.matchAll(/<section id="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['o-que-e', 'por-que', 'como-funciona', 'modos', 'como-usar', 'limites', 'fontes']);
  assert.deepEqual(sections, targets, 'one link per section, in page order');
  const sources = [...html.matchAll(/data-i18n-rich="aad\.sources\.(\d+)"/g)].map((m) => m[1]);
  for (const locale of LOCALES) assert.deepEqual(Object.keys(messages(locale).aad.sources).filter((k) => k !== 'title'), sources, locale);
});

test('AAD guide: the drawings in the page are the ones the script draws', async () => {
  const { drawings, render } = await import('../scripts/draw-aad.mjs');
  for (const name of Object.keys(drawings())) assert.match(html, new RegExp(`<!-- drawing:${name} -->`), name);
  // The page holds the drawings with their Portuguese labels written in (scripts/build-pages.mjs).
  const { fillSource } = await import('../scripts/build-pages.mjs');
  assert.ok(html === fillSource(render(html), 'aad'), 'run "node scripts/draw-aad.mjs" to update the drawings in aad.html');
  // Their labels are texts in both languages.
  const labels = [...Object.values(drawings()).join('').matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(labels.length >= 9);
  for (const locale of LOCALES) for (const key of labels) assert.equal(typeof get(messages(locale), key), 'string', `${locale}: ${key}`);
});

test('AAD chart: the two lights are the rule itself (it fires exactly when both are lit)', () => {
  for (const brand of BRANDS) {
    for (const m of brand.modes) {
      for (const jump of JUMPS) {
        for (const p of simulate(jump, brand.id, m.id).points.filter((_, i) => i % 25 === 0)) {
          const { low, fast } = checks(brand.id, m, p);
          assert.equal(firesNow(brand.id, m, p), low && fast, `${brand.id} ${m.id} ${jump} at ${p.h.toFixed(0)} m`);
        }
      }
    }
  }
  // Fast but not low yet: one light; low and fast: both.
  const expert = mode('cypres', 'expert');
  assert.deepEqual([checks('cypres', expert, { h: 600, v: 50, belly: true })].map(({ low, fast }) => [low, fast]), [[false, true]]);
  assert.deepEqual([checks('cypres', expert, { h: 200, v: 50, belly: true })].map(({ low, fast }) => [low, fast]), [[true, true]]);
  // The Vigil fires near the bottom of its range face to earth, at the top upright.
  assert.equal(checks('vigil', mode('vigil', 'pro'), { h: 300, v: 50, belly: true }).low, false);
  assert.equal(checks('vigil', mode('vigil', 'pro'), { h: 300, v: 50, belly: false }).low, true);
});

test('AAD chart: the lights stop where it fired, or where it came closest (low enough, and as fast as it got)', () => {
  const at = (jump, brand, id) => decisiveMoment(simulate(jump, brand, id), brand, id);
  const ft = (m) => Math.round(m / 0.3048);
  const noPull = at('noPull', 'cypres', 'expert');
  assert.equal(noPull.kind, 'fired');
  assert.ok(Math.abs(ft(noPull.h) - 738) < 3 && noPull.v === 50, 'at its altitude, at freefall speed');
  // A normal jump comes closest as it enters the box's altitudes, slow under its canopy.
  const normal = at('normal', 'cypres', 'expert');
  assert.equal(normal.kind, 'closest');
  assert.ok(Math.abs(normal.h - 225) < 2 && normal.v < 6);
  // In Speed mode the low turn comes closest at its fastest, still under 46 m/s.
  const swoop = at('swoop', 'cypres', 'speed');
  assert.equal(swoop.kind, 'closest');
  assert.ok(swoop.v > 35 && swoop.v < 46 && swoop.h >= 100);
});

test('AAD chart: each part of the line is named for what the jumper is doing', () => {
  const phases = (jump, brand, id) => [...new Set(simulate(jump, brand, id).points.filter((p) => p.h <= MODEL.top).map((p) => p.phase))];
  assert.deepEqual(phases('normal', 'cypres', 'expert'), ['canopy']);
  assert.deepEqual(phases('noPull', 'cypres', 'expert'), ['freefall', 'reserve']);
  assert.deepEqual(phases('partial', 'cypres', 'student'), ['partial', 'twoCanopies']);
  assert.deepEqual(phases('partial', 'cypres', 'expert'), ['partial']);
  assert.deepEqual(phases('swoop', 'cypres', 'expert'), ['canopy', 'turn', 'twoCanopies']);
  assert.deepEqual(phases('swoop', 'cypres', 'speed'), ['canopy', 'turn']);
});

test('AAD chart: altitude runs across, from 3,000 ft on the left to the ground on the right; speed goes up the side', () => {
  const { box, x, y } = chartFrame(600);
  assert.equal(x(MODEL.top), box.left);
  assert.equal(x(0), box.right);
  assert.equal(y(0), box.bottom);
  assert.equal(y(MODEL.maxSpeed), box.top);
  // Labels too close along the axis are spread apart.
  assert.deepEqual(spreadLabels([{ x: 100 }, { x: 110 }], 34, 'x').map((l) => l.x), [88, 122]);
});
