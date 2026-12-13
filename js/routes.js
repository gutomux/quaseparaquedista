/**
 * Where each page lives in each language.
 *
 * Portuguese pages sit at the root (glossary.html, sobre.html…) and are the files you edit.
 * English pages are copies under en/, with English names, written by scripts/build-pages.mjs.
 * A page is known everywhere by its Portuguese file name without ".html" ("sobre", "index").
 * No DOM access here, so the page builder and the tests can use it too.
 */

/** The site's address, as in CNAME. */
export const SITE = 'https://quaseparaquedista.com.br/';

/** Locale → its folder ('' is the root), its <html lang> and the language Google is told (hreflang). */
export const LOCALES = Object.freeze({
  pt_BR: { folder: '', lang: 'pt-BR', hreflang: 'pt' },
  en_US: { folder: 'en/', lang: 'en-US', hreflang: 'en' },
});

/** The language offered to readers of any other language (hreflang "x-default"). */
export const DEFAULT_LOCALE = 'en_US';

/** Page → its English name. Add a new page here (the Portuguese name is its file name). */
export const ENGLISH_NAMES = Object.freeze({
  index: '',
  glossary: 'glossary',
  wingload: 'wing-loading',
  freefall: 'freefall-simulator',
  navigation: 'landing-pattern-simulator',
  equipamento: 'skydiving-gear-3d',
  'materiais-instrucao': 'training-materials',
  'apostila-aff': 'aff-handbook',
  'revisao-emergencias-aff': 'aff-emergency-review',
  'aff-videos': 'aff-videos',
  'uspa-update': 'uspa-skydiver-update',
  traveling: 'flying-with-a-parachute',
  'tres-argolas': '3-ring-release-system',
  aad: 'aad',
  'rsl-skyhook': 'rsl-skyhook',
  sobre: 'about',
});

export const PAGES = Object.freeze(Object.keys(ENGLISH_NAMES));

/** "pt-BR" (an <html lang>) → "pt_BR", or null for a language the site doesn't have. */
export function localeOfLang(lang) {
  return Object.keys(LOCALES).find((locale) => LOCALES[locale].lang === lang) ?? null;
}

/** A page's name in a language: "sobre" → "about" in English; the welcome page is ''. */
export function pageSlug(page, locale) {
  if (page === 'index') return '';
  return locale === 'en_US' ? ENGLISH_NAMES[page] : page;
}

/** The page a name belongs to: ("about", "en_US") → "sobre". Null when there is none. */
export function pageOfSlug(slug, locale) {
  if (!slug || slug === 'index') return 'index';
  return PAGES.find((page) => pageSlug(page, locale) === slug) ?? null;
}

/**
 * A link to a page of the same language, as pages write it: pages of one language share a
 * folder, so the name alone works ("about", "glossary#term-canopy"), and "./" is the welcome page.
 * A name that isn't a page (a "#place" on the same page, another site) is returned as it came.
 * @param {string} target A page, with an optional "#place": "sobre", "apostila-aff#page=37", "./".
 */
export function localHref(target, locale) {
  const [name, hash] = String(target).split('#');
  const page = name === './' || name === '' && hash === undefined ? 'index' : name;
  if (!(page in ENGLISH_NAMES)) return target;
  return (pageSlug(page, locale) || './') + (hash === undefined ? '' : `#${hash}`);
}

/** A page's path from the site's root: ("sobre", "en_US") → "en/about"; the welcome pages are "" and "en/". */
export function pagePath(page, locale) {
  return LOCALES[locale].folder + pageSlug(page, locale);
}

/** A page's full address, as the sitemap and the canonical link give it. */
export function pageUrl(page, locale) {
  return SITE + pagePath(page, locale);
}

/**
 * From a page, the link to the same page in another language: "en/about" from sobre.html,
 * "../sobre" from en/about.html.
 */
export function alternateHref(page, from, to) {
  const up = LOCALES[from].folder ? '../' : '';
  return (up + pagePath(page, to)) || './';
}

/** From a page, the way back to the site's root, where styles, scripts, images and data live. */
export function rootPrefix(locale) {
  return LOCALES[locale].folder ? '../' : '';
}
