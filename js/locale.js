/**
 * Which language a page is in, and the visitor's own choice from the menu (PT | EN).
 *
 * Each language has its own pages (see js/routes.js), so the page itself says its language
 * in <html lang>; every page script asks here, so they agree. A choice made in the menu is
 * remembered on this device: js/page-lang.js reads it before the page is shown and goes to
 * the chosen language's page (keep the key in sync).
 */
import { detectLocale } from './i18n.js';
import { localeOfLang } from './routes.js';

/** Where the choice is kept, in localStorage. */
export const LOCALE_KEY = 'qp.locale';

/**
 * The language the visitor would rather read, for testing: a valid saved choice wins,
 * otherwise the browser's languages decide.
 * @param {object} options
 * @param {string|null} options.saved From localStorage.
 * @param {readonly string[]} options.browser navigator.languages.
 * @param {string[]} options.supported
 * @param {string} options.fallback
 */
export function chooseLocale({ saved, browser, supported, fallback }) {
  return supported.includes(saved) ? saved : detectLocale(browser, supported, fallback);
}

/** Storage can be missing or blocked (private mode, site data off), so never let it break a page. */
export function savedLocale() {
  try {
    return localStorage.getItem(LOCALE_KEY);
  } catch {
    return null;
  }
}

/** The locale of the page being shown, from its <html lang>. */
export function currentLocale(config, doc = document) {
  const locale = localeOfLang(doc.documentElement.lang);
  return config.supportedLocales.includes(locale) ? locale : config.defaultLocale;
}

/**
 * The language to offer a visitor who never chose one, when their browser's first language
 * the site has isn't the page's. Null when they chose, or when the page already suits them
 * (a browser in a language the site doesn't have gets no offer).
 */
export function localeToOffer({ page, saved, browser, supported }) {
  if (supported.includes(saved)) return null;
  const preferred = detectLocale(browser, supported, null);
  return preferred && preferred !== page ? preferred : null;
}

/** Remember a choice, so the next pages open in that language. */
export function rememberLocale(locale) {
  try {
    localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // Can't remember it: the link still opens that language's page.
  }
}
