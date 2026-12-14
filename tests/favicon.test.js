import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const pages = readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== '404.html');
const ICONS = ['<link rel="icon" href="favicon.svg" type="image/svg+xml">', '<link rel="icon" href="favicon-192.png" type="image/png" sizes="192x192">'];

test('site icon: every page links the same icon files, never an icon written into the page (Google can only show files)', () => {
  for (const page of pages) {
    const html = read(page);
    const head = html.slice(0, html.indexOf('</head>'));
    for (const link of ICONS) assert.ok(head.includes(link), `${page}: ${link}`);
    assert.doesNotMatch(head, /rel="[^"]*icon[^"]*"[^>]*href="data:/, `${page} has no icon written into the page`);
  }
});

test('site icon: in the sizes Google takes (an SVG, or a square whose side is a multiple of 48 px), open to it', () => {
  assert.match(read('favicon.svg'), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 36 36">/);
  const png = readFileSync(new URL('favicon-192.png', ROOT));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  assert.ok(width === height && width % 48 === 0, `favicon-192.png is ${width} × ${height}`);
  assert.ok(existsSync(new URL('favicon.ico', ROOT)), 'favicon.ico, where browsers and other sites look by default');
  const closed = [...read('robots.txt').matchAll(/^Disallow:\s*(\S*)/gm)].map((m) => m[1]).filter(Boolean);
  for (const file of ['/favicon.svg', '/favicon-192.png', '/favicon.ico']) assert.ok(!closed.some((path) => file.startsWith(path)), `${file} stays open to search engines`);
});
