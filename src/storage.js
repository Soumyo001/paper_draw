import { Vector2 } from 'three';
import { repaintGently } from './repaint.js';

const DATABASE = 'paper-draw';
/** Changes are saved once the user has paused for this long, in ms, */
const PAUSE = 250;
/** but never later than this. */
const MAX_WAIT = 5000;
/** Numbers per mark: from, to, speed, strength and seconds. */
const FIELDS = 7;

const promise = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (transaction) =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });

function openDatabase() {
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('layers');
    request.result.createObjectStore('desk');
  };
  return promise(request);
}

/** Marks as plain numbers, which take a tenth of the space of objects. */
function encode({ tool, marks }) {
  const data = new Float64Array(marks.length * FIELDS);
  marks.forEach(({ from, to, speed, strength = 0, seconds }, i) => {
    data.set([from.x, from.y, to.x, to.y, speed, strength, seconds], i * FIELDS);
  });
  return { tool, data };
}

function decode({ tool, data }) {
  const marks = [];
  for (let i = 0; i < data.length; i += FIELDS) {
    const [x0, y0, x1, y1, speed, strength, seconds] = data.subarray(i, i + FIELDS);
    marks.push({ from: new Vector2(x0, y0), to: new Vector2(x1, y1), speed, strength, seconds });
  }
  return { tool, marks };
}

/**
 * Keeps the layers in the browser's own database, so they are still there after the page
 * was closed. Dispatches `change` when `state` changes.
 */
export class Storage extends EventTarget {
  #layers;
  #database = null;
  #keys = new WeakMap();
  #nextKey = 1;
  /** What was saved last of every layer, to skip the ones that haven't changed. */
  #saved = new WeakMap();
  #encoded = new WeakMap();
  /** The layers at the time of the last save. */
  #lastOrder = [];
  #timer = null;
  #waitingSince = null;

  /** 'saved', 'elsewhere' (open in another tab, which does the saving) or 'failed'. */
  state = 'saved';

  /** Loads what was saved last time into the layers, and saves every change from then on. */
  async start(layers) {
    this.#layers = layers;
    try {
      if (!(await this.#claim())) return this.#setState('elsewhere');
      this.#database = await openDatabase();
      await this.#load();
    } catch (error) {
      console.error(error);
      return this.#setState('failed');
    }

    for (const type of ['change', 'paint', 'rename']) layers.addEventListener(type, () => this.#schedule());
    // This is the last chance before a page is closed, or put away on a phone.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.#timer) this.#save();
    });
    window.addEventListener('pagehide', () => this.#timer && this.#save());
  }

  /** Only one tab may save, or they would overwrite each other's drawings. */
  #claim() {
    if (!navigator.locks) return Promise.resolve(true);
    return new Promise((resolve) => {
      navigator.locks.request(DATABASE, { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        // The lock is held for as long as this promise is pending: until the page closes.
        return lock && new Promise(() => {});
      });
    });
  }

  async #load() {
    const transaction = this.#database.transaction(['desk', 'layers']);
    const desk = await promise(transaction.objectStore('desk').get('desk'));
    if (!desk) return;
    const store = transaction.objectStore('layers');
    const contents = await Promise.all(desk.order.map((key) => promise(store.get(key))));

    const layers = [];
    for (const [i, saved] of contents.entries()) {
      if (!saved) continue;
      const layer = this.#layers.create(saved.name);
      layer.strokes = saved.strokes.map(decode);
      if (layer.strokes.some(({ tool }) => tool === 'secret')) this.#layers.addSecret(layer);
      await repaintGently(layer);
      layers.push(layer);
      this.#keys.set(layer, desk.order[i]);
      this.#saved.set(layer, this.#signature(layer));
      layer.strokes.forEach((stroke, n) => this.#encoded.set(stroke, saved.strokes[n]));
    }
    this.#nextKey = Math.max(...desk.order, 0) + 1;
    this.#lastOrder = [...layers];
    if (layers.length > 0) this.#layers.replaceAll(layers, layers[desk.active] ?? layers[0], desk.created);
  }

  #schedule() {
    this.#waitingSince ??= Date.now();
    clearTimeout(this.#timer);
    const wait = Math.min(PAUSE, Math.max(this.#waitingSince + MAX_WAIT - Date.now(), 0));
    this.#timer = setTimeout(() => this.#save(), wait);
  }

  #save() {
    clearTimeout(this.#timer);
    this.#timer = null;
    this.#waitingSince = null;
    // Nothing may be waited for here: when the page is closing, there is no later.
    this.#write().catch((error) => {
      console.error(error);
      this.#setState('failed');
    });
  }

  async #write() {
    const { layers, active, created } = this.#layers;
    const transaction = this.#database.transaction(['desk', 'layers'], 'readwrite');
    const store = transaction.objectStore('layers');

    const signatures = [];
    const order = layers.map((layer) => {
      if (!this.#keys.has(layer)) this.#keys.set(layer, this.#nextKey++);
      const key = this.#keys.get(layer);
      const signature = this.#signature(layer);
      const before = this.#saved.get(layer);
      if (!before || Object.keys(signature).some((part) => signature[part] !== before[part])) {
        const strokes = layer.strokes.filter(({ marks }) => marks.length > 0);
        store.put({ name: layer.name, strokes: strokes.map((stroke) => this.#encode(stroke)) }, key);
        signatures.push([layer, signature]);
      }
      return key;
    });
    transaction.objectStore('desk').put({ order, active: layers.indexOf(active), created }, 'desk');
    // Deleted layers go from the database. If they come back, they must be saved again.
    for (const layer of this.#lastOrder) {
      if (layers.includes(layer)) continue;
      store.delete(this.#keys.get(layer));
      this.#saved.delete(layer);
    }
    for (const [layer, signature] of signatures) this.#saved.set(layer, signature);
    this.#lastOrder = [...layers];

    // Without this, the browser first reports back to the page, which may be gone by then.
    transaction.commit();
    try {
      await finished(transaction);
    } catch (error) {
      // Nothing of this was saved, so everything has to be written next time.
      for (const layer of layers) this.#saved.delete(layer);
      throw error;
    }
    this.#setState('saved');
  }

  /** Finished strokes never change, so they are only converted once. */
  #encode(stroke) {
    const known = this.#encoded.get(stroke);
    if (known?.data.length === stroke.marks.length * FIELDS) return known;
    const encoded = encode(stroke);
    this.#encoded.set(stroke, encoded);
    return encoded;
  }

  /** Two signatures of a layer are equal if nothing about it has changed in between. */
  #signature({ name, strokes }) {
    const last = strokes.at(-1);
    return { name, strokes, count: strokes.length, last, marks: last?.marks.length };
  }

  #setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.dispatchEvent(new Event('change'));
  }
}
