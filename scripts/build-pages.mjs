#!/usr/bin/env node
/**
 * Writes each page's texts into its HTML, in both languages, so a page is complete before any
 * script runs: search engines, link previews and slow phones get the real text at once.
 *
 *   node scripts/build-pages.mjs          (or: npm run build)
 *   node scripts/build-pages.mjs --check  (changes nothing; fails if a page is out of date)
 *
 * The pages at the root (glossary.html, sobre.html…) are the ones you edit, and they are the
 * Portuguese site. For every element marked data-i18n, data-i18n-rich or data-i18n-attr, this
 * script writes the text from i18n/pt_BR.json into the page itself, and writes an English copy
 * of the page under en/, with its English name (js/routes.js), the texts of i18n/en_US.json,
 * its links pointing at English pages and its styles, scripts and images found one folder up.
 * It also writes, on every page: its language, its title and description, its own address
 * (canonical), its twin in the other language (hreflang), a plain list of the site's pages for
 * readers without scripts, the page's scripts at its version (see importMap), and sitemap.xml. On the glossary page it also writes every entry,
 * from A to Z, from data/glossary.json: run it after changing an entry too. On the freefall simulator's page it writes the
 * scene's first picture (the jumper in the box position, data-freefall-scene): run it after changing how the jumper is drawn too.
 *
 * Run it after changing a page or a text file. Running it twice changes nothing more, and a
 * test (tests/build-pages.test.js) fails while a page is out of date. Never edit en/ by hand.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createTranslator } from '../js/i18n.js';
import { parseRich } from '../js/view.js';
import { QUANTITY, parseQuantity, formatQuantity, loadUnits } from '../js/units.js';
import { MENU, LANGUAGES, INSTAGRAM_URL } from '../js/nav.js';
import { SITE, LOCALES, DEFAULT_LOCALE, PAGES, localHref, pagePath, pageUrl, alternateHref, rootPrefix } from '../js/routes.js';
import { validateGlossary, localizeEntry, definitionBlocks } from '../js/data.js';
import { sceneMarkup } from '../js/freefall/view.js';

const ROOT = new URL('../', import.meta.url);
/** The locale of the pages at the root: the ones this script reads. */
const SOURCE_LOCALE = 'pt_BR';
/** The units texts are written in (feet and km/h): what a visitor sees before choosing others. */
const UNITS = loadUnits({ getItem: () => null });

const escapeText = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Elements that never have content or a closing tag. */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ATTR = /\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/y;

/**
 * The tags of a page, in order: {name, close, attrs: [{name, value}], start, end}. Comments and
 * what's inside <script> and <style> are skipped, so text that looks like a tag isn't one.
 */
export function tags(html) {
  const found = [];
  let at = 0;
  while ((at = html.indexOf('<', at)) !== -1) {
    if (html.startsWith('<!--', at)) {
      const end = html.indexOf('-->', at + 4);
      at = end === -1 ? html.length : end + 3;
      continue;
    }
    const head = /<(\/?)([a-zA-Z][\w-]*)/y;
    head.lastIndex = at;
    const m = head.exec(html);
    if (!m) { at += 1; continue; }
    const name = m[2].toLowerCase();
    let i = head.lastIndex;
    const attrs = [];
    for (;;) {
      ATTR.lastIndex = i;
      const a = ATTR.exec(html);
      if (!a) break;
      attrs.push({ name: a[1], value: a[2] ?? a[3] ?? a[4] ?? null });
      i = ATTR.lastIndex;
    }
    const tail = /\s*\/?>/y;
    tail.lastIndex = i;
    if (!tail.exec(html)) { at += 1; continue; }
    const tag = { name, close: m[1] === '/', attrs, start: at, end: tail.lastIndex };
    found.push(tag);
    at = tag.end;
    if (!tag.close && (name === 'script' || name === 'style')) {
      const end = html.toLowerCase().indexOf(`</${name}`, at);
      at = end === -1 ? html.length : end;
    }
  }
  return found;
}

const attrOf = (tag, name) => tag.attrs.find((a) => a.name === name)?.value;

/** Sets an attribute to a text; the tag is only rewritten if something changed (see openTag). */
function setAttr(tag, name, value) {
  const attr = tag.attrs.find((a) => a.name === name);
  if (attr && attr.value !== null && decode(attr.value) === value) return;
  if (attr) attr.value = escapeAttr(value);
  else tag.attrs.push({ name, value: escapeAttr(value) });
  tag.changed = true;
}

/** A tag as the page had it, or written again when an attribute changed (keeping a closing "/>"). */
function openTag(tag, html) {
  const original = html.slice(tag.start, tag.end);
  if (!tag.changed) return original;
  return `<${tag.name}${tag.attrs.map((a) => (a.value === null ? ` ${a.name}` : ` ${a.name}="${a.value}"`)).join('')}${original.endsWith('/>') ? '/>' : '>'}`;
}

/** The few entities attribute values are written with, back to text (so writing them again changes nothing). */
function decode(value) {
  return value.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

/** A text with its altitudes and speeds ({{750 ft|225 m}}) in feet and km/h, as js/view.js writes them. */
function quantitiesHtml(text, t) {
  let html = '';
  let at = 0;
  for (const m of text.matchAll(QUANTITY)) {
    const quantity = parseQuantity(m[1]);
    if (!quantity) continue;
    html += `${escapeText(text.slice(at, m.index))}<span class="qty" data-qty="${escapeAttr(m[1])}">${escapeText(formatQuantity(quantity, UNITS, t))}</span>`;
    at = m.index + m[0].length;
  }
  return html + escapeText(text.slice(at));
}

/** A formatted text (**bold**, *emphasis*, [links](page)) as HTML: what renderRich in js/view.js builds in the page. */
export function richHtml(text, t) {
  return parseRich(text).map(({ type, text: part, href }) => {
    if (type === 'text') return quantitiesHtml(part, t);
    if (type !== 'link') return `<${type}>${quantitiesHtml(part, t)}</${type}>`;
    if (!href.startsWith('https://')) return `<a href="${escapeAttr(localHref(href, t.locale))}">${escapeText(part)}</a>`;
    return `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeText(part)}<span class="sr"> ${escapeText(t('feedback.newTab'))}</span></a>`;
  }).join('');
}

/** The site's pages as a plain list of links, which the menu script replaces (js/nav.js mountSiteMenu). */
function menuHtml(page, t) {
  const other = Object.keys(LOCALES).find((locale) => locale !== t.locale);
  const items = MENU.map(({ key, href }) => `<li><a href="${escapeAttr(localHref(href, t.locale))}">${escapeText(t(`nav.menu.${key}.name`))}</a></li>`);
  items.push(`<li><a href="${escapeAttr(alternateHref(page, t.locale, other))}" lang="${LANGUAGES[other].tag}" hreflang="${LANGUAGES[other].tag}">${escapeText(LANGUAGES[other].name)}</a></li>`);
  return `<ul class="site-menu" id="site-menu" hidden>${items.join('')}</ul>`;
}

/** The letter an entry is listed under: its first letter without accents, or "#" for a digit or sign. */
export function letterOf(term) {
  const first = term.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : '#';
}

/**
 * The glossary from A to Z in one language: links to each letter, then every entry under its
 * letter with what it stands for, its name in the other language when it differs, and its
 * definition. A term links to the entry's address (#term-canopy), which opens its card.
 * @param {{entries: object[]}} glossary data/glossary.json
 */
/** A definition for the A to Z list: plain text, or paragraphs and a numbered list (see definitionBlocks). */
const definitionHtml = (definition) => {
  const blocks = definitionBlocks(definition);
  if (blocks.length === 1 && blocks[0].type === 'p') return escapeText(blocks[0].text);
  return blocks.map((b) => (b.type === 'p' ? `<p>${escapeText(b.text)}</p>` : `<ol>${b.items.map((i) => `<li>${escapeText(i)}</li>`).join('')}</ol>`)).join('');
};

export function glossaryIndexHtml(glossary, t) {
  const others = Object.keys(LOCALES).filter((locale) => locale !== t.locale);
  const collator = new Intl.Collator(LOCALES[t.locale].lang, { sensitivity: 'base', numeric: true });
  const entries = glossary.entries.map((entry) => ({ entry, text: localizeEntry(entry, t.locale, DEFAULT_LOCALE) }))
    .sort((a, b) => collator.compare(a.text.term, b.text.term));
  const groups = new Map();
  for (const item of entries) {
    const letter = letterOf(item.text.term);
    groups.set(letter, [...(groups.get(letter) || []), item]);
  }
  const letters = [...groups.keys()].sort((a, b) => (a === '#') - (b === '#') || a.localeCompare(b));
  const anchor = (letter) => `az-${letter === '#' ? '0' : letter.toLowerCase()}`;
  const nav = `<nav class="az-letters" aria-label="${escapeAttr(t('index.letters'))}">${letters.map((l) => `<a href="#${anchor(l)}">${l}</a>`).join('')}</nav>`;
  const lists = letters.map((letter) => {
    const items = groups.get(letter).map(({ entry, text }) => {
      const names = others.map((locale) => [locale, entry.translations[locale]?.term]).filter(([, term]) => term && collator.compare(term, text.term) !== 0)
        .map(([locale, term]) => ` <span class="az-other" lang="${LOCALES[locale].lang}">${escapeText(term)}</span>`).join('');
      const stands = entry.type === 'acronym' && text.expansion ? ` <span class="az-stands">${escapeText(text.expansion)}</span>` : '';
      return `<div class="az-entry"><dt><a href="#${escapeAttr(encodeURIComponent(entry.id))}">${escapeText(text.term)}</a>${stands}${names}</dt><dd>${definitionHtml(text.definition)}</dd></div>`;
    }).join('\n');
    return `<section class="az-group"><h3 id="${anchor(letter)}">${letter}</h3>\n<dl>\n${items}\n</dl></section>`;
  }).join('\n');
  return `\n${nav}\n${lists}\n`;
}

let glossaryData = null;
/** data/glossary.json, read once and checked. */
function glossary() {
  glossaryData ??= validateGlossary(JSON.parse(readFileSync(new URL('data/glossary.json', ROOT), 'utf8')), Object.keys(LOCALES));
  return glossaryData;
}

/** The address of a style, script, image or link, as a page of this language must write it. */
function localAddress(tag, name, value, locale) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return value;
  if (tag.name === 'a' && name === 'href') {
    const href = localHref(value, locale);
    if (href !== value || value.split('#')[0] === './' || PAGES.includes(value.split('#')[0])) return href;
  }
  return rootPrefix(locale) + value;
}

/**
 * One page in one language.
 * @param {string} html The page at the root (Portuguese, or not yet filled in).
 * @param {string} page Its name ("sobre", "index").
 * @param {Function} t Translator for the language to write.
 */
export function renderPage(html, page, t) {
  const locale = t.locale;
  const all = tags(html);
  const body = all.find((tag) => tag.name === 'body' && !tag.close);
  const titleKey = attrOf(body, 'data-title-key');
  if (!titleKey) throw new Error(`${page}.html: <body> needs data-title-key (the text key of the page's title).`);

  let out = '';
  let at = 0;
  const write = (upTo, text) => { out += html.slice(at, upTo) + text; };
  for (let i = 0; i < all.length; i += 1) {
    const tag = all[i];
    if (tag.close) continue;
    // Addresses, for pages that live in a folder.
    for (const name of ['href', 'src', 'data-src', 'data-pdf-latest']) {
      const value = attrOf(tag, name);
      if (value !== undefined && value !== null && !(tag.name === 'link' && /canonical|alternate/.test(attrOf(tag, 'rel') || ''))) setAttr(tag, name, localAddress(tag, name, decode(value), locale));
    }
    if (tag.name === 'html') {
      setAttr(tag, 'lang', LOCALES[locale].lang);
      setAttr(tag, 'data-page', page);
      setAttr(tag, 'data-alternate', alternateHref(page, locale, Object.keys(LOCALES).find((l) => l !== locale)));
    }
    if (tag.name === 'link' && attrOf(tag, 'rel') === 'canonical') setAttr(tag, 'href', pageUrl(page, locale));
    for (const pair of (attrOf(tag, 'data-i18n-attr') || '').split(';')) {
      const [name, key] = pair.split(':').map((p) => p.trim());
      if (name && key) setAttr(tag, name, t(key));
    }

    const plain = attrOf(tag, 'data-i18n');
    const rich = attrOf(tag, 'data-i18n-rich');
    const menu = attrOf(tag, 'data-site-nav') !== undefined;
    const index = attrOf(tag, 'data-glossary-index') !== undefined;
    // The freefall simulator's scene as it is before anything moves, which its script then replaces (js/freefall/view.js).
    const scene = attrOf(tag, 'data-freefall-scene') !== undefined;
    // The page's own <title>, in its head (a drawing's <title> is a text like any other).
    const title = tag.name === 'title' && tag.start < body.start;
    if ((plain || rich || menu || index || scene || title) && !VOID.has(tag.name)) {
      // Everything up to this element's own closing tag is replaced.
      let depth = 1;
      let j = i;
      while (depth > 0) {
        j += 1;
        if (j >= all.length) throw new Error(`${page}.html: <${tag.name}> opened at character ${tag.start} is never closed.`);
        if (all[j].name === tag.name) depth += all[j].close ? -1 : 1;
      }
      const inner = plain ? escapeText(t(plain)) : rich ? richHtml(t(rich), t) : menu ? menuHtml(page, t) : index ? glossaryIndexHtml(glossary(), t) : scene ? sceneMarkup(t) : escapeText(pageTitle(page, t));
      write(tag.start, openTag(tag, html) + inner);
      at = all[j].start;
      i = j;
    } else {
      write(tag.start, openTag(tag, html));
      at = tag.end;
    }
  }
  out += html.slice(at);

  // The page's twins, right after its own address. Written afresh each time.
  const twins = [...Object.keys(LOCALES).map((l) => [LOCALES[l].hreflang, pageUrl(page, l)]), ['x-default', pageUrl(page, DEFAULT_LOCALE)]]
    .map(([lang, href]) => `  <link rel="alternate" hreflang="${lang}" href="${href}">\n`).join('');
  out = out.replace(/^[ \t]*<link rel="alternate" hreflang="[^"]*" href="[^"]*">\n/gm, '');
  if (!/<link rel="canonical" href="[^"]*">\n/.test(out)) throw new Error(`${page}.html: needs a <link rel="canonical"> on its own line.`);
  // Then what link previews (WhatsApp, Instagram…) and search engines read. Written afresh each time.
  out = out.replace(/^[ \t]*<meta (?:property="og:|name="twitter:)[^>]*>\n/gm, '').replace(/^[ \t]*<script type="application\/ld\+json">.*<\/script>\n/gm, '');
  out = out.replace(/(<link rel="canonical" href="[^"]*">\n)/, `$1${twins}${previewTags(page, t)}  <script type="application/ld+json">${JSON.stringify(structuredData(page, t)).replace(/</g, '\\u003c')}</script>\n`);

  // The import map, right before the page's main script (it must come before any module). Written afresh each time.
  out = out.replace(/^[ \t]*<script type="importmap">.*<\/script>\n/gm, '');
  const main = out.match(/^([ \t]*)<script type="module" src="[^"]*\?v=([^"]+)"><\/script>\n/m);
  if (!main) throw new Error(`${page}.html: its main script needs a version, on its own line: <script type="module" src="js/….js?v=…"></script>`);
  return out.replace(main[0], `${main[1]}${importMap(main[2], locale)}\n${main[0]}`);
}

/** The title in the browser tab and in search results: the page's own, then the site's name (the welcome page already has it). */
export function pageTitle(page, t) {
  return t(`seo.${page}.title`) + (page === 'index' ? '' : t('seo.suffix'));
}

/** The picture of a page in link previews (drawn by scripts/draw-share.mjs): its address and size. */
export function shareImage(page, locale) {
  return { url: `${SITE}images/share/${page}-${LOCALES[locale].hreflang}.jpg`, width: 1200, height: 630 };
}

/**
 * The tags link previews are made from (Open Graph, read by WhatsApp, Instagram, Facebook,
 * LinkedIn, iMessage…; X reads its own "twitter:card" and falls back to these for the rest).
 */
export function previewTags(page, t) {
  const locale = t.locale;
  const image = shareImage(page, locale);
  const title = t(`seo.${page}.title`);
  const list = [
    ['property', 'og:type', GUIDES.includes(page) ? 'article' : 'website'],
    ['property', 'og:site_name', t('seo.siteName')],
    ['property', 'og:title', title],
    ['property', 'og:description', t(`seo.${page}.description`)],
    ['property', 'og:url', pageUrl(page, locale)],
    ['property', 'og:locale', locale],
    ...Object.keys(LOCALES).filter((l) => l !== locale).map((l) => ['property', 'og:locale:alternate', l]),
    ['property', 'og:image', image.url],
    ['property', 'og:image:type', 'image/jpeg'],
    ['property', 'og:image:width', String(image.width)],
    ['property', 'og:image:height', String(image.height)],
    ['property', 'og:image:alt', pageTitle(page, t)],
    ['name', 'twitter:card', 'summary_large_image'],
  ];
  return list.map(([kind, name, content]) => `  <meta ${kind}="${name}" content="${escapeAttr(content)}">\n`).join('');
}

/**
 * The guides: pages that are an article to read (the others are tools, lists or documents),
 * with the day each was published and, once it changes, the day it was last updated.
 * The same days are written in the guide's own line under its opening paragraph (the texts
 * "byline.<page>" in i18n/): change both together. A test compares them.
 */
export const GUIDE_DATES = Object.freeze({
  traveling: { published: '2026-11-04' },
  'tres-argolas': { published: '2026-12-06' },
  aad: { published: '2026-12-11' },
  'rsl-skyhook': { published: '2026-12-12' },
});
export const GUIDES = Object.freeze(Object.keys(GUIDE_DATES));
/** Who writes and reviews the site's content, as the guides say. */
export const AUTHOR = 'Augusto Ferreira';

/**
 * What the page is, said in the vocabulary search engines read (schema.org, as JSON-LD):
 * the site and who publishes it, the page, where it sits in the site (breadcrumbs: what Google
 * shows in place of the address), and for a guide, the article.
 * Only what the page itself shows: a guide's author and dates are the ones in its own line.
 */
export function structuredData(page, t) {
  const locale = t.locale;
  const url = pageUrl(page, locale);
  const title = t(`seo.${page}.title`);
  const description = t(`seo.${page}.description`);
  const image = shareImage(page, locale);
  const langs = Object.values(LOCALES).map((l) => l.lang);
  const site = { '@type': 'WebSite', '@id': `${SITE}#site`, url: SITE, name: t('seo.siteName'), alternateName: 'Quase Paraquedista', inLanguage: langs, publisher: { '@id': `${SITE}#us` } };
  const us = { '@type': 'Organization', '@id': `${SITE}#us`, name: t('seo.siteName'), url: SITE, logo: `${SITE}favicon-192.png`, sameAs: [INSTAGRAM_URL] };
  const type = page === 'sobre' ? 'AboutPage' : page === 'materiais-instrucao' ? 'CollectionPage' : 'WebPage';
  const webPage = { '@type': type, '@id': url, url, name: title, description, inLanguage: LOCALES[locale].lang, isPartOf: { '@id': `${SITE}#site` }, primaryImageOfPage: { '@type': 'ImageObject', url: image.url, width: image.width, height: image.height } };
  const graph = [site, us, webPage];
  if (page !== 'index') {
    const section = MENU.find((item) => item.pages?.includes(page));
    const trail = [['index', t('nav.menu.home.name')], ...(section ? [[section.href, t(`nav.menu.${section.key}.name`)]] : []), [page, title]];
    webPage.breadcrumb = { '@id': `${url}#trail` };
    graph.push({ '@type': 'BreadcrumbList', '@id': `${url}#trail`, itemListElement: trail.map(([p, name], i) => ({ '@type': 'ListItem', position: i + 1, name, item: pageUrl(p, locale) })) });
  }
  if (GUIDES.includes(page)) {
    graph.push({ '@type': 'Article', '@id': `${url}#article`, headline: title, description, image: [image.url], inLanguage: LOCALES[locale].lang, mainEntityOfPage: { '@id': url }, datePublished: GUIDE_DATES[page].published, dateModified: GUIDE_DATES[page].updated ?? GUIDE_DATES[page].published, author: { '@type': 'Person', name: AUTHOR, url: pageUrl('sobre', locale) }, publisher: { '@id': `${SITE}#us` } });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

let moduleList = null;
/** Every script the pages' own scripts can import: all of js/ but the pinned libraries and the plain early script. */
export function modules() {
  moduleList ??= readdirSync(new URL('js/', ROOT), { recursive: true }).map((f) => String(f).replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.js') && !f.startsWith('vendor/') && f !== 'page-lang.js').sort();
  return moduleList;
}

/**
 * The page's import map: every script, at the page's version (js/nav.js → js/nav.js?v=…).
 *
 * A page names its main script with a version, but that script imports others by plain name,
 * and browsers keep each file for up to 10 minutes. Without this, a visitor who was on the site
 * just before an update could run a new script with an old one it imports, kept from before:
 * if their exports no longer match, the page's whole script stops (seen on 2026-12-13, when
 * the tools stopped loading for returning visitors). With it, a page loads all of its scripts
 * at its own version, so they always belong together. Browsers without import maps ignore it.
 */
export function importMap(version, locale) {
  const root = rootPrefix(locale) || './';
  return `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(modules().map((f) => [`${root}js/${f}`, `${root}js/${f}?v=${version}`])) })}</script>`;
}

/** sitemap.xml: every page in every language, each naming its twins. */
/** Where the day each page last changed is kept (see pageDates). */
const DATES_FILE = 'data/page-dates.json';

/**
 * The day each page last changed, for the sitemap, so search engines know what to read again.
 * A page's mark is made from what it shows in every language: not its version numbers, and not its
 * list of the site's scripts (the import map is the same on every page and grows whenever any page
 * gets a new script, which is no change to the others). While the mark is the one kept in
 * data/page-dates.json, so is the day. When it differs, the day becomes `today`; with no `today`
 * (when only checking), the old day stays and the new mark alone shows that the file is out of date.
 * @param {Map<string, string[]>} shown Page → its HTML in each language.
 */
export function pageDates(shown, kept, today = null) {
  const shownOnly = (html) => html.replace(/<script type="importmap">.*?<\/script>/gs, '').replace(/\?v=[\w.-]+/g, '');
  return Object.fromEntries([...shown].map(([page, htmls]) => {
    const mark = createHash('sha256').update(shownOnly(htmls.join('\n'))).digest('hex').slice(0, 16);
    return [page, kept[page]?.mark === mark ? kept[page] : { mark, changed: today ?? kept[page]?.changed ?? null }];
  }));
}

/**
 * The page for an address that doesn't exist (GitHub Pages serves 404.html for those, whatever
 * the folder: so every address in it starts at the site's root). Both languages on one page,
 * the one of the address first.
 */
export function notFoundPage(translators, version) {
  const block = (locale) => {
    const t = translators[locale];
    const links = MENU.map(({ key, href }) => `<li><a href="/${pagePath(href === './' ? 'index' : href, locale)}">${escapeText(t(`nav.menu.${key}.name`))}</a></li>`).join('');
    return `    <section lang="${LOCALES[locale].lang}" data-lang="${LOCALES[locale].folder}">\n      <h1 class="page-title">${escapeText(t('notFound.title'))}</h1>\n      <p class="intro">${escapeText(t('notFound.text'))}</p>\n      <ul class="more-links">${links}</ul>\n    </section>\n`;
  };
  const first = translators[SOURCE_LOCALE];
  return `<!DOCTYPE html>
<html lang="${LOCALES[SOURCE_LOCALE].lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex">
  <title>${escapeText(first('notFound.title'))} / ${escapeText(translators[DEFAULT_LOCALE]('notFound.title'))} | ${escapeText(first('seo.siteName'))}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-192.png" type="image/png" sizes="192x192">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <!-- The fonts' list is fetched without holding up the page: text shows at once in a system font, then in ours. -->
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,700..900&family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap" media="print" onload="this.media='all'">
  <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,700..900&family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap"></noscript>
  <link rel="stylesheet" href="/css/styles.css?v=${version}">
</head>
<body>
  <!-- Written by scripts/build-pages.mjs (notFoundPage): don't edit by hand. -->
  <main class="not-found">
    <p class="not-found-site"><a href="/">${escapeText(first('seo.siteName'))}</a></p>
${Object.keys(LOCALES).map(block).join('')}  </main>
  <script>
    // An address under a language's folder: that language first, and alone in the tab's title.
    for (const section of document.querySelectorAll('section[data-lang]')) {
      if (section.dataset.lang && location.pathname.startsWith('/' + section.dataset.lang)) {
        section.parentNode.insertBefore(section, section.parentNode.querySelector('section'));
        document.documentElement.lang = section.lang;
      }
    }
  </script>
</body>
</html>
`;
}

export function sitemap(dates = {}) {
  const urls = PAGES.flatMap((page) => Object.keys(LOCALES).map((locale) => {
    const twins = [...Object.keys(LOCALES).map((l) => [LOCALES[l].hreflang, pageUrl(page, l)]), ['x-default', pageUrl(page, DEFAULT_LOCALE)]]
      .map(([lang, href]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>\n`).join('');
    const changed = dates[page]?.changed ? `    <lastmod>${dates[page].changed}</lastmod>\n` : '';
    return `  <url>\n    <loc>${pageUrl(page, locale)}</loc>\n${changed}${twins}  </url>\n`;
  }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('')}</urlset>\n`;
}

/** Every file this script writes: path from the site's root → content. */
export function build(read = (path) => readFileSync(new URL(path, ROOT), 'utf8'), today = null) {
  const files = new Map();
  const shown = new Map();
  const translators = Object.fromEntries(Object.keys(LOCALES).map((locale) => [locale, createTranslator(JSON.parse(read(`i18n/${locale}.json`)), locale)]));
  for (const page of PAGES) {
    const source = read(`${page}.html`);
    for (const locale of Object.keys(LOCALES)) {
      const html = renderPage(source, page, translators[locale]);
      files.set(`${pagePath(page, locale) || 'index'}${pagePath(page, locale).endsWith('/') ? 'index' : ''}.html`, html);
      shown.set(page, [...(shown.get(page) ?? []), html]);
    }
  }
  let kept = {};
  try { kept = JSON.parse(read(DATES_FILE)); } catch { /* no days kept yet */ }
  const dates = pageDates(shown, kept, today);
  files.set(DATES_FILE, `${JSON.stringify(dates, null, 2)}\n`);
  files.set('sitemap.xml', sitemap(dates));
  files.set('404.html', notFoundPage(translators, files.get('index.html').match(/css\/styles\.css\?v=([^"]+)"/)[1]));
  return files;
}

/** Pages under a language folder that this script no longer writes (a page renamed or removed). */
export function strays(files) {
  return Object.values(LOCALES).filter((l) => l.folder && existsSync(new URL(l.folder, ROOT)))
    .flatMap((l) => readdirSync(new URL(l.folder, ROOT)).filter((f) => f.endsWith('.html')).map((f) => l.folder + f))
    .filter((path) => !files.has(path));
}

/** The files that differ from what this script would write, and the pages it would remove. */
export function outOfDate(files = build()) {
  const stale = [...files].filter(([path, content]) => {
    const url = new URL(path, ROOT);
    return !existsSync(url) || readFileSync(url, 'utf8') !== content;
  }).map(([path]) => path);
  return { files, stale, extra: strays(files) };
}

/** Write what is out of date. The scripts that draw into a page (scripts/draw-*.mjs) call this too. */
export function writeAll() {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const { files, stale, extra } = outOfDate(build(undefined, today));
  for (const path of stale) {
    mkdirSync(new URL('./', new URL(path, ROOT)), { recursive: true });
    writeFileSync(new URL(path, ROOT), files.get(path));
  }
  for (const path of extra) rmSync(new URL(path, ROOT));
  return { files, stale, extra };
}

/** A page at the root with its Portuguese texts written in: what the file itself must hold. */
export function fillSource(html, page) {
  return renderPage(html, page, createTranslator(JSON.parse(readFileSync(new URL(`i18n/${SOURCE_LOCALE}.json`, ROOT), 'utf8')), SOURCE_LOCALE));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const { files, stale, extra } = outOfDate();
    if (stale.length || extra.length) {
      console.error(`Out of date: ${[...stale, ...extra].join(', ')}\nRun: npm run build`);
      process.exit(1);
    }
    console.log(`All ${files.size} files are up to date.`);
  } else {
    const { files, stale, extra } = writeAll();
    console.log(stale.length || extra.length ? `Wrote ${stale.join(', ') || 'nothing'}${extra.length ? `; removed ${extra.join(', ')}` : ''}` : `Nothing to do: all ${files.size} files are up to date.`);
  }
}
