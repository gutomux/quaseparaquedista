/**
 * Online checks: the external resources the pages embed still load.
 * Run with `npm run test:links`; the pre-commit hook runs them before every commit.
 *
 * The addresses are read from the HTML pages and from the links in the i18n texts, so new or
 * changed resources are checked without editing this file.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { embedUrl } from '../js/pdf-embed.js';
import { parseRich } from '../js/view.js';

const ROOT = new URL('../', import.meta.url);
const pages = readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== '404.html');
const html = pages.map((f) => readFileSync(new URL(f, ROOT), 'utf8')).join('\n');

const unique = (list) => [...new Set(list)];
// The USPA newsletter page learns its PDF (the latest issue) from a data file.
const latestIssue = JSON.parse(readFileSync(new URL('data/uspa-update.json', ROOT), 'utf8'));
const pdfs = unique([...[...html.matchAll(/data-pdf="([^"]+)"/g)].map((m) => m[1]), latestIssue.pdf]);
const videos = unique([...html.matchAll(/(?:data-video="|youtube-nocookie\.com\/embed\/)([\w-]+)/g)].map((m) => m[1]));

/**
 * Sites whose linked PDFs are not checked. paraorg.dfv.aero, the German association's 3-ring PDF
 * linked from the 3-ring guide: on 2026-12-09 the owner's network couldn't look up its address,
 * though the file still loaded, and that stopped every commit, so the owner asked to leave it out.
 * web.archive.org, the Internet Archive's copy of the 1998 Collins lanyard bulletin (RSL guide):
 * it limits automated requests and answers "429 Too Many Requests", which would stop commits.
 */
const NOT_CHECKED = ['paraorg.dfv.aero', 'web.archive.org'];

/**
 * PDFs linked from the texts (e.g. the travel guide's AAD cards and manuals): their links are
 * written in the i18n files ([text](https://….pdf)), in every language, not in the HTML.
 */
const texts = (value) => (typeof value === 'string' ? [value] : Object.values(value).flatMap(texts));
const locales = readdirSync(new URL('i18n/', ROOT)).filter((f) => f.endsWith('.json'));
const linkedPdfs = unique(locales.flatMap((file) => texts(JSON.parse(readFileSync(new URL(`i18n/${file}`, ROOT), 'utf8')))
  .flatMap((text) => parseRich(text).filter((p) => p.type === 'link' && /\.pdf([?#]|$)/i.test(p.href)).map((p) => p.href))))
  .filter((pdf) => !NOT_CHECKED.includes(new URL(pdf).hostname));

const TIMEOUT_MS = 20000;

/** Answers that usually mean "try again shortly": too many requests, or a temporary server error. */
const TEMPORARY = (status) => status === 429 || status >= 500;

/**
 * Google's viewer sometimes answers "204 No Content" (a blank page) and then the document on
 * the next try; the page already tries again when that happens (js/pdf-embed.js), so the check does too.
 */
const VIEWER_TEMPORARY = (status) => status === 204 || TEMPORARY(status);

/**
 * fetch with a timeout and retries (one by default), so a passing hiccup doesn't block a commit:
 * no answer at all, or a temporary answer. A missing file (404 and the like) fails straight away.
 */
async function get(url, headers = {}, { attempts = 2, temporary = TEMPORARY } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'quaseparaquedista-link-check', ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!temporary(response.status) || attempt >= attempts) return response;
    } catch (error) {
      if (attempt >= attempts) throw new Error(`${url} did not answer: ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

test('the pages still list the resources to check', () => {
  assert.ok(pdfs.length >= 2, `found PDFs: ${pdfs.join(', ')}`);
  assert.ok(videos.length >= 7, `found videos: ${videos.join(', ')}`);
  assert.ok(linkedPdfs.length >= 5, `found PDFs linked from the texts: ${linkedPdfs.join(', ')}`);
});

/** The address answers with a PDF: served as one, and starting like one. */
async function checkPdf(pdf) {
  const response = await get(pdf, { Range: 'bytes=0-1023' });
  assert.ok([200, 206].includes(response.status), `HTTP ${response.status}`);
  assert.match(response.headers.get('content-type') || '', /pdf/i, 'not served as a PDF');
  const reader = response.body.getReader();
  const { value } = await reader.read();
  await reader.cancel();
  assert.equal(Buffer.from(value.subarray(0, 4)).toString(), '%PDF', 'the file does not start like a PDF');
}

// Linked PDFs open on their own site in a new tab, so only the file is checked (no Google viewer).
for (const pdf of linkedPdfs) {
  test(`linked PDF loads from its site: ${pdf}`, () => checkPdf(pdf));
}

for (const pdf of pdfs) {
  test(`PDF loads from its site: ${pdf}`, () => checkPdf(pdf));

  // Google's viewer answers even for a missing file, so this only checks the viewer service
  // is up for this address; the test above checks the file itself.
  test(`Google's viewer (used on Android) is available for: ${pdf}`, async () => {
    const response = await get(embedUrl(pdf, false), {}, { attempts: 5, temporary: VIEWER_TEMPORARY });
    assert.equal(response.status, 200, `HTTP ${response.status}`);
    const name = decodeURIComponent(new URL(pdf).pathname.split('/').pop());
    assert.match(await response.text(), new RegExp(`<title>${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), 'the viewer did not answer for this file');
  });
}

for (const id of videos) {
  test(`YouTube video is public and can be embedded: ${id}`, async () => {
    // oEmbed answers 200 for public, embeddable videos; 401 when embedding is turned off; 400/404 when private or removed.
    const watch = `https://www.youtube.com/watch?v=${id}`;
    const response = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`);
    const reasons = { 401: 'embedding turned off by the owner', 403: 'embedding not allowed', 404: 'private or removed', 400: 'private or removed' };
    assert.equal(response.status, 200, `HTTP ${response.status} (${reasons[response.status] || 'unexpected'}) for ${watch}`);
    const { title } = await response.json();
    assert.ok(title, 'no title returned');
  });
}

// The visitor counter's script (GoatCounter), read from the pages like the rest.
const counters = unique([...html.matchAll(/data-goatcounter="[^"]+"\s+async\s+src="([^"]+)"/g)].map((m) => m[1]));

for (const script of counters) {
  test(`visitor counter script loads: ${script}`, async () => {
    const response = await get(script);
    assert.equal(response.status, 200, `HTTP ${response.status}`);
    assert.match(response.headers.get('content-type') || '', /javascript/i, 'not served as a script');
  });
}
