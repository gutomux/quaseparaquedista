/**
 * Just enough of a browser page for the freefall simulator's own script (js/freefall/main.js) to run in
 * Node as it is, with the view it builds: elements that keep what is set on them, a storage, a clock, and
 * the browser's frames and idle moments, which a test hands out one by one.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

class ClassList {
  constructor() { this.names = new Set(); }

  toggle(name, on = !this.names.has(name)) {
    if (on) this.names.add(name);
    else this.names.delete(name);
    return Boolean(on);
  }

  add(...names) { for (const name of names) this.names.add(name); }

  remove(...names) { for (const name of names) this.names.delete(name); }

  contains(name) { return this.names.has(name); }
}

/** An element: what the simulator's view sets on it can be read back, and its listeners can be told. */
export class Element {
  constructor(tag) {
    Object.assign(this, {
      tag, children: [], attributes: new Map(), dataset: {}, listeners: new Map(), classList: new ClassList(), className: '', textContent: '', hidden: false, type: '',
    });
  }

  setAttribute(name, value) { this.attributes.set(name, String(value)); }

  getAttribute(name) { return this.attributes.get(name) ?? null; }

  append(...nodes) {
    for (const node of nodes) {
      const at = this.children.indexOf(node);
      if (at >= 0) this.children.splice(at, 1);
      this.children.push(node);
    }
  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }

  /** The first child of that kind (the view asks an element only for a tag). */
  querySelector(tag) { return this.children.find((child) => child.tag === tag) ?? null; }

  get offsetWidth() { return 0; }

  /** The browser tells every listener. */
  dispatch(type, event = {}) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn(event); }
}

/**
 * Puts a new page in place, as the globals the simulator's script looks for.
 * @param {object} [options]
 * @param {boolean} [options.reducedMotion] The system asks for reduced motion.
 * @param {Array<[string, string]>} [options.stored] What the browser's storage holds.
 * @param {string} [options.ready] The document's readyState ('complete': the page has loaded).
 * @param {string} [options.lang] The page's language, as its <html lang> says it.
 * @returns {object} The page. clock: what performance.now() answers. frames: what was asked through
 *   requestAnimationFrame and has not run yet. idle: what was asked through requestIdleCallback. loads:
 *   the listeners on the window. store: the storage. asked: every list of elements the script asked for.
 */
export function installSimulatorPage({ reducedMotion = false, stored = [], ready = 'complete', lang = 'pt-BR' } = {}) {
  const page = { clock: 1000, frames: [], idle: [], loads: [], store: new Map(stored), asked: [], named: new Map() };
  const document = {
    documentElement: { lang },
    readyState: ready,
    /** One element for each name the script asks for, made when it is first asked for. */
    querySelector(selector) {
      if (!page.named.has(selector)) page.named.set(selector, new Element(selector));
      return page.named.get(selector);
    },
    /** A list of elements: this page has none (texts to translate, and the boxes main.js writes into when its start fails). */
    querySelectorAll(selector) {
      page.asked.push(selector);
      return [];
    },
    createElement: (tag) => new Element(tag),
    createElementNS: (space, tag) => new Element(tag),
  };
  const window = { matchMedia: (media) => ({ media, matches: /prefers-reduced-motion/.test(media) && reducedMotion }) };
  const storage = { getItem: (key) => page.store.get(key) ?? null, setItem: (key, value) => { page.store.set(key, String(value)); } };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: storage });
  Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: () => page.clock });
  Object.assign(globalThis, {
    document,
    window,
    requestAnimationFrame: (fn) => page.frames.push(fn),
    requestIdleCallback: (fn, options) => page.idle.push([fn, options]),
    addEventListener: (type, fn, options) => page.loads.push([type, fn, options]),
  });
  // The page's texts are read from the disk.
  globalThis.fetch = async (address) => {
    const text = await readFile(fileURLToPath(String(address).split('?')[0]), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) };
  };
  return Object.assign(page, {
    document,
    /** The element the script knows by this name. */
    el: (selector) => document.querySelector(selector),
    /**
     * The screen draws a frame: everything asked for since the last one runs, with the screen's time.
     * @param {number} [gap] Milliseconds since the frame before.
     * @returns {number} How many frames of the page ran.
     */
    screenFrame(gap = 1000 / 60) {
      page.clock += gap;
      const asked = page.frames.splice(0);
      for (const fn of asked) fn(page.clock);
      return asked.length;
    },
    /** A click on the element of that name. */
    click: (selector) => document.querySelector(selector).dispatch('click'),
    /** A click on one of the position buttons (the view listens on the box they are in). */
    press: (id) => document.querySelector('#controls').dispatch('click', { target: { closest: () => ({ dataset: { control: id } }) } }),
  });
}
