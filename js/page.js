/**
 * Entry point for the simple content pages (training materials, PDFs, videos):
 * detect the locale, fill in the text and the site menu, then the tabs, the boxes to tick, the 3-ring force calculator,
 * the units switches, the AAD guide's chart, the RSL guide's cutaways, and the PDF if the page has them.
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

  const pdf = document.querySelector('[data-pdf]');
  if (pdf) {
    const { mountPdfEmbed } = await import('./pdf-embed.js');
    mountPdfEmbed(pdf, document.querySelector('h1').textContent);
  }
}

init().catch((error) => console.error(error));
