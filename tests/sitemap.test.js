import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SITE, LOCALES, DEFAULT_LOCALE, PAGES, pageUrl, pagePath } from '../js/routes.js';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const locales = Object.keys(LOCALES);
/** Every page of the site: [its file, its address]. Portuguese at the root, English under en/. */
const pages = PAGES.flatMap((page) => locales.map((locale) => {
  const path = pagePath(page, locale);
  return [`${path === '' || path.endsWith('/') ? `${path}index` : path}.html`, pageUrl(page, locale), page];
}));

test('the site address in js/routes.js is the one in CNAME, and every page file is a known page', () => {
  assert.equal(SITE, `https://${read('CNAME').trim()}/`);
  const files = [...readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== '404.html'), ...readdirSync(new URL('en/', ROOT)).filter((f) => f.endsWith('.html')).map((f) => `en/${f}`)];
  assert.deepEqual(files.sort(), pages.map(([file]) => file).sort(), 'add a new page to ENGLISH_NAMES in js/routes.js, then run "npm run build"');
});

test('sitemap: lists every page of the site once, in both languages, each naming its twins', () => {
  const xml = read('sitemap.xml');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/);
  const listed = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.equal(new Set(listed).size, listed.length, 'no page twice');
  assert.deepEqual([...listed].sort(), pages.map(([, address]) => address).sort(), 'the pages listed are the site\'s pages (run "npm run build")');
  for (const entry of xml.split('<url>').slice(1)) {
    const page = pages.find(([, address]) => entry.includes(`<loc>${address}</loc>`))[2];
    const twins = [...entry.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(twins, [...locales.map((l) => [LOCALES[l].hreflang, pageUrl(page, l)]), ['x-default', pageUrl(page, DEFAULT_LOCALE)]], page);
  }
});

test('every page names its own https address as its canonical one, and its twin in each language', () => {
  for (const [file, address, page] of pages) {
    const html = read(file);
    const canonical = [...html.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]);
    assert.deepEqual(canonical, [address], file);
    // Google needs each page to name itself and every twin, and the twins to name it back.
    const twins = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(twins, [...locales.map((l) => [LOCALES[l].hreflang, pageUrl(page, l)]), ['x-default', pageUrl(page, DEFAULT_LOCALE)]], file);
  }
});

test('robots.txt: points search engines to the sitemap, and leaves open what the pages load', () => {
  const robots = read('robots.txt');
  assert.match(robots, new RegExp(`^Sitemap: ${SITE.replace(/\./g, '\\.')}sitemap\\.xml$`, 'm'));
  assert.match(robots, /^User-agent: \*$/m);
  const closed = [...robots.matchAll(/^Disallow:\s*(\S*)/gm)].map((m) => m[1]).filter(Boolean);
  for (const open of [...pages.map(([file]) => `/${file}`), '/en/', '/js/', '/css/', '/i18n/', '/data/', '/images/']) {
    assert.ok(!closed.some((path) => open.startsWith(path)), `${open} stays open to search engines`);
  }
});
