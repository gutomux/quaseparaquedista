import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { CONFIG } from '../js/config.js';
import { detectLocale } from '../js/i18n.js';

// page-lang.js is a plain browser script; run it in a sandbox without a page.
const sandbox = {};
vm.runInNewContext(readFileSync(new URL('../js/page-lang.js', import.meta.url), 'utf8'), sandbox);
const { pageLang } = sandbox;

/** Run apply() against a fake page (in a language, naming its twin) and browser. */
function visit(languages, { lang = 'pt-BR', saved = null, alternate = 'en/about' } = {}) {
  const attrs = { 'data-alternate': alternate };
  const doc = { documentElement: { lang, getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = v; } } };
  const result = pageLang.apply(doc, { languages, language: languages[0] }, saved);
  return { ...result, notranslate: attrs.translate === 'no' };
}

test('page language: the page keeps its own language, whatever the browser speaks', () => {
  // Google reads every page as an English browser with nothing saved: it must stay on the Portuguese page.
  for (const languages of [['en-US'], ['pt-BR', 'en-US'], ['es-ES'], []]) {
    assert.equal(visit(languages).lang, 'pt-BR', languages.join(','));
    assert.equal(visit(languages).goTo, null, `${languages.join(',')}: nobody is moved by their browser's language`);
    assert.equal(visit(languages, { lang: 'en-US', alternate: '../sobre' }).lang, 'en-US');
    assert.equal(visit(languages, { lang: 'en-US', alternate: '../sobre' }).goTo, null);
  }
});

test('page language: a page in the visitor\'s main language is left alone by browser translation', () => {
  assert.deepEqual(visit(['pt-BR', 'en-US']), { lang: 'pt-BR', translate: false, goTo: null, notranslate: true });
  assert.deepEqual(visit(['pt-PT']), { lang: 'pt-BR', translate: false, goTo: null, notranslate: true });
  assert.deepEqual(visit(['en-GB'], { lang: 'en-US' }), { lang: 'en-US', translate: false, goTo: null, notranslate: true });
  // Another main language: the browser may offer to translate.
  assert.deepEqual(visit(['es-ES']), { lang: 'pt-BR', translate: true, goTo: null, notranslate: false });
  assert.deepEqual(visit(['en-US']), { lang: 'pt-BR', translate: true, goTo: null, notranslate: false });
  assert.deepEqual(visit([], { lang: 'en-US' }), { lang: 'en-US', translate: true, goTo: null, notranslate: false });
});

test('page language: knows the same languages as the main script, for the locales in config.js', () => {
  const tags = Object.values(pageLang.SUPPORTED).map((t) => t.replace('-', '_')).sort();
  assert.deepEqual(tags, [...CONFIG.supportedLocales].sort());
  for (const langs of [['pt-BR'], ['fr', 'pt'], ['de', 'en-AU'], ['en-US', 'pt-BR']]) {
    const locale = detectLocale(langs, CONFIG.supportedLocales, CONFIG.defaultLocale);
    assert.equal(pageLang.SUPPORTED[pageLang.pick(langs)], locale.replace('_', '-'), langs.join(','));
  }
  assert.equal(pageLang.pick(['ja']), null, 'a language the site doesn\'t have picks none');
});

test('page language: every page loads it first, before anything is shown', () => {
  for (const page of ['index.html', 'glossary.html', 'freefall.html', 'materiais-instrucao.html', 'apostila-aff.html', 'revisao-emergencias-aff.html', 'aff-videos.html', 'navigation.html', 'uspa-update.html', 'sobre.html', 'wingload.html', 'traveling.html', 'tres-argolas.html', 'aad.html', 'rsl-skyhook.html', 'equipamento.html']) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
    const script = html.indexOf('js/page-lang.js');
    assert.ok(script > 0 && script < html.indexOf('<link rel="stylesheet"'), `${page} loads page-lang.js before its stylesheets`);
  }
});

test('language choice: a language picked in the menu is the one to read, and nothing is offered after choosing', async () => {
  const { chooseLocale, localeToOffer, currentLocale, LOCALE_KEY } = await import('../js/locale.js');
  const base = { supported: CONFIG.supportedLocales, fallback: CONFIG.defaultLocale };
  assert.equal(chooseLocale({ ...base, saved: 'en_US', browser: ['pt-BR'] }), 'en_US', 'English chosen on a Portuguese phone');
  assert.equal(chooseLocale({ ...base, saved: 'pt_BR', browser: ['en-US'] }), 'pt_BR');
  assert.equal(chooseLocale({ ...base, saved: null, browser: ['pt-BR'] }), 'pt_BR', 'no choice: the phone decides');
  assert.equal(chooseLocale({ ...base, saved: 'fr_FR', browser: ['pt-BR'] }), 'pt_BR', 'an unknown saved value is ignored');
  assert.equal(LOCALE_KEY, pageLang.SAVED_KEY, 'the early script reads the same saved choice');
  // The page says its language; the scripts follow it.
  const page = (lang) => ({ documentElement: { lang } });
  assert.equal(currentLocale(CONFIG, page('pt-BR')), 'pt_BR');
  assert.equal(currentLocale(CONFIG, page('en-US')), 'en_US');
  assert.equal(currentLocale(CONFIG, page('')), CONFIG.defaultLocale);
  // The other language is offered only to a browser that prefers it, and only until the visitor chooses.
  const offer = (pageLocale, browser, saved = null) => localeToOffer({ page: pageLocale, saved, browser, supported: CONFIG.supportedLocales });
  assert.equal(offer('pt_BR', ['en-US']), 'en_US', 'an English browser on a Portuguese page');
  assert.equal(offer('en_US', ['pt-BR', 'en-US']), 'pt_BR');
  assert.equal(offer('pt_BR', ['pt-BR', 'en-US']), null, 'already in their first language');
  assert.equal(offer('pt_BR', ['es-ES']), null, 'a language the site doesn\'t have: no offer');
  assert.equal(offer('pt_BR', ['en-US'], 'pt_BR'), null, 'they chose Portuguese');
});

test('language choice: the early script takes a visitor who chose the other language to its page, and only then', () => {
  // Chose English, landed on a Portuguese page (say, from an Instagram link): go to its English twin.
  assert.deepEqual(visit(['pt-BR'], { saved: 'en_US' }), { lang: 'pt-BR', translate: false, goTo: 'en/about', notranslate: false });
  assert.deepEqual(visit(['en-US'], { lang: 'en-US', saved: 'pt_BR', alternate: '../sobre' }).goTo, '../sobre');
  // Chose this page's language: stay, and never offer to translate a chosen language.
  assert.deepEqual(visit(['es-ES'], { saved: 'pt_BR' }), { lang: 'pt-BR', translate: false, goTo: null, notranslate: true });
  assert.deepEqual(visit(['pt-BR'], { lang: 'en-US', saved: 'en_US', alternate: '../sobre' }), { lang: 'en-US', translate: false, goTo: null, notranslate: true });
  // An unknown saved value, or a page with no twin named: stay.
  assert.equal(visit(['en-US'], { saved: 'fr_FR' }).goTo, null);
  assert.equal(visit(['pt-BR'], { saved: 'en_US', alternate: null }).goTo, null);
});

test('language switch: offers every supported language, named in its own language', async () => {
  const { LANGUAGES } = await import('../js/nav.js');
  for (const locale of CONFIG.supportedLocales) {
    assert.ok(LANGUAGES[locale]?.short && LANGUAGES[locale]?.name, locale);
    assert.equal(LANGUAGES[locale].tag, locale.replace('_', '-'));
  }
});
