/**
 * Entry point for equipamento.html, the rig in 3D: the texts, the site menu and footer, the parts
 * list, the info panel and the controls, then the 3D view (viewer.js), loaded once the page shows
 * and only where the browser can draw 3D. Without it, the parts list and the info panel still work.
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
  const status = root.querySelector('[data-status]');
  const buttons = new Map();

  // The parts list, by group; a part's button highlights it in 3D (hover, focus) and selects it (click).
  const groups = root.querySelector('[data-part-groups]');
  for (const group of GROUPS) {
    const section = el('div', 'g3-group');
    section.append(el('h3', 'g3-group-title', t(`gear3d.groups.${group}`)));
    const list = el('ul', 'g3-group-list');
    for (const part of PARTS.filter((p) => p.group === group)) {
      const item = el('li');
      const button = el('button', 'g3-part', name(part.id));
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => select(part.id, { frame: true }));
      for (const [on, id] of [['pointerenter', part.id], ['focus', part.id], ['pointerleave', null], ['blur', null]]) {
        button.addEventListener(on, () => state.viewer?.setHovered(id));
      }
      buttons.set(part.id, button);
      item.append(button);
      list.append(item);
    }
    section.append(list);
    groups.append(section);
  }

  function select(id, options) {
    if (state.viewer) {
      state.viewer.select(id, options);
      // From the list on a phone, the view may be scrolled away: bring it back to see the part.
      const view = root.querySelector('[data-view]').getBoundingClientRect();
      if (view.top < 0 || view.bottom > innerHeight) root.querySelector('[data-stage]').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    } else {
      showSelected(id);
    }
  }

  function showSelected(id) {
    state.selected = id;
    for (const [partId, button] of buttons) button.setAttribute('aria-pressed', String(partId === id));
    history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search);
    showInfo(id);
  }

  /** The info panel: the part's group, name, what it does, its flap, and links to learn more. */
  function showInfo(id) {
    info.replaceChildren();
    if (!id) {
      info.append(el('p', 'g3-info-empty', t('gear3d.info.empty')));
      return;
    }
    const part = partById(id);
    info.append(el('p', 'g3-info-group', t(`gear3d.groups.${part.group}`)), el('h2', 'g3-info-name', name(id)));
    const text = el('p', 'g3-info-text');
    renderRich(text, t(`gear3d.parts.${id}.text`), t);
    info.append(text);
    const under = flapOf(id);
    if (under) info.append(el('p', 'g3-info-note', t('gear3d.info.under', { flap: name(under) })));
    const actions = el('div', 'g3-info-actions');
    const flapId = part.flap ? id : null;
    if (flapId) {
      const toggle = el('button', 'g3-button', t(state.flaps[flapId] ? 'gear3d.info.close' : 'gear3d.info.open'));
      toggle.type = 'button';
      toggle.dataset.flapToggle = flapId;
      toggle.addEventListener('click', () => state.viewer?.toggleFlap(flapId));
      toggle.disabled = !state.viewer;
      actions.append(toggle);
    }
    if (part.glossary) actions.append(Object.assign(el('a', 'g3-link', t('gear3d.info.glossary')), { href: glossaryLink(part) }));
    if (part.page) actions.append(Object.assign(el('a', 'g3-link', t(`gear3d.info.pages.${part.page}`)), { href: part.page }));
    if (actions.children.length) info.append(actions);
  }

  function flapChanged(id, open) {
    state.flaps[id] = open;
    const toggle = info.querySelector(`[data-flap-toggle="${id}"]`);
    if (toggle) toggle.textContent = t(open ? 'gear3d.info.close' : 'gear3d.info.open');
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
  const fullscreen = root.querySelector('[data-action="fullscreen"]');
  if (document.fullscreenEnabled && stage.requestFullscreen) {
    fullscreen.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()));
    document.addEventListener('fullscreenchange', () => {
      const on = document.fullscreenElement === stage;
      fullscreen.setAttribute('aria-label', t(on ? 'gear3d.viewer.exitFullscreen' : 'gear3d.viewer.fullscreen'));
      fullscreen.setAttribute('aria-pressed', String(on));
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
