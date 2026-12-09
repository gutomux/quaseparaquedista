/**
 * Entry point for equipamento.html, the rig in 3D: the texts, the site menu and footer, the parts
 * dropdown, the info panel (on phones and tablets, a card over the 3D view) and the controls, then the
 * 3D view (viewer.js), loaded once the page shows and only where the browser can draw 3D. Without it,
 * the parts dropdown and the info still work.
 *
 * A part can be opened from a link: equipamento#<part id> (the id from parts.js).
 */
import { CONFIG } from '../config.js';
import { loadMessages, createTranslator } from '../i18n.js';
import { currentLocale } from '../locale.js';
import { applyTranslations, renderRich } from '../view.js';
import { mountSiteMenu, mountSiteFooter } from '../nav.js';
import { track } from '../analytics.js';
import { GROUPS, PARTS, partById, flapOf, glossaryLink } from './parts.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Whether the texts have a key (the translator gives the key back when they don't). */
const messagesHave = (t, key) => t(key) !== key;

function webglWorks() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** The page around the 3D view; `viewer` is set once the view has loaded. */
function mountPage(root, t) {
  const state = { viewer: null, selected: null, flaps: {}, counted: new Set() };
  const name = (id) => t(`gear3d.parts.${id}.name`);
  const info = root.querySelector('[data-info]');
  const card = root.querySelector('[data-card]');
  const status = root.querySelector('[data-status]');

  // The parts dropdown, one group of options per list group: choosing a part selects it in 3D and
  // frames it; its first option ("Choose a part") clears the choice.
  const picker = root.querySelector('[data-part-select]');
  for (const group of GROUPS) {
    const optgroup = el('optgroup');
    optgroup.label = t(`gear3d.groups.${group}`);
    for (const part of PARTS.filter((p) => p.group === group)) optgroup.append(Object.assign(el('option', '', name(part.id)), { value: part.id }));
    picker.append(optgroup);
  }
  picker.addEventListener('change', () => select(picker.value || null, { frame: true }));

  function select(id, options) {
    if (state.viewer) {
      state.viewer.select(id, options);
      // From the dropdown on a phone, the view may be scrolled away: bring it back to see the part.
      const view = root.querySelector('[data-view]').getBoundingClientRect();
      if (id && (view.top < 0 || view.bottom > innerHeight)) root.querySelector('[data-stage]').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    } else {
      showSelected(id);
    }
  }

  function showSelected(id) {
    state.selected = id;
    // The dropdown follows the choice, also when it's made on the model.
    picker.value = id ?? '';
    picker.toggleAttribute('data-chosen', Boolean(id));
    history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search);
    showInfo(id);
  }

  /** What the panel and the card say about a part: its group, name, what it does, its flap, and links to learn more. */
  function details(id) {
    const part = partById(id);
    const nodes = [el('p', 'g3-info-group', t(`gear3d.groups.${part.group}`)), el('h2', 'g3-info-name', name(id))];
    const text = el('p', 'g3-info-text');
    renderRich(text, t(`gear3d.parts.${id}.text`), t);
    nodes.push(text);
    const under = flapOf(id);
    if (under) nodes.push(el('p', 'g3-info-note', t('gear3d.info.under', { flap: name(under) })));
    const actions = el('div', 'g3-info-actions');
    if (part.flap) {
      const toggle = el('button', 'g3-button', t(state.flaps[id] ? 'gear3d.info.close' : 'gear3d.info.open'));
      toggle.type = 'button';
      toggle.dataset.flapToggle = id;
      toggle.addEventListener('click', () => state.viewer?.toggleFlap(id));
      toggle.disabled = !state.viewer;
      actions.append(toggle);
    }
    if (part.glossary) actions.append(Object.assign(el('a', 'g3-link', t('gear3d.info.glossary')), { href: glossaryLink(part) }));
    if (part.page) actions.append(Object.assign(el('a', 'g3-link', t(`gear3d.info.pages.${part.page}`)), { href: part.page }));
    if (actions.children.length) nodes.push(actions);
    return nodes;
  }

  /**
   * The chosen part, explained in the panel beside the view (wide screens) and in the card over the
   * bottom of the view (phones, tablets, full screen; CSS shows one of them). In the card, a long text
   * starts as its first lines, with a button for the rest, and a ✕ closes it (choosing no part), as
   * does opening or closing a flap from it.
   */
  function showInfo(id) {
    info.replaceChildren(...(id ? details(id) : [el('p', 'g3-info-empty', t('gear3d.info.empty'))]));
    card.hidden = !id;
    card.removeAttribute('data-expanded');
    card.replaceChildren();
    if (id) {
      const [group, title, text, ...rest] = details(id);
      const more = el('button', 'g3-more', t('gear3d.info.more'));
      more.type = 'button';
      more.setAttribute('aria-expanded', 'false');
      more.addEventListener('click', () => {
        const open = card.toggleAttribute('data-expanded');
        more.textContent = t(open ? 'gear3d.info.less' : 'gear3d.info.more');
        more.setAttribute('aria-expanded', String(open));
      });
      const body = el('div', 'g3-card-body');
      body.append(text, more);
      const close = el('button', 'g3-card-close');
      close.type = 'button';
      close.setAttribute('aria-label', t('gear3d.info.dismiss'));
      // Fixed markup, never page or user text.
      close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      close.addEventListener('click', () => select(null));
      card.append(close, group, title, body, ...rest);
      // Opening or closing a flap from the card closes the card too: the flap, and what's under it,
      // can then be seen in full, not faded behind a chosen part.
      card.querySelector('[data-flap-toggle]')?.addEventListener('click', () => select(null));
    }
    fitCard();
  }

  /**
   * Shows the card's "more" button only while its text is cut short, and tells the 3D view how much of
   * it the card covers, so the view keeps the part in sight above the card.
   */
  function fitCard() {
    const text = card.querySelector('.g3-info-text');
    const more = card.querySelector('.g3-more');
    if (more && !card.hasAttribute('data-expanded')) more.hidden = text.scrollHeight <= text.clientHeight + 1;
    state.viewer?.setInset(card.offsetHeight ? card.offsetParent.clientHeight - card.offsetTop : 0);
  }
  new ResizeObserver(() => fitCard()).observe(card);

  function flapChanged(id, open) {
    state.flaps[id] = open;
    for (const toggle of root.querySelectorAll(`[data-flap-toggle="${id}"]`)) toggle.textContent = t(open ? 'gear3d.info.close' : 'gear3d.info.open');
    // Count each flap once per visit, the first time it's opened.
    if (open && !state.counted.has(id)) {
      state.counted.add(id);
      track({ path: `equipamento/aba-${id}`, title: `Equipamento 3D: abriu ${t(`gear3d.parts.${id}.name`)}` });
    }
  }

  // The controls under the view.
  root.querySelectorAll('[data-view-name]').forEach((button) => button.addEventListener('click', () => state.viewer?.setView(button.dataset.viewName)));
  root.querySelector('[data-action="reset"]').addEventListener('click', () => {
    if (!state.viewer) return;
    state.viewer.select(null);
    for (const id of Object.keys(state.flaps)) state.viewer.setFlap(id, false);
    state.viewer.setView('start');
  });
  const stage = root.querySelector('[data-stage]');
  // The card is used where the page is one column (phones, tablets) and in full screen: there, a part
  // tapped on the model slides into the space above it.
  const wide = window.matchMedia('(min-width: 62rem)');
  const follow = () => {
    if (state.viewer) state.viewer.centerOnTap = !wide.matches || document.fullscreenElement === stage;
  };
  wide.addEventListener('change', follow);
  const fullscreen = root.querySelector('[data-action="fullscreen"]');
  if (document.fullscreenEnabled && stage.requestFullscreen) {
    fullscreen.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()));
    document.addEventListener('fullscreenchange', () => {
      const on = document.fullscreenElement === stage;
      fullscreen.setAttribute('aria-label', t(on ? 'gear3d.viewer.exitFullscreen' : 'gear3d.viewer.fullscreen'));
      fullscreen.setAttribute('aria-pressed', String(on));
      // In full screen the card explains the part, so the panel (out of sight anyway) says nothing.
      info.hidden = on;
      follow();
    });
  } else {
    fullscreen.hidden = true;
  }
  const switches = {
    names: (on) => state.viewer?.setShowNames(on),
    jumper: (on) => state.viewer?.setJumper(on),
  };
  root.querySelectorAll('[data-switch]').forEach((input) => input.addEventListener('change', () => switches[input.dataset.switch](input.checked)));

  showInfo(null);
  return {
    state,
    select,
    showSelected,
    flapChanged,
    status(key) {
      status.hidden = !key;
      if (key) status.textContent = t(key);
    },
    /** Hands the page over to the 3D view, applying the switches as they are now. */
    attach(viewer) {
      state.viewer = viewer;
      follow();
      root.querySelectorAll('[data-switch]').forEach((input) => switches[input.dataset.switch](input.checked));
      root.querySelectorAll('[data-needs-3d]').forEach((node) => {
        node.disabled = false;
      });
      this.status(null);
    },
  };
}

async function init() {
  const locale = currentLocale(CONFIG);
  const t = createTranslator(await loadMessages(CONFIG.i18nPath, locale), locale);
  applyTranslations(document, t, 'gear3d.meta.title');
  mountSiteMenu(document.querySelector('[data-site-nav]'), t);
  mountSiteFooter(t);

  const root = document.querySelector('[data-gear3d]');
  const page = mountPage(root, t);
  const linked = decodeURIComponent(location.hash.slice(1));
  if (!webglWorks()) {
    page.status('gear3d.viewer.noWebgl');
    if (partById(linked)) page.showSelected(linked);
    return;
  }
  try {
    const { GearViewer } = await import('./viewer.js');
    const viewer = new GearViewer(root.querySelector('[data-view]'), {
      // On the drawing, the short name where the full one is long.
      names: Object.fromEntries(PARTS.map((p) => [p.id, t(`gear3d.parts.${p.id}.${messagesHave(t, `gear3d.parts.${p.id}.short`) ? 'short' : 'name'}`)])),
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      onSelect: (id) => page.showSelected(id),
      onFlap: (id, open) => page.flapChanged(id, open),
    });
    page.attach(viewer);
    if (partById(linked)) viewer.select(linked, { frame: true });
  } catch (error) {
    console.error(error);
    page.status('gear3d.viewer.noWebgl');
  }
}

init().catch((error) => console.error(error));
