/**
 * Entry point for the simple content pages (training materials, PDFs, videos):
 * detect the locale, fill in the text and the site menu, then the tabs, the boxes to tick, the 3-ring force calculator,
 * the units switches, the AAD guide's chart, the RSL guide's cutaways, and the PDF if the page has them
 * (at the page a link asks for, e.g. apostila-aff#page=37).
 * The page names its title key with <body data-title-key="...">.
 */
import { CONFIG } from './config.js';
import { loadMessages, createTranslator } from './i18n.js';
import { currentLocale } from './locale.js';
import { applyTranslations } from './view.js';
import { mountSiteMenu, mountSiteFooter } from './nav.js';

async function init() {
  const locale = currentLocale(CONFIG);
  const t = createTranslator(await loadMessages(CONFIG.i18nPath, locale), locale);
  applyTranslations(document, t, document.body.dataset.titleKey);
  mountSiteMenu(document.querySelector('[data-site-nav]'), t);
  mountSiteFooter(t);

  const tabs = document.querySelector('[data-tabs]');
  if (tabs) {
    const { mountTabs } = await import('./tabs.js');
    mountTabs(tabs, locale);
  }

  // Videos that load their player when play is pressed (the AFF videos).
  if (document.querySelector('button[data-video]')) {
    const { mountVideos } = await import('./video-embed.js');
    mountVideos(document);
  }

  // Boxes to tick (the travel guide), remembered on the device.
  if (document.querySelector('[data-checklist]')) {
    const { mountChecklists } = await import('./checklist.js');
    mountChecklists(document);
  }

  // The 3-ring guide's force calculator.
  const forces = document.querySelector('[data-force-calc]');
  if (forces) {
    const { mountForceCalculator } = await import('./tres-argolas.js');
    mountForceCalculator(forces, t('meta.lang'));
  }

  // The guides' units switches (altitudes in feet or metres, speeds in km/h, mph or m/s).
  if (document.querySelector('[data-units-switch]')) {
    const { mountUnitsSwitches } = await import('./units.js');
    mountUnitsSwitches(document, t);
  }

  // The AAD guide's activation zone chart.
  if (document.querySelector('[data-aad-chart]')) {
    const { mountAadGuide } = await import('./aad.js');
    mountAadGuide(document, t);
  }

  // The RSL guide's cutaway, step by step, and its two cutaways side by side.
  if (document.querySelector('[data-rsl-lab], [data-rsl-compare]')) {
    const { mountRslGuide } = await import('./rsl.js');
    mountRslGuide(document, t);
  }

  // The USPA newsletter page learns its PDF (the latest issue) from a data file first.
  const latest = document.querySelector('[data-pdf-latest]');
  if (latest) {
    const { loadLatestIssue } = await import('./latest-issue.js');
    // If it can't be read, the page keeps only its links to the archive.
    if (!(await loadLatestIssue(latest, locale))) document.querySelectorAll('[data-latest-only]').forEach((node) => { node.hidden = true; });
  }

  // A link can ask for a page of the PDF (apostila-aff#page=37, the navigation chapter's pattern).
  const pdf = document.querySelector('[data-pdf]');
  if (pdf) {
    const { mountPdfEmbed, pageFromHash, openAtPage } = await import('./pdf-embed.js');
    const page = pageFromHash(location.hash);
    mountPdfEmbed(pdf, document.querySelector('h1').textContent, page);
    if (page) openAtPage(document, pdf, page, t('materials.pdfPage', { page }));
  }
}

init().catch((error) => console.error(error));
