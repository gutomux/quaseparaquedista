import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MENU, menuItems, pageName, menuMaxHeight } from '../js/nav.js';

const ROOT = new URL('../', import.meta.url);
const files = readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== '404.html');
const pages = files.map((f) => f.replace(/\.html$/, ''));

test('menu: Home comes first, then the tools', () => {
  assert.deepEqual(MENU.map((m) => m.key), ['home', 'glossary', 'wingLoad', 'freefall', 'navigation', 'gear3d', 'materials', 'travel', 'threeRing', 'aad', 'rsl', 'about']);
  assert.equal(MENU[0].href, './');
});

test('menu: marks the page you are on, and the section of the material pages', () => {
  const current = (file) => Object.fromEntries(menuItems(file).filter((i) => i.current).map((i) => [i.key, i.current]));
  // GitHub Pages serves each page with or without ".html"; both mark the same item.
  assert.deepEqual(current('/'), { home: 'page' });
  assert.deepEqual(current('/index.html'), { home: 'page' });
  assert.deepEqual(current('/glossary'), { glossary: 'page' });
  assert.deepEqual(current('/glossary.html'), { glossary: 'page' }, 'the wing load shortcut is not marked too');
  assert.deepEqual(current('/materiais-instrucao'), { materials: 'page' });
  assert.deepEqual(current('/apostila-aff'), { materials: 'true' });
  assert.deepEqual(current('/aff-videos.html'), { materials: 'true' });
  assert.equal(pageName('./'), 'index');
  assert.equal(pageName('/freefall.html'), 'freefall');
  assert.equal(pageName('/freefall'), 'freefall');
});

test('menu: every page in the menu exists, and every page is reachable from it', () => {
  const linked = MENU.flatMap((m) => [pageName(m.href), ...(m.pages || [])]);
  for (const href of linked) assert.ok(pages.includes(href), `${href} exists`);
  for (const page of pages) assert.ok(linked.includes(page), `${page} is in the menu or one of its sections`);
});

test('every page has the same top: the title, then the menu, and no old back links', () => {
  for (const page of files) {
    const html = readFileSync(new URL(page, ROOT), 'utf8');
    assert.match(html, /<header class="page-top">\s*<h1 class="page-title[^"]*"[^>]*>[\s\S]*?<\/h1>\s*<nav class="site-nav" data-site-nav><ul class="site-menu" id="site-menu" hidden>(?:<li><a href="[^"]+"[^>]*>[^<]+<\/a><\/li>)+<\/ul><\/nav>\s*<\/header>/, `${page} has the shared title and menu row`);
    assert.ok(!html.includes('back-home'), `${page} has no separate back link`);
  }
});

test('menu: every item has text in every locale', () => {
  for (const locale of ['en_US', 'pt_BR']) {
    const { nav } = JSON.parse(readFileSync(new URL(`../i18n/${locale}.json`, import.meta.url), 'utf8'));
    for (const key of ['label', 'open', 'close', 'here']) assert.ok(nav.menu[key], `${locale}: nav.menu.${key}`);
    for (const group of new Set(MENU.map((m) => m.group).filter(Boolean))) assert.ok(nav.menu.groups?.[group], `${locale}: nav.menu.groups.${group}`);
    for (const { key } of MENU) assert.ok(nav.menu[key]?.name, `${locale}: nav.menu.${key}.name`);
    // Descriptions are only for the welcome page tiles (the menu shows names only).
    const tiles = [...readFileSync(new URL('../index.html', import.meta.url), 'utf8').matchAll(/data-i18n="nav\.menu\.(\w+)\.text"/g)].map((m) => m[1]);
    assert.ok(tiles.length >= 5, 'the tiles describe the tools');
    for (const key of tiles) assert.ok(nav.menu[key]?.text, `${locale}: nav.menu.${key}.text`);
  }
});

test('links between pages have no ".html" (GitHub Pages serves them without it)', () => {
  for (const { href, pages: sub = [] } of MENU) for (const link of [href, ...sub]) assert.ok(!link.endsWith('.html'), link);
  for (const page of files) {
    const html = readFileSync(new URL(page, ROOT), 'utf8');
    // Only the site's own links: other sites (like USPA's SIM) may well end in .html.
    const old = [...html.matchAll(/href="([^"]+\.html[^"]*)"/g)].map((m) => m[1]).filter((link) => !/^https?:/.test(link));
    assert.deepEqual(old, [], `${page} still links with .html`);
  }
});

test('menu: wing load has its own page, built from its glossary entry (still there, with its calculator)', () => {
  assert.equal(MENU.find((m) => m.key === 'wingLoad').href, 'wingload');
  const script = readFileSync(new URL('../js/wingload.js', import.meta.url), 'utf8');
  const id = script.match(/ENTRY_ID = '([\w-]+)'/)?.[1];
  const data = JSON.parse(readFileSync(new URL('../data/glossary.json', import.meta.url), 'utf8'));
  const entries = Array.isArray(data) ? data : data.entries;
  const entry = entries.find((e) => e.id === id);
  assert.ok(entry, `${id} exists in the glossary`);
  assert.equal(entry.calculator, 'wing-loading', 'the glossary entry keeps its calculator');
});

test('site footer: every page script adds it, and its text exists in every locale', () => {
  for (const script of ['page.js', 'home.js', 'main.js', 'freefall/main.js', 'navigation/main.js', 'gear3d/main.js']) {
    const code = readFileSync(new URL(`../js/${script}`, import.meta.url), 'utf8');
    assert.match(code, /mountSiteFooter\(t\)/, `${script} adds the site footer`);
  }
  for (const locale of ['pt_BR', 'en_US']) {
    const footer = JSON.parse(readFileSync(new URL(`../i18n/${locale}.json`, import.meta.url), 'utf8')).footer;
    for (const key of ['label', 'feedback', 'instagram', 'sign']) assert.ok(footer?.[key], `${locale}: footer.${key}`);
  }
});

test('menu: on a short screen it ends at the bottom edge (and scrolls inside), with a small gap', () => {
  // A phone 640 px tall, the menu starting 80 px from the top: 548 px, the rest scrolls.
  assert.equal(menuMaxHeight(640, 80), 548);
  assert.equal(menuMaxHeight(700.6, 80.2), 608);
  const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  const rule = css.match(/\.site-menu\{[^}]*\}/)[0];
  assert.match(rule, /overflow-y:auto/, 'the menu scrolls inside');
  assert.match(rule, /overscroll-behavior:contain/, 'scrolling the menu never scrolls the page');
  assert.match(rule, /max-height:/, 'a height limit even before the script measures the screen');
});
