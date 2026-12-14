import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseRich } from '../js/view.js';
import { ringForces, formatForce, BOOTH_STAGES } from '../js/tres-argolas.js';

const html = readFileSync(new URL('../tres-argolas.html', import.meta.url), 'utf8');
const messages = (locale) => JSON.parse(readFileSync(new URL(`../i18n/${locale}.json`, import.meta.url), 'utf8'));
const get = (obj, key) => key.split('.').reduce((o, k) => o?.[k], obj);
const plainKeys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
const richKeys = [...html.matchAll(/data-i18n-rich="([^"]+)"/g)].map((m) => m[1]);
const attrKeys = [...html.matchAll(/data-i18n-attr="[^:"]+:\s*([^"]+)"/g)].map((m) => m[1].trim());
const links = (text) => parseRich(text).filter((p) => p.type === 'link').map((p) => p.href);

test('3-ring guide: every text on the page exists in every locale, and the English keeps every link', () => {
  assert.ok(richKeys.length > 40 && plainKeys.length > 40, 'the page reads its texts from the i18n files');
  const [pt, en] = [messages('pt_BR'), messages('en_US')];
  for (const [locale, m] of [['pt_BR', pt], ['en_US', en]]) {
    for (const key of [...plainKeys, ...richKeys, ...attrKeys]) assert.equal(typeof get(m, key), 'string', `${locale}: ${key}`);
    assert.ok(m.nav.menu.threeRing?.name, `${locale}: menu name`);
  }
  // The license page may open in the reader's language (deed.pt-br, deed.en): the same link otherwise.
  const same = (text) => links(text).map((href) => href.replace(/\/deed\.[\w-]+$/, '/'));
  for (const key of richKeys) assert.deepEqual(same(get(en, key)), same(get(pt, key)), key);
  for (const key of plainKeys) assert.ok(!/\*\*|\]\(/.test(get(pt, key) + get(en, key)), `${key} is plain text`);
});

test('3-ring guide: Booth\'s model, two 10-to-1 levers and a 2-to-1 loop, is 200 to 1', () => {
  assert.deepEqual([...BOOTH_STAGES], [10, 10, 2]);
  const [riser, small, loop, cable] = ringForces(100);
  assert.deepEqual([riser, small, loop, cable], [100, 10, 1, 0.5]);
  // Booth's example: a 200 lb jumper puts 100 lb on each riser and each loop holds half a pound.
  assert.equal(ringForces(100).at(-1), 0.5);
  assert.equal(formatForce(450, 'pt-BR'), '450');
  assert.equal(formatForce(4.5, 'pt-BR'), '4,5');
  assert.equal(formatForce(0.225, 'en-US'), '0.23');
});

test('3-ring guide: the animation is on the site and credited with its license', () => {
  assert.ok(existsSync(new URL('../images/tres-argolas/3ring-release-animation.gif', import.meta.url)));
  assert.match(html, /<img src="images\/tres-argolas\/3ring-release-animation\.gif"[^>]*data-i18n-attr="alt: threeRing\.animation\.alt"/);
  for (const locale of ['pt_BR', 'en_US']) {
    const credit = messages(locale).threeRing.animation.credit;
    assert.match(credit, /Acodered/, `${locale}: names the author`);
    assert.ok(links(credit).some((href) => href.startsWith('https://creativecommons.org/licenses/by-sa/3.0/')), `${locale}: links the license`);
  }
});

test('3-ring guide: the slow-motion video, and every "On this page" link goes to its section', () => {
  const videos = [...html.matchAll(/<button class="mat-video-play" type="button" data-video="([\w-]+)" data-i18n-attr="aria-label: threeRing\.how\.video\.play"/g)].map((m) => m[1]);
  assert.doesNotMatch(html, /<iframe/, 'the player is only fetched when play is pressed');
  assert.deepEqual(videos, ['AItz8GcYx60']);
  const targets = [...html.matchAll(/<a href="#([\w-]+)"/g)].map((m) => m[1]);
  const sections = [...html.matchAll(/<section id="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['o-que-e', 'pecas', 'por-que', 'como-funciona', 'montagem', 'fontes']);
  assert.deepEqual(sections, targets, 'one link per section, in page order');
  // Every source listed on the page is in the i18n files, in both languages.
  const sources = [...html.matchAll(/data-i18n-rich="threeRing\.sources\.(\d+)"/g)].map((m) => m[1]);
  for (const locale of ['pt_BR', 'en_US']) assert.deepEqual(Object.keys(messages(locale).threeRing.sources).filter((k) => k !== 'title'), sources, locale);
});

test('3-ring guide: the drawings in the page are the ones the script draws', async () => {
  const { drawings, render } = await import('../scripts/draw-tres-argolas.mjs');
  for (const name of Object.keys(drawings())) assert.match(html, new RegExp(`<!-- drawing:${name} -->`), name);
  // The page holds the drawings with their Portuguese labels written in (scripts/build-pages.mjs).
  const { fillSource } = await import('../scripts/build-pages.mjs');
  assert.ok(html === fillSource(render(html), 'tres-argolas'), 'run "node scripts/draw-tres-argolas.mjs" to update the drawings in tres-argolas.html');
});

test('3-ring guide drawings: each ring rests on the next one with its webbing through it, and the grommet sits inside the small ring', async () => {
  const { GEOMETRY: { SMALL, MIDDLE, LARGE, GROMMET, RISER } } = await import('../scripts/draw-tres-argolas.mjs');
  const bottomBar = (ring) => ring.cy + ring.r - ring.w / 2;          // top edge of a ring's bottom bar
  const innerTop = (ring) => ring.cy - ring.r + ring.w / 2;           // inner edge of a ring's top bar
  // Each smaller ring's bottom bar (wrapped by the webbing that comes through) is inside the bigger ring's opening.
  assert.ok(bottomBar(SMALL) > innerTop(MIDDLE), 'small ring tab through the middle ring');
  assert.ok(bottomBar(MIDDLE) > innerTop(LARGE), 'riser end through the large ring');
  // ...and each smaller ring still rises above the bigger one (folded up, not dropped inside it).
  assert.ok(SMALL.cy < MIDDLE.cy - MIDDLE.r + 10 && MIDDLE.cy < LARGE.cy - LARGE.r + 10, 'rings folded up');
  // The grommet is inside the small ring's opening (the loop goes over the small ring into it).
  assert.ok(Math.hypot(GROMMET.cx - SMALL.cx, GROMMET.cy - SMALL.cy) + GROMMET.r < SMALL.r - SMALL.w / 2, 'grommet inside the small ring');
  // The riser's end is hidden behind the band that wraps the middle ring's bottom bar (no loose tail).
  assert.ok(RISER.end <= 240.5, 'riser end hidden by the band');
});

test('3-ring guide drawings: the rings are never linked metal to metal', async () => {
  const { drawings } = await import('../scripts/draw-tres-argolas.mjs');
  // What goes through each ring is webbing; the rings only rest on each other (that's why the
  // release comes apart). So each ring is drawn once, whole, on top of the bigger one: no extra
  // ring segments drawn back over a smaller ring, as in a chain-link crossing.
  const all = drawings();
  for (const name of ['parts-front', 'step-3']) {
    assert.equal((all[name].match(/class="d-ring-o"/g) || []).length, 3, `${name}: three whole rings, no crossings`);
  }
  assert.equal((all['step-1'].match(/class="d-ring-o"/g) || []).length, 2, 'step 1: the large and middle rings only');
  assert.equal((all['step-2'].match(/class="d-ring-o"/g) || []).length, 3, 'step 2: three whole rings, no crossings');
});

test('3-ring guide force drawings: each ring is a lever, resting on the bar below just above its own bottom bar', async () => {
  const { GEOMETRY: { SIDE, SMALL, MIDDLE, LARGE, F_MIDDLE, F_SMALL } } = await import('../scripts/draw-tres-argolas.mjs');
  for (const [name, ring, f, pivotR] of [['middle', MIDDLE, F_MIDDLE, LARGE.w / 2], ['small', SMALL, F_SMALL, MIDDLE.w / 2]]) {
    const [[x0, y0], [x1, y1], [px, py]] = [f.top, f.bottom, f.pivot];
    const length = Math.hypot(x1 - x0, y1 - y0);
    // Its top bar against the riser's front, its side touching the bar below (the pivot).
    assert.ok(Math.abs(x0 - (SIDE.front + ring.w / 2)) < 0.1, `${name} ring: top against the riser`);
    const gap = Math.abs((x1 - x0) * (y0 - py) - (x0 - px) * (y1 - y0)) / length;
    assert.ok(Math.abs(gap - (pivotR + ring.w / 2)) < 0.05, `${name} ring: resting on the bar below`);
    // Where it rests is far from the top (held there) and close to the bottom bar (where the force comes in).
    const along = ((px - x0) * (x1 - x0) + (py - y0) * (y1 - y0)) / length;
    assert.ok(along / (length - along) >= 5, `${name} ring: long arm at least 5 times the short one`);
  }
  // The riser comes down behind the large ring's top bar.
  assert.ok(F_MIDDLE.pivot[0] - LARGE.w / 2 >= SIDE.front, 'large ring in front of the riser');
});

test('3-ring guide force drawings: each stage has its arrows, and their numbers are the calculator\'s for 45 kgf', async () => {
  const { drawings } = await import('../scripts/draw-tres-argolas.mjs');
  const all = drawings();
  const count = (svg, kind) => (svg.match(new RegExp(`class="d-${kind}"`, 'g')) || []).length;
  // In blue what comes in, in red what holds: two levers, then the loop with both its ends held.
  assert.deepEqual([1, 2, 3].map((i) => [count(all[`force-${i}`], 'load'), count(all[`force-${i}`], 'hold')]), [[1, 1], [1, 1], [1, 2]]);
  const sizes = (svg) => [...svg.matchAll(/data-i18n="threeRing\.how\.diagram\.(f\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(sizes(all['force-1']), ['f45', 'f4']);
  assert.deepEqual(sizes(all['force-2']), ['f4', 'f045']);
  assert.deepEqual(sizes(all['force-3']), ['f045', 'f023', 'f023']);
  for (const [locale, lang] of [['pt_BR', 'pt-BR'], ['en_US', 'en-US']]) {
    const { f45, f4, f045, f023 } = messages(locale).threeRing.how.diagram;
    assert.deepEqual([f45, f4, f045, f023], ringForces(45).map((v) => `${formatForce(v, lang)} kgf`), locale);
  }
});

test('3-ring guide animation: the GIF and its still are there, and the GIF matches the drawings', async () => {
  const { animationHash, FRAME } = await import('../scripts/draw-tres-argolas.mjs');
  const gif = readFileSync(new URL('../images/tres-argolas/montagem.gif', import.meta.url));
  assert.equal(gif.subarray(0, 6).toString(), 'GIF89a');
  assert.deepEqual([gif.readUInt16LE(6), gif.readUInt16LE(8)], [FRAME.width, FRAME.height]);
  assert.ok(gif.includes('NETSCAPE2.0'), 'it loops forever');
  // The GIF carries a fingerprint of the frames it was made from (scripts/animate-tres-argolas.mjs).
  const label = 'quaseparaquedista tres-argolas frames sha256:';
  const at = gif.indexOf(label);
  assert.ok(at > 0, 'it carries the fingerprint of its frames');
  assert.equal(gif.subarray(at + label.length, at + label.length + 64).toString(), animationHash(),
    'the drawings changed: run "node scripts/animate-tres-argolas.mjs" to remake the GIF');
  const png = readFileSync(new URL('../images/tres-argolas/montagem.png', import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  // People who turn animations off get the still instead.
  assert.match(html, /<source srcset="images\/tres-argolas\/montagem\.png" media="\(prefers-reduced-motion: reduce\)">\s*<img src="images\/tres-argolas\/montagem\.gif"[^>]*data-i18n-attr="alt: threeRing\.assembly\.animation\.alt"/);
});

test('3-ring guide side view: each ring rests on the bar below it, and the cable goes through the loop behind the riser', async () => {
  const { GEOMETRY: { SIDE, APEX, SIDE_MIDDLE, SIDE_SMALL, MIDDLE, SMALL }, drawings } = await import('../scripts/draw-tres-argolas.mjs');
  // Distance from a bar's centre to a ring seen edge on (the line from its bottom bar to its top bar).
  const gap = ({ top: [x0, y0], bottom: [x1, y1] }, [px, py]) => Math.abs((x1 - x0) * (y0 - py) - (x0 - px) * (y1 - y0)) / Math.hypot(x1 - x0, y1 - y0);
  // The middle ring touches the large ring's top bar, the small ring the middle ring's top bar.
  assert.ok(Math.abs(gap(SIDE_MIDDLE, [APEX.x, APEX.y]) - (APEX.r + MIDDLE.w / 2)) < 0.05, 'middle ring resting on the large ring');
  assert.ok(Math.abs(gap(SIDE_SMALL, SIDE_MIDDLE.top) - (MIDDLE.w / 2 + SMALL.w / 2)) < 0.05, 'small ring resting on the middle ring');
  // Both lean back: the top against the riser's front, the bottom further out in front.
  for (const ring of [SIDE_MIDDLE, SIDE_SMALL]) assert.ok(ring.top[0] < ring.bottom[0] && ring.top[0] > SIDE.front, 'leaning back to the riser');
  // Behind the riser: the cable runs on the back side, and the static side view is in the page.
  assert.ok(SIDE.cable < SIDE.back, 'the cable is behind the riser');
  assert.match(drawings()['step-side'], /data-i18n="threeRing\.assembly\.side\.front"/);
});
