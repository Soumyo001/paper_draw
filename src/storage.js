import { Vector2 } from 'three';
import { plateNamed, rememberPlate } from './plates.js';
import { platesIn } from './pencil.js';
import { repaintGently } from './repaint.js';
import { rememberScrap, scrapNamed, scrapsIn, usesSecret } from './scrap.js';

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

/** Plates as they are saved, with their names. */
const toPlates = (names) => names.map((name) => ({ name, ...plateNamed(name) }));

/** Pieces that were glued down, as they are saved. What they are painted with is made again. */
const toScraps = (names) =>
  names.map((name) => {
    const { width, height, outline, image, secret } = scrapNamed(name);
    return { name, width, height, outline, image, secret };
  });

/**
 * Keeps the layers in the browser's own database, so they are still there after the page
 * was closed. Dispatches `change` when `state` changes.
 */
export class Storage extends EventTarget {
  #layers;
  /** The pictures that people have put into the drawer. */
  #collection;
  #savedNames = null;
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

  /**
   * Loads what was saved last time into the layers, and saves every change from then on. Large
   * drawings take a while: `onProgress` is called with how much is done, from 0 to 1.
   */
  async start(layers, collection, onProgress) {
    this.#layers = layers;
    this.#collection = collection;
    try {
      if (!(await this.#claim())) return this.#setState('elsewhere');
      this.#database = await openDatabase();
      await this.#load(onProgress);
    } catch (error) {
      console.error(error);
      return this.#setState('failed');
    }

    for (const type of ['change', 'paint', 'rename', 'loose']) layers.addEventListener(type, () => this.#schedule());
    collection.addEventListener('change', () => this.#schedule());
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

  async #load(onProgress) {
    const transaction = this.#database.transaction(['desk', 'layers']);
    const desk = await promise(transaction.objectStore('desk').get('desk'));
    if (!desk) return;
    const plates = (await promise(transaction.objectStore('desk').get('plates'))) ?? [];
    plates.forEach(rememberPlate);
    this.#collection.set(plates.map(({ name }) => name));
    this.#savedNames = this.#collection.names;

    const store = transaction.objectStore('layers');
    const contents = await Promise.all(desk.order.map((key) => promise(store.get(key))));

    const total = contents.flatMap((saved) => saved?.strokes ?? []).reduce((sum, { data }) => sum + data.length / FIELDS, 0);
    let painted = 0;
    const count = (marks) => onProgress?.((painted += marks) / total);

    const layers = [];
    for (const [i, saved] of contents.entries()) {
      if (!saved) continue;
      const layer = this.#layers.create(saved.name);
      // Drawings from before there were plates have none.
      saved.plates?.forEach(rememberPlate);
      await Promise.all((saved.scraps ?? []).map(rememberScrap));
      layer.origin = saved.origin ?? null;
      layer.strokes = saved.strokes.map(decode);
      if (layer.strokes.some(({ tool }) => usesSecret(tool))) this.#layers.addSecret(layer);
      await repaintGently(layer, count);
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
        const strokes = this.#strokesOf(layer).filter(({ marks }) => marks.length > 0);
        // Every drawing has its own copy of the plates it needs, so they can leave the drawer.
        const plates = toPlates(platesIn(strokes));
        const { name, origin } = layer;
        store.put({ name, origin, strokes: strokes.map((stroke) => this.#encode(stroke)), plates, scraps: toScraps(scrapsIn(strokes)) }, key);
        signatures.push([layer, signature]);
      }
      return key;
    });
    transaction.objectStore('desk').put({ order, active: layers.indexOf(active), created }, 'desk');
    const { names } = this.#collection;
    if (names !== this.#savedNames) transaction.objectStore('desk').put(toPlates(names), 'plates');
    this.#savedNames = names;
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
      this.#savedNames = null;
      throw error;
    }
    this.#setState('saved');
  }

  /** The strokes of a layer, and what lies loose on it, as if that were glued down. */
  #strokesOf(layer) {
    const { active, loose } = this.#layers;
    return loose && layer === active ? [...layer.strokes, loose] : layer.strokes;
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
  #signature(layer) {
    const { name, strokes } = layer;
    const last = this.#strokesOf(layer).at(-1);
    return { name, strokes, count: strokes.length, last, marks: last?.marks.length };
  }

  #setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.dispatchEvent(new Event('change'));
  }
}
