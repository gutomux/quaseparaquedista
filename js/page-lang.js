/**
 * Runs before anything is shown: takes a visitor who chose the other language to that
 * language's page, and stops browser translation when the page is already in the visitor's language.
 *
 * Each language has its own pages (Portuguese at the root, English under en/), and a page
 * says its language itself (<html lang>), so search engines read each one as it is. This
 * script never changes a page's language. It only moves on when the visitor picked a language
 * in the site menu (saved by js/locale.js under the same key) and landed on the other one:
 * the page names its twin in <html data-alternate>. The browser's language alone never moves
 * anyone: Google reads pages as an English browser, and would be sent away from every
 * Portuguese page. For that case the menu script only offers a link (see js/nav.js).
 *
 * Loaded as a plain (blocking) script at the top of every page. Stopping translation matters
 * because a phone browser could "translate" Portuguese text as if it were another language,
 * which garbles words (seen on a Motorola: "Braços para trás" shown as "Braços para g").
 *
 * The languages here must match supportedLocales in js/config.js (a test checks it).
 */
(function (root) {
  /** Language → page language tag. One locale per language, so the language alone decides. */
  var SUPPORTED = { en: 'en-US', pt: 'pt-BR' };
  /** Same key as LOCALE_KEY in js/locale.js; holds a locale such as "pt_BR". */
  var SAVED_KEY = 'qp.locale';

  function languageOf(tag) {
    return String(tag || '').toLowerCase().split(/[-_]/)[0];
  }

  /** The first browser language the site has, or null. */
  function pick(preferred) {
    for (var i = 0; i < preferred.length; i += 1) {
      var language = languageOf(preferred[i]);
      if (SUPPORTED[language]) return language;
    }
    return null;
  }

  /**
   * @param {string|null} [saved] Locale chosen in the site menu, if any.
   * @returns {{lang: string, translate: boolean, goTo: string|null}} goTo is the twin page's
   *   address when the visitor chose the other language. translate is false when the page is
   *   in the visitor's main language, or in the language they chose, so browsers shouldn't
   *   offer to translate it.
   */
  function apply(doc, nav, saved) {
    var html = doc.documentElement;
    var page = languageOf(html.lang);
    var chosen = SUPPORTED[languageOf(saved)] ? languageOf(saved) : null;
    var alternate = html.getAttribute('data-alternate');
    if (chosen && chosen !== page && alternate) return { lang: html.lang, translate: false, goTo: alternate };
    var preferred = nav.languages && nav.languages.length ? nav.languages : [nav.language];
    var translate = chosen !== page && languageOf(preferred[0]) !== page;
    if (!translate) html.setAttribute('translate', 'no');
    return { lang: html.lang, translate: translate, goTo: null };
  }

  function readSaved() {
    try {
      return root.localStorage ? root.localStorage.getItem(SAVED_KEY) : null;
    } catch (e) {
      return null; // storage blocked: nobody chose, so the page stays
    }
  }

  root.pageLang = { SUPPORTED: SUPPORTED, SAVED_KEY: SAVED_KEY, pick: pick, apply: apply };
  if (typeof document !== 'undefined' && typeof navigator !== 'undefined') {
    var result = apply(document, navigator, readSaved());
    // Keep the place the link pointed at (glossary#term-canopy, apostila-aff#page=37) and its ?ref=.
    if (result.goTo) location.replace(new URL(result.goTo, location.href).href.split(/[?#]/)[0] + location.search + location.hash);
  }
})(this);
