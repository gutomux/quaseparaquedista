/**
 * App-wide settings. Change values here instead of inside the logic or view.
 */
export const CONFIG = Object.freeze({
  /** The glossary data. Found from this file, so pages in any folder (en/…) reach it. */
  dataUrl: new URL('../data/glossary.json', import.meta.url).href,
  /** Folder with one interface-text file per locale, e.g. i18n/pt_BR.json. */
  i18nPath: new URL('../i18n', import.meta.url).href,
  /** Locales the app ships with: each has its own pages (see js/routes.js). */
  supportedLocales: ['en_US', 'pt_BR'],
  /** Used when a page doesn't say its language, and as the data fallback. */
  defaultLocale: 'en_US',
  /** Maximum number of suggestions shown under the search bar. */
  maxSuggestions: 8,
  /** Maximum number of "See also" links on a result card. */
  maxRelated: 4,
  /** Minimum query length before definitions are searched too. */
  minDefinitionQueryLength: 3,
  /**
   * Google Form for suggestions and corrections (its "Send" link, e.g. https://forms.gle/...).
   * Leave empty to hide the button.
   */
  feedbackFormUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSdZekkFgZtOOW2MuAKLReZGBTvMjRfoGg3OwP5V2LdbxHvweA/viewform',
});
