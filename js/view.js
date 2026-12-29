/**
 * The view: everything that reads or writes the DOM lives here.
 *
 * It knows nothing about how searching works. It receives ready-made data
 * (entries, highlight segments) and reports user actions through callbacks.
 * All text is inserted with textContent, never innerHTML, so glossary data
 * can never inject markup. Interface text comes from the translator (see i18n.js).
 */

import { shareLink } from './share.js';
import { QUANTITY, parseQuantity, formatQuantity, currentUnits } from './units.js';
import { localHref } from './routes.js';
import { definitionBlocks } from './data.js';

/** Small helper to create an element with a class and optional text. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Render highlight segments ([{text, match}]) into a parent element. */
function appendSegments(parent, segments) {
  for (const { text, match } of segments) {
    parent.append(match ? el('mark', '', text) : document.createTextNode(text));
  }
}

/**
 * The formatting long texts may use (e.g. the travel guide): **bold**, *emphasis* and
 * [link text](address). An address is another site (https://…), a place on the page (#…) or
 * another page of this site by its name, with no ".html" (glossary, revisao-emergencias-aff#…,
 * or apostila-aff#page=37 for a page of the PDF it shows). Pages go by their Portuguese name in
 * every language's texts; the link is written for the page's language (see js/routes.js).
 */
const RICH = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(((?:https:\/\/|#)[^)\s]+|[a-z0-9-]+(?:#[\w=-]+)?)\)/g;

/**
 * Splits a text with that formatting into pieces.
 * @returns {Array<{type: 'text'|'strong'|'em'|'link', text: string, href?: string}>}
 */
export function parseRich(text) {
  const parts = [];
  let at = 0;
  for (const m of String(text).matchAll(RICH)) {
    if (m.index > at) parts.push({ type: 'text', text: text.slice(at, m.index) });
    if (m[1] !== undefined) parts.push({ type: 'strong', text: m[1] });
    else if (m[2] !== undefined) parts.push({ type: 'em', text: m[2] });
    else parts.push({ type: 'link', text: m[3], href: m[4] });
    at = m.index + m[0].length;
  }
  if (at < String(text).length) parts.push({ type: 'text', text: String(text).slice(at) });
  return parts;
}

/**
 * A piece of text with its altitudes and speeds ({{750 ft|225 m}}, {{35 m/s}}: see units.js) in
 * the reader's units, each in a span that remembers the quantity, so a change of units can rewrite it.
 */
function withQuantities(text, t) {
  const nodes = [];
  let at = 0;
  for (const m of text.matchAll(QUANTITY)) {
    const quantity = parseQuantity(m[1]);
    if (!quantity) continue;
    if (m.index > at) nodes.push(document.createTextNode(text.slice(at, m.index)));
    const span = el('span', 'qty', formatQuantity(quantity, currentUnits(), t));
    span.dataset.qty = m[1];
    nodes.push(span);
    at = m.index + m[0].length;
  }
  if (at < text.length) nodes.push(document.createTextNode(text.slice(at)));
  return nodes;
}

/**
 * Fills a node with a formatted text, built element by element (never innerHTML).
 * Links to other sites open in a new tab and say so to screen readers.
 */
export function renderRich(node, text, t) {
  node.replaceChildren(...parseRich(text).flatMap(({ type, text: part, href }) => {
    if (type === 'text') return withQuantities(part, t);
    if (type !== 'link') {
      const emphasis = el(type);
      emphasis.append(...withQuantities(part, t));
      return emphasis;
    }
    const link = el('a', '', part);
    link.setAttribute('href', localHref(href, t.locale));
    if (href.startsWith('https://')) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(el('span', 'sr', ` ${t('feedback.newTab')}`));
    }
    return link;
  }));
}

/**
 * Fill every element marked with data-i18n (text), data-i18n-rich (formatted text, see parseRich)
 * or data-i18n-attr ("attribute:key; attribute:key") with the current locale's text.
 * The page's title is not touched: the one written in the file (scripts/build-pages.mjs) is the
 * right one. The third argument, a title key, is still accepted from scripts written before that.
 */
export function applyTranslations(root, t) {
  const doc = root.ownerDocument || root;
  doc.documentElement.lang = t('meta.lang');
  root.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-rich]').forEach((node) => {
    renderRich(node, t(node.dataset.i18nRich), t);
  });
  root.querySelectorAll('[data-i18n-attr]').forEach((node) => {
    node.dataset.i18nAttr.split(';').forEach((pair) => {
      const [attr, key] = pair.split(':').map((p) => p.trim());
      if (attr && key) node.setAttribute(attr, t(key));
    });
  });
}

/** Flag emoji for a locale's region, e.g. 'pt_BR' -> 🇧🇷. */
export function flagEmoji(locale) {
  const region = String(locale).split('_')[1] || '';
  return [...region.toUpperCase()].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join('');
}

/** Windows has no flag emoji (it shows letters), so it gets locale codes instead. */
export function supportsFlagEmoji(nav) {
  const platform = nav?.userAgentData?.platform || nav?.platform || nav?.userAgent || '';
  return !/\bwin(dows|32|64)\b/i.test(platform);
}

export class GlossaryView {
  /**
   * @param {Document|HTMLElement} root Where to look up the page elements.
   * @param {Function} t Translator from createTranslator().
   * @param {object} [options]
   * @param {boolean} [options.flags=true] Show languages as flags; false shows codes like "(pt_BR)".
   */
  constructor(root = document, t = (key) => key, { flags = true } = {}) {
    this.root = root;
    this.t = t;
    this.flags = flags;
    this.input = root.querySelector('#q');
    this.clearButton = root.querySelector('#clear');
    this.list = root.querySelector('#list');
    this.result = root.querySelector('#result');
    this.examples = root.querySelector('#try');
    this.status = root.querySelector('#status');
    this.searchBox = root.querySelector('.search');
    this.feedbackLink = root.querySelector('#feedback');
    this.feedbackBox = root.querySelector('.feedback');
    this.noMatch = root.querySelector('#no-match');
    this.feedbackHref = '';
  }

  /** Fill every data-i18n / data-i18n-attr element with the current locale's text. */
  applyTranslations() {
    applyTranslations(this.root, this.t);
  }

  typeBadge(type) {
    return el('span', `kind${type === 'acronym' ? ' acr' : ''}`, this.t(`entry.type.${type}`));
  }

  /**
   * Connect user actions to controller callbacks.
   * @param {object} handlers
   * @param {(value: string) => void} handlers.onInput
   * @param {(key: string, event: KeyboardEvent) => void} handlers.onKey
   * @param {(id: string) => void} handlers.onSelect   An entry was chosen.
   * @param {(index: number) => void} handlers.onHover A suggestion was hovered.
   * @param {(query: string) => void} handlers.onExample An example chip was clicked.
   * @param {() => void} handlers.onClear
   * @param {() => void} handlers.onDismiss Click outside the search box.
   * @param {(values: {body: string, gear: string, canopy: string}) => void} handlers.onCalculatorInput
   */
  bind(handlers) {
    this.input.addEventListener('input', () => handlers.onInput(this.input.value));
    this.input.addEventListener('keydown', (e) => handlers.onKey(e.key, e));
    this.clearButton.addEventListener('click', () => handlers.onClear());

    // mousedown (not click) so the input keeps focus while choosing.
    this.list.addEventListener('mousedown', (e) => {
      const option = e.target.closest('[data-id]');
      if (!option) return;
      e.preventDefault();
      handlers.onSelect(option.dataset.id);
    });
    this.list.addEventListener('mousemove', (e) => {
      const option = e.target.closest('[data-index]');
      if (option) handlers.onHover(Number(option.dataset.index));
    });

    this.result.addEventListener('click', (e) => {
      const share = e.target.closest('.share-btn');
      if (share) this.shareEntry(share);
    });

    // The calculator is re-created with each card, so listen on the result area.
    this.result.addEventListener('input', (e) => {
      if (e.target.closest('.calc')) handlers.onCalculatorInput(this.readCalculator());
    });

    document.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (chip && chip.dataset.id) handlers.onSelect(chip.dataset.id);
      else if (chip && chip.dataset.example) handlers.onExample(chip.dataset.example);
      if (!e.target.closest('.search')) handlers.onDismiss();
    });
  }

  /* ---------- Search field ---------- */

  setQuery(value) {
    this.input.value = value;
    this.setClearVisible(value.length > 0);
  }

  setClearVisible(visible) {
    this.clearButton.classList.toggle('show', visible);
  }

  focusInput() {
    this.input.focus();
  }

  /* ---------- Suggestions ---------- */

  /**
   * @param {Array<{entry: object, names: Array<{locale: string, segments: Array}>, subSegments: Array}>} items
   *   entry is already localized (see localizeEntry). names holds the term in
   *   every locale, shown first. subSegments shows the expansion or the definition.
   * @param {number} activeIndex
   */
  renderSuggestions(items, activeIndex) {
    this.hideNoMatch();
    const options = items.map(({ entry, names, subSegments }, i) => {
      const li = el('li');
      li.id = `opt-${i}`;
      li.setAttribute('role', 'option');
      li.dataset.id = entry.id;
      li.dataset.index = String(i);
      const name = el('span', 's-name');
      const sub = el('span', 's-sub');
      names.forEach(({ locale, segments }, n) => {
        if (n > 0) name.append(el('span', 's-sep', ' | '));
        appendSegments(name, segments);
        name.append(' ', this.languageTag(locale));
      });
      appendSegments(sub, subSegments);
      li.append(this.typeBadge(entry.type), name, sub);
      return li;
    });
    this.list.replaceChildren(...options);
    this.openList();
    this.setActive(activeIndex);
    this.announce(this.t('search.count', { count: items.length }));
  }

  /** A flag (named for screen readers) or, where flags don't render, the locale code. */
  languageTag(locale) {
    if (!this.flags) return el('span', 's-lang', `(${locale})`);
    const flag = el('span', 's-flag', flagEmoji(locale));
    flag.setAttribute('role', 'img');
    flag.setAttribute('aria-label', this.t(`languages.${locale}`));
    flag.title = this.t(`languages.${locale}`);
    return flag;
  }

  /**
   * Nothing found: close the suggestions and say so below the search bar, with a link to
   * suggest the term. It sits outside the list so the link stays tappable when the field
   * loses focus (the list closes on blur).
   */
  renderNoMatches(query) {
    this.closeList();
    this.input.setAttribute('aria-expanded', 'false');
    this.setActive(-1);
    const message = el('p', '', this.t('search.noMatch', { query }));
    if (this.feedbackHref) {
      const link = el('a', '', this.t('search.suggestThis', { query }));
      link.href = this.feedbackHref;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(el('span', 'sr', ` ${this.t('feedback.newTab')}`));
      message.append(' ', link);
    }
    this.noMatch.replaceChildren(message);
    this.noMatch.hidden = false;
    this.announce(this.t('search.noMatchStatus'));
  }

  hideNoMatch() {
    if (!this.noMatch) return;
    this.noMatch.hidden = true;
    this.noMatch.replaceChildren();
  }

  setActive(index) {
    this.list.querySelectorAll('[data-index]').forEach((li) => {
      li.setAttribute('aria-selected', String(Number(li.dataset.index) === index));
    });
    if (index >= 0) {
      this.input.setAttribute('aria-activedescendant', `opt-${index}`);
      this.list.querySelector(`#opt-${index}`)?.scrollIntoView({ block: 'nearest' });
    } else {
      this.input.removeAttribute('aria-activedescendant');
    }
  }

  openList() {
    this.list.hidden = false;
    this.input.setAttribute('aria-expanded', 'true');
  }

  closeList() {
    this.list.hidden = true;
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
  }

  /* ---------- Examples ---------- */

  renderExamples(examples) {
    const chips = examples.map((text) => {
      const button = el('button', 'chip', text);
      button.type = 'button';
      button.dataset.example = text;
      return button;
    });
    this.examples.replaceChildren(el('span', '', this.t('examples.label')), ...chips);
  }

  setExamplesVisible(visible) {
    this.examples.hidden = !visible;
  }

  /* ---------- Result card ---------- */

  /**
   * @param {object} entry Localized entry to show.
   * @param {Array<{language: string, term: string}>} otherNames Names in other locales that differ.
   * @param {Array<object>} related Localized related entries.
   * @param {object} [extras]
   * @param {{caption: string, headers: string[], rows: Array<{category: string, cells: string[]}>, footnote: string}} [extras.limits]
   *   Ready-to-show limits table for entries with a calculator.
   */
  renderEntry(entry, otherNames, related, extras = {}) {
    const card = el('article', 'card');
    card.lang = this.t('meta.lang');
    card.append(this.typeBadge(entry.type), el('h2', '', entry.term));
    if (entry.type === 'acronym') card.append(el('p', 'stands', entry.expansion));
    for (const { language, term } of otherNames) {
      card.append(el('p', 'other-lang', this.t('entry.inLanguage', { language, term })));
    }
    for (const block of definitionBlocks(entry.definition)) {
      if (block.type === 'p') { card.append(el('p', 'def', block.text)); continue; }
      const list = el('ol', 'def def-steps');
      for (const item of block.items) list.append(el('li', '', item));
      card.append(list);
    }
    if (entry.calculator === 'wing-loading') card.append(this.buildWingLoadingCalculator());
    if (extras.limits) card.append(this.buildLimitsTable(extras.limits));

    if (related.length) {
      const also = el('div', 'also');
      also.append(el('span', '', this.t('entry.seeAlso')));
      for (const r of related) {
        const chip = el('button', 'chip', r.term);
        chip.type = 'button';
        chip.dataset.id = r.id;
        also.append(chip);
      }
      card.append(also);
    }

    // Share this entry: the page address already names it (see main.js).
    const actions = el('div', 'card-actions');
    const share = el('button', 'share-btn', this.t('entry.share'));
    share.type = 'button';
    share.dataset.term = entry.term;
    actions.append(share, el('span', 'share-status'));
    actions.lastChild.setAttribute('aria-live', 'polite');
    card.append(actions);
    this.result.replaceChildren(card);
  }

  /**
   * Share the open entry's link: copy it, and open the phone's share menu where there is one.
   * @param {HTMLButtonElement} button The card's share button.
   */
  async shareEntry(button) {
    const url = location.href;
    const status = button.parentElement.querySelector('.share-status');
    const title = `${button.dataset.term} – ${this.t('meta.title')}`;
    const copied = await shareLink({ url, title }).copied; // don't wait for the share menu to close
    status.textContent = copied ? this.t('entry.copied') : this.t('entry.copyThis', { url });
  }

  /** Build the three wing-loading fields and the result line. */
  buildWingLoadingCalculator() {
    const key = (k) => this.t(`calculator.wingLoading.${k}`);
    const form = el('div', 'calc');
    form.setAttribute('role', 'group');
    form.setAttribute('aria-label', key('label'));

    for (const name of ['body', 'gear', 'canopy']) {
      const id = `calc-${name}`;
      const label = el('label', 'calc-field');
      label.htmlFor = id;
      const input = el('input');
      Object.assign(input, { id, name, type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: key(`${name}Placeholder`) });
      label.append(el('span', '', key(name)), input);
      form.append(label);
    }
    const output = el('output', 'calc-result', key('missing'));
    output.setAttribute('aria-live', 'polite');
    output.htmlFor = 'calc-body calc-gear calc-canopy';
    form.append(output);
    return form;
  }

  /** Build a small table (caption, header row, rows, footnote). Rows carry data-category for highlighting. */
  buildLimitsTable({ caption, headers, rows, footnote }) {
    const wrap = el('div', 'limits');
    const table = el('table');
    table.append(el('caption', '', caption));
    const head = el('tr');
    headers.forEach((h) => { const th = el('th', '', h); th.scope = 'col'; head.append(th); });
    table.append(el('thead'));
    table.tHead.append(head);
    const body = el('tbody');
    for (const { category, cells } of rows) {
      const tr = el('tr');
      tr.dataset.category = category;
      cells.forEach((c, i) => {
        const cell = el(i === 0 ? 'th' : 'td', '', c);
        if (i === 0) cell.scope = 'row';
        tr.append(cell);
      });
      body.append(tr);
    }
    table.append(body);
    wrap.append(table);
    if (footnote) wrap.append(el('p', 'limits-note', footnote));
    return wrap;
  }

  /** Current text in the calculator fields. */
  readCalculator() {
    const value = (name) => this.result.querySelector(`#calc-${name}`)?.value ?? '';
    return { body: value('body'), gear: value('gear'), canopy: value('canopy') };
  }

  /**
   * Show the calculator outcome.
   * @param {string} message Main line (result or guidance).
   * @param {string|{text: string, top: string, bottom: string}} [detail] Secondary line, e.g. the
   *   worked formula: a fraction (top over bottom) when given as an object, read aloud as `text`.
   * @param {boolean} [ok] Whether this is a real result (styled more strongly).
   * @param {object} [match]
   * @param {string[]} [match.lines] Category match sentences.
   * @param {string} [match.category] Limits-table row to highlight.
   */
  setCalculatorResult(message, detail = '', ok = false, match = {}) {
    const output = this.result.querySelector('.calc-result');
    if (!output) return;
    output.classList.toggle('has-value', ok);
    output.replaceChildren(el('strong', '', message));
    if (typeof detail === 'string' && detail) output.append(el('span', 'calc-formula', detail));
    else if (detail) {
      const fraction = el('span', 'calc-formula calc-fraction');
      fraction.setAttribute('role', 'img');
      fraction.setAttribute('aria-label', detail.text);
      const top = el('span', 'calc-fraction-top', detail.top);
      const bottom = el('span', 'calc-fraction-bottom', detail.bottom);
      top.setAttribute('aria-hidden', 'true');
      bottom.setAttribute('aria-hidden', 'true');
      fraction.append(top, bottom);
      output.append(fraction);
    }
    (match.lines || []).forEach((line, i) => output.append(el('span', i === 0 ? 'calc-match' : 'calc-match-note', line)));

    this.result.querySelectorAll('.limits tr[data-category]').forEach((tr) => {
      const hit = tr.dataset.category === match.category;
      tr.classList.toggle('is-match', hit);
      if (hit) tr.setAttribute('aria-current', 'true');
      else tr.removeAttribute('aria-current');
    });
  }

  clearResult() {
    this.result.replaceChildren();
  }

  renderError(title, message) {
    const box = el('div', 'card error');
    box.append(el('h2', '', title), el('p', 'def', message));
    this.result.replaceChildren(box);
    this.input.disabled = true;
    this.setExamplesVisible(false);
  }

  /* ---------- Feedback ---------- */

  /** Point the "Suggest an entry or correction" button at the feedback form, or hide it. */
  setFeedbackLink(href) {
    this.feedbackHref = href;
    if (!this.feedbackLink || !this.feedbackBox) return;
    if (href) this.feedbackLink.href = href;
    this.feedbackBox.hidden = !href;
  }

  /* ---------- Accessibility ---------- */

  announce(message) {
    this.status.textContent = message;
  }
}
