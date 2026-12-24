import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { tags, richHtml, renderPage, build, outOfDate, glossaryIndexHtml, letterOf, modules, pageTitle, shareImage, GUIDES, GUIDE_DATES, AUTHOR, pageDates, sitemap, notFoundPage } from '../scripts/build-pages.mjs';
import { createTranslator } from '../js/i18n.js';
import { SITE, LOCALES, PAGES, ENGLISH_NAMES, localHref, pagePath, pageUrl, pageOfSlug, alternateHref, localeOfLang } from '../js/routes.js';
import { MENU } from '../js/nav.js';
import { sceneMarkup } from '../js/freefall/view.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const t = (locale) => createTranslator(JSON.parse(read(`i18n/${locale}.json`)), locale);
const SAMPLE = `<!DOCTYPE html>
<html lang="en-US">
<head>
  <meta name="description" content="" data-i18n-attr="content: about.meta.description">
  <title>old</title>
  <link rel="icon" href="favicon.svg">
  <link rel="canonical" href="https://quaseparaquedista.com.br/sobre">
  <link rel="stylesheet" href="css/styles.css?v=1">
  <script type="module" src="js/page.js?v=1"></script>
</head>
<body data-title-key="about.meta.title">
  <!-- <p data-i18n="about.intro"> in a comment is left alone -->
  <nav class="site-nav" data-site-nav></nav>
  <h1 data-i18n="about.heading">stale text</h1>
  <p data-i18n-rich="travel.summary.1"></p>
  <a href="glossary#term-canopy">x</a> <a href="./">home</a> <a href="#top">top</a> <a href="https://example.org/">out</a>
  <img src="images/a.jpg" alt="" data-i18n-attr="alt: about.photoAlt">
  <svg viewBox="0 0 1 1"><title data-i18n="about.heading"></title><path d="M0 0"/></svg>
</body>
</html>
`;

test('pages: every page has an English name, and names lead back to their page', () => {
  for (const page of PAGES) {
    assert.match(ENGLISH_NAMES[page], page === 'index' ? /^$/ : /^[a-z0-9]+(-[a-z0-9]+)*$/, page);
    for (const locale of Object.keys(LOCALES)) assert.equal(pageOfSlug(pagePath(page, locale).replace(LOCALES[locale].folder, ''), locale), page);
  }
  assert.equal(new Set(Object.values(ENGLISH_NAMES)).size, PAGES.length, 'no two pages share an English name');
  for (const { href, pages = [] } of MENU) for (const page of [href === './' ? 'index' : href, ...pages]) assert.ok(PAGES.includes(page), `${page} is in the menu, so it needs a name in js/routes.js`);
  assert.equal(localeOfLang('pt-BR'), 'pt_BR');
  assert.equal(localeOfLang('fr'), null);
});

test('links: written for the page\'s language, keeping the place they point at', () => {
  assert.equal(localHref('sobre', 'pt_BR'), 'sobre');
  assert.equal(localHref('sobre', 'en_US'), 'about');
  assert.equal(localHref('apostila-aff#page=37', 'en_US'), 'aff-handbook#page=37');
  assert.equal(localHref('./', 'en_US'), './');
  assert.equal(localHref('#diferenca', 'en_US'), '#diferenca', 'a place on the same page');
  assert.equal(localHref('https://uspa.org/', 'en_US'), 'https://uspa.org/');
  // From a page to its twin, and back.
  assert.equal(alternateHref('sobre', 'pt_BR', 'en_US'), 'en/about');
  assert.equal(alternateHref('sobre', 'en_US', 'pt_BR'), '../sobre');
  assert.equal(alternateHref('index', 'pt_BR', 'en_US'), 'en/');
  assert.equal(alternateHref('index', 'en_US', 'pt_BR'), '../');
  assert.equal(alternateHref('sobre', 'pt_BR', 'pt_BR'), 'sobre');
});

test('page builder: reads tags, skipping comments and scripts', () => {
  const found = tags('<!-- <b> --><p class="a" hidden>x</p><script>if (a<b) "<i>"</script><br/>');
  assert.deepEqual(found.map((tag) => (tag.close ? '/' : '') + tag.name), ['p', '/p', 'script', '/script', 'br']);
  assert.deepEqual(found[0].attrs, [{ name: 'class', value: 'a' }, { name: 'hidden', value: null }]);
});

test('page builder: the Portuguese page gets its texts, language, title, address and twins', () => {
  const pt = renderPage(SAMPLE, 'sobre', t('pt_BR'));
  assert.match(pt, /<html lang="pt-BR" data-page="sobre" data-alternate="en\/about">/);
  assert.match(pt, /<title>Sobre nós \| QuaseParaquedista<\/title>/);
  assert.match(pt, /<meta name="description" content="Quem faz o QuaseParaquedista[^"]+" data-i18n-attr=/);
  assert.match(pt, /<h1 data-i18n="about\.heading">Sobre nós<\/h1>/, 'old text is replaced');
  assert.match(pt, /<title data-i18n="about\.heading">Sobre nós<\/title><path d="M0 0"\/>/, 'a drawing\'s title is a text; untouched tags keep their "/>"');
  assert.match(pt, /<!-- <p data-i18n="about\.intro"> in a comment is left alone -->/);
  assert.match(pt, /<link rel="canonical" href="https:\/\/quaseparaquedista\.com\.br\/sobre">\n {2}<link rel="alternate" hreflang="pt" href="https:\/\/quaseparaquedista\.com\.br\/sobre">\n {2}<link rel="alternate" hreflang="en" href="https:\/\/quaseparaquedista\.com\.br\/en\/about">\n {2}<link rel="alternate" hreflang="x-default" href="https:\/\/quaseparaquedista\.com\.br\/en\/about">\n/);
  assert.match(pt, /<nav class="site-nav" data-site-nav><ul class="site-menu" id="site-menu" hidden><li><a href="\.\/">Início<\/a><\/li>.*<li><a href="en\/about" lang="en-US" hreflang="en-US">English<\/a><\/li><\/ul><\/nav>/);
  assert.match(pt, /href="css\/styles\.css\?v=1"/, 'addresses at the root stay as they are');
  // Writing it again changes nothing.
  assert.equal(renderPage(pt, 'sobre', t('pt_BR')), pt);
});

test('page builder: the English page gets English texts, English links and its files one folder up', () => {
  const en = renderPage(renderPage(SAMPLE, 'sobre', t('pt_BR')), 'sobre', t('en_US'));
  assert.match(en, /<html lang="en-US" data-page="sobre" data-alternate="\.\.\/sobre">/);
  assert.match(en, /<title>About us \| QuaseParaquedista<\/title>/);
  assert.match(en, /<h1 data-i18n="about\.heading">About us<\/h1>/);
  assert.match(en, /<link rel="canonical" href="https:\/\/quaseparaquedista\.com\.br\/en\/about">/);
  assert.match(en, /<link rel="icon" href="\.\.\/favicon\.svg">/);
  assert.match(en, /<link rel="stylesheet" href="\.\.\/css\/styles\.css\?v=1">/);
  assert.match(en, /<script type="module" src="\.\.\/js\/page\.js\?v=1">/);
  assert.match(en, /<img src="\.\.\/images\/a\.jpg" alt="Augusto and Kethlyn[^"]+"/);
  assert.match(en, /<a href="glossary#term-canopy">x<\/a> <a href="\.\/">home<\/a> <a href="#top">top<\/a> <a href="https:\/\/example\.org\/">out<\/a>/);
  assert.match(en, /<li><a href="about">About us<\/a><\/li><li><a href="\.\.\/sobre" lang="pt-BR" hreflang="pt-BR">Português<\/a><\/li>/);
  assert.equal((en.match(/rel="alternate"/g) || []).length, 3, 'twins are written once');
});

test('page builder: formatted texts become the same HTML the page script builds', () => {
  const fake = Object.assign((key) => ({ 'feedback.newTab': '(new tab)', 'meta.lang': 'en-US', 'units.ft': 'ft' }[key] ?? key), { locale: 'en_US' });
  assert.equal(richHtml('a **b** *c* <d> & e', fake), 'a <strong>b</strong> <em>c</em> &lt;d&gt; &amp; e');
  assert.equal(richHtml('[x](sobre) [y](#here) [z](https://a.org/?a=1&b=2)', fake), '<a href="about">x</a> <a href="#here">y</a> <a href="https://a.org/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">z<span class="sr"> (new tab)</span></a>');
  assert.match(richHtml('at {{750 ft|225 m}}', fake), /^at <span class="qty" data-qty="750 ft\|225 m">750 ft<\/span>$/);
});

test('pages are up to date: each holds its texts, and has its English copy (run "npm run build")', () => {
  const { stale, extra } = outOfDate();
  assert.deepEqual(stale, [], 'out of date: run "npm run build"');
  assert.deepEqual(extra, [], 'pages under en/ that no page writes: run "npm run build"');
});

test('built pages: no text is left empty, and no English page points at a Portuguese one', () => {
  for (const [path, html] of build()) {
    if (!path.endsWith('.html') || path === '404.html') continue;
    const all = tags(html);
    all.forEach((tag, i) => {
      const key = tag.attrs.find((a) => a.name === 'data-i18n' || a.name === 'data-i18n-rich');
      if (!key || tag.close) return;
      assert.ok(html.slice(tag.end, all[i + 1].start).trim() || all[i + 1].name !== tag.name, `${path}: ${key.value} has its text`);
    });
    if (!path.startsWith('en/')) continue;
    for (const tag of all.filter((x) => x.name === 'a' && !x.close)) {
      const href = tag.attrs.find((a) => a.name === 'href')?.value ?? '';
      const name = href.split('#')[0];
      if (/^(https?:|#|$)/.test(href) || name === './') continue;
      // The one link out of en/ is the language link to the page's twin.
      if (name.startsWith('../')) { assert.ok(tag.attrs.some((a) => a.name === 'hreflang'), `${path}: ${href}`); continue; }
      assert.ok(Object.values(ENGLISH_NAMES).includes(name), `${path}: "${href}" is an English page`);
    }
  }
});

test('glossary A to Z: every entry is in the page, under its letter, in each language', () => {
  assert.equal(letterOf('Área de pouso'), 'A', 'accents don\'t make a letter of their own');
  assert.equal(letterOf('3-ring'), '#');
  const glossary = JSON.parse(read('data/glossary.json'));
  for (const [locale, file] of [['pt_BR', 'glossary.html'], ['en_US', 'en/glossary.html']]) {
    const html = read(file);
    const list = glossaryIndexHtml(glossary, t(locale));
    assert.ok(html.includes(`<div data-glossary-index>${list}</div>`), `${file} holds the list (run "npm run build")`);
    const linked = [...list.matchAll(/<dt><a href="#([^"]+)">([^<]+)<\/a>/g)].map((m) => [decodeURIComponent(m[1]), m[2]]);
    assert.deepEqual(linked.map(([id]) => id).sort(), glossary.entries.map((e) => e.id).sort(), `${locale}: every entry once, linked by its address`);
    for (const [id, term] of linked) assert.equal(term.replace(/&amp;/g, '&'), glossary.entries.find((e) => e.id === id).translations[locale].term, id);
    // Each letter link has its heading, and each heading's entries start with that letter, in order.
    const letters = [...list.matchAll(/<a href="#(az-[a-z0])">/g)].map((m) => m[1]);
    assert.deepEqual([...list.matchAll(/<h3 id="(az-[a-z0])">/g)].map((m) => m[1]), letters);
    assert.deepEqual(letters, [...letters].sort((a, b) => (a === 'az-0') - (b === 'az-0') || a.localeCompare(b)));
    for (const group of list.split('<section class="az-group">').slice(1)) {
      const letter = group.match(/<h3 id="az-[a-z0]">(.)<\/h3>/)[1];
      for (const [, term] of group.matchAll(/<dt><a href="[^"]+">([^<]+)<\/a>/g)) assert.equal(letterOf(term), letter, term);
    }
  }
  // The other language's name is there when it differs (a Portuguese reader finds "Canopy" under Velame).
  assert.match(read('glossary.html'), /<a href="#term-canopy">Velame<\/a> <span class="az-other" lang="en-US">Canopy<\/span>/);
});

test('every page loads all of its scripts at its own version (the import map), so they always belong together', () => {
  assert.ok(modules().includes('nav.js') && modules().includes('navigation/main.js'), 'scripts in folders too');
  assert.ok(!modules().some((f) => f.startsWith('vendor/') || f === 'page-lang.js'), 'not the pinned libraries, nor the plain early script');
  const versions = new Set();
  for (const [file, html] of build()) {
    if (!file.endsWith('.html') || file === '404.html') continue;
    const root = file.startsWith('en/') ? '../' : './';
    const main = html.match(/<script type="module" src="[^"]*\?v=([^"]+)"><\/script>/);
    const map = html.match(/<script type="importmap">(.*)<\/script>/);
    assert.ok(main && map, `${file} has its main script and its import map`);
    assert.ok(html.indexOf(map[0]) < html.indexOf(main[0]), `${file}: the map comes before the script it serves`);
    assert.deepEqual(JSON.parse(map[1]).imports, Object.fromEntries(modules().map((f) => [`${root}js/${f}`, `${root}js/${f}?v=${main[1]}`])), file);
    // Styles and the early script carry the same version as the scripts.
    for (const [, v] of html.matchAll(/(?:href|src)="(?!https?:)[^"]*\.(?:css|js)\?v=([^"]+)"/g)) assert.equal(v, main[1], `${file}: one version per page`);
    versions.add(main[1]);
  }
  assert.equal(versions.size, 1, 'every page is at the same version');
});

/** Every built page: [page, locale, html]. */
function builtPages() {
  const files = build();
  return PAGES.flatMap((page) => Object.keys(LOCALES).map((locale) => {
    const path = pagePath(page, locale);
    return [page, locale, files.get(`${path || 'index'}${path.endsWith('/') ? 'index' : ''}.html`)];
  }));
}
const unescape = (text) => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const metaOf = (html, kind, name) => { const m = html.match(new RegExp(`<meta ${kind}="${name}" content="([^"]*)"`)); return m ? unescape(m[1]) : null; };

test('search results: every page has its own title and description, short enough to be shown whole', () => {
  for (const locale of Object.keys(LOCALES)) {
    const titles = new Map();
    const descriptions = new Map();
    for (const [page, l, html] of builtPages().filter(([, l]) => l === locale)) {
      const where = `${page} (${l})`;
      const title = unescape(html.match(/<title>([^<]*)<\/title>/)[1]);
      const description = metaOf(html, 'name', 'description');
      assert.equal(title, pageTitle(page, t(locale)), where);
      // Google cuts titles at about 60 characters and descriptions at about 160.
      assert.ok(title.length <= 62, `${where}: the title has ${title.length} characters: ${title}`);
      assert.ok(page === 'index' ? title.startsWith('QuaseParaquedista') : title.endsWith(' | QuaseParaquedista'), `${where}: the title names the site`);
      assert.ok(description.length >= 50 && description.length <= 160, `${where}: the description has ${description.length} characters`);
      assert.ok(!titles.has(title), `${where} has the same title as ${titles.get(title)}`);
      assert.ok(!descriptions.has(description), `${where} has the same description as ${descriptions.get(description)}`);
      titles.set(title, page);
      descriptions.set(description, page);
    }
  }
  assert.doesNotMatch(read('js/view.js'), /\.title\s*=\s*t\(/, 'the scripts leave the title written in the page alone');
});

test('link previews: every page says its title, description, address and picture, and the picture exists', () => {
  for (const [page, locale, html] of builtPages()) {
    const where = `${page} (${locale})`;
    const image = shareImage(page, locale);
    assert.equal(metaOf(html, 'property', 'og:title'), t(locale)(`seo.${page}.title`), where);
    assert.equal(metaOf(html, 'property', 'og:description'), metaOf(html, 'name', 'description'), where);
    assert.equal(metaOf(html, 'property', 'og:url'), pageUrl(page, locale), where);
    assert.equal(metaOf(html, 'property', 'og:url'), html.match(/<link rel="canonical" href="([^"]*)"/)[1], where);
    assert.equal(metaOf(html, 'property', 'og:locale'), locale, where);
    assert.equal(metaOf(html, 'property', 'og:site_name'), 'QuaseParaquedista', where);
    assert.equal(metaOf(html, 'property', 'og:type'), GUIDES.includes(page) ? 'article' : 'website', where);
    assert.equal(metaOf(html, 'property', 'og:image'), image.url, where);
    assert.ok(metaOf(html, 'property', 'og:image:alt'), where);
    assert.equal(metaOf(html, 'name', 'twitter:card'), 'summary_large_image', where);
    assert.equal(html.match(/<meta property="og:title"/g).length, 1, `${where}: written once`);

    // The picture: a JPEG of the size the page says, light enough for WhatsApp (which skips heavy ones).
    assert.ok(image.url.startsWith(SITE), where);
    const file = new URL(`../${image.url.slice(SITE.length)}`, import.meta.url);
    assert.ok(existsSync(file), `${where}: ${image.url.slice(SITE.length)} is missing. Run: node scripts/draw-share.mjs ${page}`);
    const bytes = readFileSync(file);
    assert.ok(bytes.length < 300 * 1024, `${where}: the picture has ${Math.round(bytes.length / 1024)} kB`);
    let at = 2;
    while (at < bytes.length && !(bytes[at] === 0xFF && bytes[at + 1] >= 0xC0 && bytes[at + 1] <= 0xC2)) at += 2 + bytes.readUInt16BE(at + 2);
    assert.deepEqual([bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5)], [image.width, image.height], `${where}: the picture's size`);
    assert.equal(Number(metaOf(html, 'property', 'og:image:width')), image.width, where);
    assert.equal(Number(metaOf(html, 'property', 'og:image:height')), image.height, where);
  }
});

test('structured data: every page says what it is and where it sits in the site, and a guide is an article', () => {
  const addresses = new Set(PAGES.flatMap((page) => Object.keys(LOCALES).map((locale) => pageUrl(page, locale))));
  for (const [page, locale, html] of builtPages()) {
    const where = `${page} (${locale})`;
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*)<\/script>/g)];
    assert.equal(blocks.length, 1, where);
    const data = JSON.parse(blocks[0][1]);
    assert.equal(data['@context'], 'https://schema.org');
    const ids = new Set(data['@graph'].map((node) => node['@id']));
    const of = (type) => data['@graph'].filter((node) => node['@type'] === type);
    const refs = (value) => (Array.isArray(value) ? value.flatMap(refs) : value && typeof value === 'object' ? [...(Object.keys(value).length === 1 && value['@id'] ? [value['@id']] : []), ...Object.values(value).flatMap(refs)] : []);
    for (const id of refs(data['@graph'])) assert.ok(ids.has(id), `${where}: "${id}" is pointed at but not described`);

    assert.equal(of('WebSite')[0].name, 'QuaseParaquedista', where);
    assert.equal(of('WebSite')[0].url, SITE, where);
    const webPage = data['@graph'].find((node) => node['@id'] === pageUrl(page, locale));
    assert.ok(webPage, where);
    assert.equal(webPage.inLanguage, LOCALES[locale].lang, where);
    assert.equal(webPage.description, metaOf(html, 'name', 'description'), where);

    const trail = of('BreadcrumbList')[0];
    if (page === 'index') { assert.equal(trail, undefined, where); } else {
      const items = trail.itemListElement;
      assert.deepEqual(items.map((item) => item.position), items.map((_, i) => i + 1), where);
      assert.equal(items[0].item, pageUrl('index', locale), `${where}: starts at the welcome page`);
      assert.equal(items.at(-1).item, pageUrl(page, locale), `${where}: ends at the page`);
      for (const item of items) assert.ok(addresses.has(item.item) && item.name, `${where}: ${item.item}`);
      const section = MENU.find((entry) => entry.pages?.includes(page));
      assert.equal(items.length, section ? 3 : 2, where);
      if (section) assert.equal(items[1].item, pageUrl(section.href, locale), where);
    }
    assert.equal(of('Article').length, GUIDES.includes(page) ? 1 : 0, where);
    for (const article of of('Article')) {
      assert.ok(article.headline.length <= 110 && article.image.length, where);
      // Who wrote it and when: what the guide itself says, under its opening paragraph.
      const { published, updated } = GUIDE_DATES[page];
      const day = (iso) => new Intl.DateTimeFormat(LOCALES[locale].lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
      const line = html.match(/<p class="byline"[^>]*>(.*)<\/p>/)[1].replace(/<[^>]+>/g, '');
      assert.deepEqual([article.author.name, article.author.url], [AUTHOR, pageUrl('sobre', locale)], where);
      assert.ok(line.includes(AUTHOR) && line.includes(day(published)), `${where}: "${line}" names the author and ${day(published)}`);
      assert.equal(article.datePublished, published, where);
      assert.equal(article.dateModified, updated ?? published, where);
      if (updated) assert.ok(line.includes(day(updated)), `${where}: "${line}" says it was updated on ${day(updated)}`);
    }
    assert.doesNotMatch(blocks[0][1], /</, `${where}: nothing in it can end the script early`);
  }
});

test('sitemap dates: a page keeps its day until what it shows changes; a new version number alone changes nothing', () => {
  const before = pageDates(new Map([['aad', ['<a href="x.css?v=1">DAA</a>', '<a href="x.css?v=1">AAD</a>']]]), {}, '2026-12-01');
  assert.equal(before.aad.changed, '2026-12-01');
  const bumped = pageDates(new Map([['aad', ['<a href="x.css?v=2">DAA</a>', '<a href="x.css?v=2">AAD</a>']]]), before, '2026-12-20');
  assert.deepEqual(bumped, before, 'only the version changed');
  const edited = pageDates(new Map([['aad', ['<a href="x.css?v=2">DAA!</a>', '<a href="x.css?v=2">AAD</a>']]]), before, '2026-12-20');
  assert.equal(edited.aad.changed, '2026-12-20');
  // Nor does a new script somewhere on the site: every page lists all of them, and shows none.
  const listing = (scripts) => `<script type="importmap">{"imports":{${scripts.map((s) => `"./js/${s}":"./js/${s}?v=1"`).join(',')}}}</script>`;
  const listed = pageDates(new Map([['aad', [`${listing(['aad.js'])}<a>DAA</a>`, `${listing(['aad.js'])}<a>AAD</a>`]]]), {}, '2026-12-01');
  const grown = pageDates(new Map([['aad', [`${listing(['aad.js', 'new.js'])}<a>DAA</a>`, `${listing(['aad.js', 'new.js'])}<a>AAD</a>`]]]), listed, '2026-12-20');
  assert.deepEqual(grown, listed, 'only the list of scripts grew');
  assert.equal(listed.aad.mark, pageDates(new Map([['aad', ['<a>DAA</a>', '<a>AAD</a>']]]), {}, '2026-12-01').aad.mark, 'the list is no part of the mark');
  // Checking (no day given) never invents a day: the new mark alone says the file is out of date.
  const checked = pageDates(new Map([['aad', ['<a>DAA?</a>', '<a>AAD</a>']]]), before);
  assert.equal(checked.aad.changed, '2026-12-01');
  assert.notEqual(checked.aad.mark, before.aad.mark);
  assert.match(sitemap(before), /<loc>https:\/\/quaseparaquedista\.com\.br\/aad<\/loc>\n {4}<lastmod>2026-12-01<\/lastmod>/);
  // The sitemap on the site: every page with a real day.
  for (const entry of read('sitemap.xml').split('<url>').slice(1)) assert.match(entry, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
});

test('page not found: both languages, kept out of search, with addresses that work from any folder', () => {
  const html = build().get('404.html');
  assert.equal(html, notFoundPage({ pt_BR: t('pt_BR'), en_US: t('en_US') }, html.match(/styles\.css\?v=([^"]+)"/)[1]));
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.match(html, /<h1 class="page-title">Página não encontrada<\/h1>/);
  assert.match(html, /<h1 class="page-title">Page not found<\/h1>/);
  const addresses = new Set(PAGES.flatMap((page) => Object.keys(LOCALES).map((locale) => `/${pagePath(page, locale)}`)));
  const links = [...html.matchAll(/<li><a href="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(links.length, MENU.length * 2);
  for (const link of links) assert.ok(addresses.has(link), `${link} is a page of the site`);
  // Nothing relative: the page is served for addresses in any folder.
  for (const [, address] of html.matchAll(/(?:href|src)="([^"]*)"/g)) assert.match(address, /^(\/|https:\/\/)/, address);
  assert.ok(!PAGES.includes('404'), 'not in the menu, the sitemap or the language folders');
});

test('files for working on the site are not published', () => {
  const config = read('_config.yml');
  for (const path of ['README.md', 'package.json', 'tests', 'scripts', 'docs']) assert.match(config, new RegExp(`^  - ${path.replace('.', '\\.')}$`, 'm'), path);
  // Nothing a page loads is left out.
  for (const path of ['js', 'css', 'i18n', 'data', 'images', 'en']) assert.doesNotMatch(config, new RegExp(`^  - ${path}$`, 'm'), path);
});

test('videos: each shows its picture and a play button; the player is only fetched when asked for', async () => {
  const { playerUrl } = await import('../js/video-embed.js');
  const html = read('aff-videos.html');
  assert.doesNotMatch(html, /<iframe/, 'no player in the page itself');
  const buttons = [...html.matchAll(/<button class="mat-video-play" type="button" data-video="([\w-]+)" data-i18n-attr="aria-label: materials\.videos\.play\.(\d)" aria-label="([^"]+)">\s*<img src="https:\/\/i\.ytimg\.com\/vi\/([\w-]+)\/hq720\.jpg" width="1280" height="720"( loading="lazy")? alt="">/g)];
  assert.deepEqual(buttons.map((m) => m[2]), ['1', '2', '3', '4', '5', '6', '7']);
  for (const [, id, , label, picture] of buttons) {
    assert.equal(picture, id, 'the picture is the video\'s own');
    assert.ok(label.length > 5, 'the button says what it plays');
    assert.ok(html.includes(`https://www.youtube.com/watch?v=${id}`), 'and the link to YouTube stays, for when the player can\'t load');
  }
  assert.equal(playerUrl('abc'), 'https://www.youtube-nocookie.com/embed/abc?autoplay=1');
  assert.match(read('js/page.js'), /button\[data-video\][\s\S]*video-embed\.js/);
});

test('welcome page: the poster is asked for early in the size the screen needs, and only the first carousel photo comes with the page', () => {
  for (const [file, root] of [['index.html', ''], ['en/index.html', '../']]) {
    const html = read(file);
    const preloads = [...html.matchAll(/<link rel="preload" as="image" href="([^"]+)" media="([^"]+)" fetchpriority="high">/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(preloads, [[`${root}images/hero/quaseParaquedista-phone.jpg`, '(max-width:39.99rem)'], [`${root}images/hero/quaseParaquedista-web.jpg`, '(min-width:40rem)']], file);
    const slides = [...html.matchAll(/<img class="carousel-slide[^"]*" (src|data-src)="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(slides.map(([kind]) => kind), ['src', 'data-src', 'data-src'], file);
    for (const address of [...preloads.map(([href]) => href), ...slides.map(([, src]) => src)]) assert.ok(existsSync(new URL(`../${address.replace(/^\.\.\//, '')}`, import.meta.url)), `${file}: ${address}`);
  }
  // The same pictures, at the same widths, in the styles.
  const css = read('css/home.css');
  assert.match(css, /background:url\("\.\.\/images\/hero\/quaseParaquedista-phone\.jpg"\)/);
  assert.match(css, /@media \(min-width:40rem\)\{\.home \.page-top::before\{background-image:url\("\.\.\/images\/hero\/quaseParaquedista-web\.jpg"\)\}\}/);
  assert.match(read('js/carousel.js'), /slide\.src = slide\.dataset\.src/);
});

test('fonts: no page waits for the list of fonts before showing its text', () => {
  for (const [path, html] of build()) {
    if (!path.endsWith('.html')) continue;
    const links = [...html.matchAll(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/g)].map((m) => m[0]);
    assert.equal(links.length, 2, path);
    assert.match(links[0], /media="print" onload="this\.media='all'">$/, `${path}: fetched without holding up the page`);
    assert.ok(html.includes(`<noscript>${links[1]}</noscript>`), `${path}: and still loaded without scripts`);
  }
});

test('freefall simulator: the jumper is in the page before any script runs, in both languages', () => {
  for (const [file, locale] of [['freefall.html', 'pt_BR'], ['en/freefall-simulator.html', 'en_US']]) {
    const html = read(file);
    assert.ok(html.includes(`<div id="scene" class="ff-scene" data-freefall-scene>${sceneMarkup(t(locale))}</div>`), `${file}: run "npm run build" after changing how the jumper is drawn`);
    assert.ok(sceneMarkup(t(locale)).includes(`>${t(locale)('freefall.topView')}</text>`), `${file}: the compass's label is in the page's language`);
  }
  // Its room is kept from the first moment (the scene's shape), so nothing below moves.
  assert.match(read('css/freefall.css'), /\.ff-scene\{aspect-ratio:400\/260\}/);
});

test('freefall simulator: the first screen\'s texts are in the page, and the script keeps them instead of drawing them again', () => {
  for (const [file, neutral, still] of [['freefall.html', 'Posição neutra (box)', 'Neutro'], ['en/freefall-simulator.html', t('en_US')('freefall.explain.neutral').slice(0, 16), t('en_US')('freefall.status.move.still')]]) {
    const html = read(file);
    assert.ok(html.includes(`<div id="ff-strip" class="ff-strip" aria-live="polite"><p data-i18n="freefall.explain.neutral">${neutral}`), `${file}: the strip`);
    assert.ok(html.includes(`<div class="ff-caption" id="caption" aria-live="polite"><p data-i18n="freefall.explain.neutral">${neutral}`), `${file}: the caption`);
    assert.ok(html.includes(`<strong id="movement" data-i18n="freefall.status.move.still">${still}</strong>`), `${file}: the readout`);
  }
  const view = read('js/freefall/view.js');
  assert.match(view, /if \(!same\) this\.caption\.replaceChildren/);
  assert.match(view, /if \(line\.textContent === text\) return;/);
  // The text the page arrives with is not faded in (a text that starts invisible counts as arriving late).
  assert.match(read('css/freefall.css'), /\.ff-strip p\.is-new\{animation:ff-strip-in/);
  assert.doesNotMatch(read('css/freefall.css'), /\.ff-strip p\{animation/);
  assert.match(view, /if \(this\.status\.textContent !== status\) this\.status\.textContent = status/);
});
