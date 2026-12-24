/**
 * Just enough of a browser page for the freefall simulator's 3D scene (js/freefall/3d/scene.js) and its
 * view to run in Node: the scene's box, events with every listener counted, observers that a test fires
 * by hand (they tell only about what they were asked to watch), pictures that "load" (each knows its
 * address), canvases that note what is copied onto them, and the jumper's files read from the disk.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

/** Something events are listened for on. */
export class Target {
  constructor(name) {
    this.name = name;
    this.listeners = new Map();
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }

  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }

  /** Tells every listener, as the browser would. */
  dispatch(type, more = {}) {
    const event = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...more };
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn.call(this, event);
    return event;
  }

  /** How many listeners there are, of one type or in all. */
  count(type) {
    if (type) return this.listeners.get(type)?.size ?? 0;
    return [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0);
  }
}

/** Takes anything asked of it (a canvas's 2D drawing: the gear page draws its altimeter's dial with one). */
const nothing = new Proxy(function () {}, { get: () => nothing, apply: () => nothing, set: () => true });
/** A canvas's 2D drawing: it takes anything, and notes on the canvas each picture copied onto it (`copied`). */
const drawingOn = (canvas) => new Proxy(function () {}, {
  get: (target, name) => (name === 'drawImage' ? (...asked) => { canvas.copied.push(asked); } : nothing),
  apply: () => nothing,
  set: () => true,
});

/**
 * Puts a new, empty page in place, as the globals the scripts look for.
 * @param {object} [faults] What goes wrong on this page.
 * @param {(address: string) => boolean} [faults.missing] The files that do not arrive.
 * @param {boolean} [faults.noPictures] The jumper's pictures fail to load.
 * @returns {object} The page: its scene box (`host`), the layer that lies above the canvas (`over`), the
 *   window and document, and what was asked of it (`observers`, `queries`, `fetched`, `pictures`).
 */
export function installPage(faults = {}) {
  const page = { observers: [], queries: [], fetched: [], pictures: [] };
  class Canvas extends Target {
    constructor() {
      super('canvas');
      Object.assign(this, { width: 300, height: 150, parent: null, attributes: {}, className: '', copied: [] });
    }

    setAttribute(name, value) { this.attributes[name] = value; }

    getContext(kind) { return kind === '2d' ? drawingOn(this) : null; }

    remove() {
      if (!this.parent) return;
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
    }
  }
  class Picture extends Target {
    constructor() {
      super('img');
      Object.assign(this, { width: 64, height: 64 });
    }

    set src(address) {
      this.address = String(address);
      page.pictures.push(String(address));
      setTimeout(() => this.dispatch(faults.noPictures ? 'error' : 'load'), 0);
    }

    decode() { return Promise.resolve(); }
  }
  const document = Object.assign(new Target('document'), {
    hidden: false,
    createElement: (tag) => (tag === 'canvas' ? new Canvas() : { tag }),
    createElementNS: (space, tag) => (tag === 'img' ? new Picture() : new Canvas()),
  });
  const window = Object.assign(new Target('window'), {
    devicePixelRatio: 2,
    matchMedia(media) {
      const query = Object.assign(new Target('media query'), { media, matches: true });
      page.queries.push(query);
      return query;
    },
  });
  class Observer {
    constructor(callback) {
      Object.assign(this, { callback, targets: [], asked: [], connected: true, kind: new.target.name });
      page.observers.push(this);
    }

    observe(target) {
      this.targets.push(target);
      this.asked.push(target);
    }

    disconnect() {
      this.connected = false;
      this.targets = [];
    }

    /**
     * The browser tells the observer about the scene's box (a test calls this). It has something to tell
     * only if the observer was asked to watch that box; and a real browser may still tell what it noted
     * before disconnect().
     */
    fire(entries) {
      if (this.asked.includes(host)) this.callback(entries, this);
    }
  }
  class ResizeObserver extends Observer {}
  class IntersectionObserver extends Observer {}
  const classes = new Set();
  const host = {
    name: 'scene',
    children: [{ name: 'drawing' }],
    clientWidth: 400,
    clientHeight: 260,
    classes,
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: (name) => classes.has(name) },
    insertBefore(node, before) {
      const at = before === null ? this.children.length : this.children.indexOf(before);
      if (at < 0) throw new Error('insertBefore: the node to go before is not in the box');
      this.children.splice(at, 0, node);
      node.parent = this;
    },
  };
  const over = { name: 'over' };
  host.children.push(over);
  Object.assign(globalThis, { document, window, ResizeObserver, IntersectionObserver, location: { search: '' } });
  globalThis.fetch = async (address) => {
    const url = String(address);
    page.fetched.push(url);
    if (faults.missing?.(url)) return { ok: false, status: 404 };
    const bytes = await readFile(fileURLToPath(url.split('?')[0]));
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(bytes.toString('utf8')),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
  };
  return { ...page, document, window, host, over };
}
