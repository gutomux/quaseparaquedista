/**
 * Draws the picture each page shows in link previews (WhatsApp, Instagram, iMessage…):
 * images/share/<page>-<pt|en>.jpg, 1200 × 630, the site's poster beside the page's title.
 *
 *   node scripts/draw-share.mjs            draw every picture
 *   node scripts/draw-share.mjs aad sobre  draw only these pages
 *
 * Run it after changing a page's title (seo.<page>.title in i18n/) or adding a page. A test
 * fails while a picture is missing. It needs Google Chrome (to draw) and macOS's "sips" (to
 * save as JPEG); set CHROME to the browser's path if it is somewhere else.
 */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createTranslator } from '../js/i18n.js';
import { SITE, LOCALES, PAGES } from '../js/routes.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const POSTER = pathToFileURL(path.join(ROOT, 'images/hero/quaseParaquedista.jpeg')).href;
const escapeText = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A title in two parts: "DAA (CYPRES, Vigil, M2): como funciona" → the big line and the small one. */
export function parts(page, title) {
  const [first, ...rest] = title.split(': ');
  // The welcome page's first part is the site's name, which the poster already says.
  return page === 'index' ? { big: rest.join(': ') || first, small: '' } : { big: first, small: rest.join(': ') };
}

/** The card as a page for the browser to photograph. The colors are the poster's. */
export function cardHtml(page, title) {
  const { big, small } = parts(page, title);
  const size = big.length > 34 ? 76 : big.length > 24 ? 92 : big.length > 14 ? 108 : 132;
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..900&display=block">
<style>
  html,body{margin:0}
  body{width:1200px;height:630px;overflow:hidden;background:#F1EBDE;display:flex;font-family:"Archivo","Arial Narrow",sans-serif}
  .poster{flex:none;width:470px;height:630px;background:url("${POSTER}") center/cover;-webkit-mask-image:linear-gradient(90deg,#000 96%,transparent)}
  .text{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;padding:44px 56px 44px 28px}
  .big{font-stretch:68%;font-weight:900;font-size:${size}px;line-height:.92;letter-spacing:-.005em;text-transform:uppercase;color:#D9421C;margin:0;text-wrap:balance;overflow-wrap:break-word}
  .small{font-stretch:88%;font-weight:700;font-size:44px;line-height:1.08;color:#2A2FA6;margin:22px 0 0;text-wrap:balance}
  .site{font-stretch:100%;font-weight:700;font-size:25px;letter-spacing:.04em;color:#2A2FA6;margin:34px 0 0;padding-top:20px;border-top:5px solid #D9421C;align-self:flex-start}
</style></head><body>
<div class="poster"></div>
<div class="text"><p class="big">${escapeText(big)}</p>${small ? `<p class="small">${escapeText(small)}</p>` : ''}<p class="site">${new URL(SITE).host}</p></div>
</body></html>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2);
  const work = mkdtempSync(path.join(tmpdir(), 'share-'));
  mkdirSync(path.join(ROOT, 'images/share'), { recursive: true });
  for (const locale of Object.keys(LOCALES)) {
    const t = createTranslator(JSON.parse(readFileSync(path.join(ROOT, `i18n/${locale}.json`), 'utf8')), locale);
    for (const page of PAGES.filter((p) => !only.length || only.includes(p))) {
      const html = path.join(work, 'card.html');
      const png = path.join(work, 'card.png');
      const jpg = path.join(ROOT, `images/share/${page}-${LOCALES[locale].hreflang}.jpg`);
      writeFileSync(html, cardHtml(page, t(`seo.${page}.title`)));
      execFileSync(CHROME, ['--headless=new', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630', '--virtual-time-budget=8000', `--user-data-dir=${path.join(work, 'profile')}`, `--screenshot=${png}`, pathToFileURL(html).href], { stdio: 'ignore' });
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', png, '--out', jpg], { stdio: 'ignore' });
      console.log(`images/share/${path.basename(jpg)}`);
    }
  }
  rmSync(work, { recursive: true, force: true });
}
