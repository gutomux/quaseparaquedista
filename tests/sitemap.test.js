import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const SITE = `https://${read('CNAME').trim()}/`;
const pages = readdirSync(ROOT).filter((f) => f.endsWith('.html'));
/** A page's address, as the site's links write it: the welcome page is the site's root, the others have no ".html". */
const address = (page) => SITE + (page === 'index.html' ? '' : page.replace(/\.html$/, ''));

test('sitemap: lists every page of the site once, under the address its links use', () => {
  const xml = read('sitemap.xml');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const listed = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.equal(new Set(listed).size, listed.length, 'no page twice');
  assert.deepEqual([...listed].sort(), pages.map(address).sort(), 'the pages listed are the site\'s pages (add a new page to sitemap.xml)');
  assert.equal(xml.match(/<url>/g).length, listed.length, 'every entry has its address');
});

test('every page names its https address as its canonical one, as the sitemap lists it', () => {
  for (const page of pages) {
    const canonical = [...read(page).matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((m) => m[1]);
    assert.deepEqual(canonical, [address(page)], page);
  }
});

test('robots.txt: points search engines to the sitemap, and leaves open what the pages load', () => {
  const robots = read('robots.txt');
  assert.match(robots, new RegExp(`^Sitemap: ${SITE.replace(/\./g, '\\.')}sitemap\\.xml$`, 'm'));
  assert.match(robots, /^User-agent: \*$/m);
  const closed = [...robots.matchAll(/^Disallow:\s*(\S*)/gm)].map((m) => m[1]).filter(Boolean);
  for (const open of [...pages.map((page) => `/${page}`), '/js/', '/css/', '/i18n/', '/data/', '/images/']) {
    assert.ok(!closed.some((path) => open.startsWith(path)), `${open} stays open to search engines`);
  }
});
