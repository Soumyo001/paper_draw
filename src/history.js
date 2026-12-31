import { paintMark } from './brush.js';
import { RESOLUTION, TILES } from './paper.js';
import { repaint } from './repaint.js';
import { tilesUnder } from './tiles.js';

/** How many bytes of old pixels are kept. Beyond this, undoing repaints from the strokes. */
const MAX_BYTES = 100_000_000;
const TILE = { width: RESOLUTION.width / TILES.columns, height: RESOLUTION.height / TILES.rows };
const SURFACE_BYTES = RESOLUTION.width * RESOLUTION.height * 4;

const surfacesOf = (layer) => (layer.secret ? [layer, layer.secret] : [layer]);

/**
 * Undoes and redoes strokes, cleared layers and deleted layers, in the order in which they
 * happened. Dispatches `change` when there is something else to undo or redo, and `undo` or `redo`
 * with the `stroke`, after that has happened to one.
 *
 * Entries are one of
 *  - `{ kind: 'stroke', layer, stroke, tiles }`, with the pixels of the tiles it changed
 *  - `{ kind: 'clear', layer, other }`, with what the layer is swapped with
 *  - `{ kind: 'delete', layer }`
 */
export class History extends EventTarget {
  #layers;
  #bin;
  #done = [];
  #undone = [];
  #stroke = null;
  /** Set while undoing or redoing, which mustn't be recorded itself. */
  #working = false;

  constructor(layers, bin) {
    super();
    this.#layers = layers;
    this.#bin = bin;
    layers.addEventListener('clear', ({ layer, before }) =>
      this.#record({ kind: 'clear', layer, other: before, bytes: SURFACE_BYTES * (before.secret ? 2 : 1) }),
    );
    layers.addEventListener('remove', ({ layer }) => this.#record({ kind: 'delete', layer, bytes: 0 }));
    // Layers can also be taken out of the bin by hand, or be given up for good.
    layers.addEventListener('restore', ({ layer }) => {
      if (this.#working) return;
      this.#done = this.#done.filter((entry) => entry.kind !== 'delete' || entry.layer !== layer);
      this.dispatchEvent(new Event('change'));
    });
    bin.addEventListener('discard', ({ layer }) => {
      const others = (entry) => entry.layer !== layer;
      this.#done = this.#done.filter(others);
      this.#undone = this.#undone.filter(others);
      this.dispatchEvent(new Event('change'));
    });
  }

  get canUndo() {
    return this.#done.length > 0 && !this.#stroke;
  }

  get canRedo() {
    return this.#undone.length > 0 && !this.#stroke;
  }

  /** Call this when a stroke begins, */
  beginStroke(layer, stroke) {
    this.#stroke = { kind: 'stroke', layer, stroke, tiles: new Map(), bytes: 0 };
  }

  /** before each of its marks is painted, */
  beforeMark(mark) {
    this.#keepTiles(this.#stroke, mark);
  }

  /** and when it ends. Strokes that painted nothing are dropped. */
  endStroke() {
    const entry = this.#stroke;
    if (!entry) return;
    this.#stroke = null;
    const { strokes } = entry.layer;
    if (entry.stroke.marks.length > 0) this.#record(entry);
    else if (strokes.at(-1) === entry.stroke) strokes.pop();
  }

  undo() {
    if (!this.canUndo) return;
    const entry = this.#done.pop();
    this.#undone.push(entry);
    this.#work(entry, () => {
      if (entry.kind === 'stroke') this.#undoStroke(entry);
      else if (entry.kind === 'clear') this.#swap(entry);
      else this.#bin.takeOut(entry.layer);
    });
    this.#announce('undo', entry);
  }

  redo() {
    if (!this.canRedo) return;
    const entry = this.#undone.pop();
    this.#done.push(entry);
    this.#work(entry, () => {
      if (entry.kind === 'stroke') this.#redoStroke(entry);
      else if (entry.kind === 'clear') this.#swap(entry);
      else this.#layers.remove(entry.layer);
    });
    this.#announce('redo', entry);
  }

  #announce(type, { stroke }) {
    if (stroke) this.dispatchEvent(Object.assign(new Event(type), { stroke }));
  }

  #work(entry, change) {
    this.#working = true;
    change();
    this.#working = false;
    // Show the layer where something happened. A deleted one is shown when it's back.
    const { layers, active } = this.#layers;
    if (entry.kind !== 'delete') {
      if (layers.includes(entry.layer) && entry.layer !== active) this.#layers.select(entry.layer);
      else this.#layers.markPainted();
    }
    this.dispatchEvent(new Event('change'));
  }

  #undoStroke({ layer, stroke, tiles }) {
    layer.strokes.pop();
    const marks = new Set(stroke.marks);
    layer.wet = layer.wet.filter(({ mark }) => !marks.has(mark));
    if (!tiles) return repaint(layer);
    for (const { x, y, pixels } of tiles.values()) {
      surfacesOf(layer).forEach(({ ctx }, i) => {
        if (pixels[i]) ctx.putImageData(pixels[i], x, y);
        else ctx.clearRect(x, y, TILE.width, TILE.height);
      });
    }
  }

  #redoStroke(entry) {
    const { layer, stroke } = entry;
    entry.tiles = new Map();
    entry.bytes = 0;
    stroke.marks.forEach((mark, i) => {
      this.#keepTiles(entry, mark);
      paintMark(layer, stroke.tool, mark, stroke.marks[i - 1]);
    });
    layer.strokes.push(stroke);
    this.#saveMemory();
  }

  /** Swaps a layer's contents from before and after it was cleared. */
  #swap(entry) {
    const { layer, other } = entry;
    const { canvas, ctx, secret, strokes } = layer;
    Object.assign(layer, other, { wet: [] });
    entry.other = { canvas, ctx, secret, strokes };
    if (!other.outdated) return;
    delete layer.outdated;
    if (other.hadSecret) this.#layers.addSecret(layer);
    delete layer.hadSecret;
    repaint(layer);
  }

  /** Keeps the pixels of the tiles a mark is about to change. */
  #keepTiles({ layer, tiles }, mark) {
    for (const index of tilesUnder(mark, RESOLUTION, TILES)) {
      if (tiles.has(index)) continue;
      const x = (index % TILES.columns) * TILE.width;
      const y = Math.floor(index / TILES.columns) * TILE.height;
      const pixels = surfacesOf(layer).map(({ ctx }) => ctx.getImageData(x, y, TILE.width, TILE.height));
      tiles.set(index, { x, y, pixels });
    }
  }

  #record(entry) {
    if (this.#working) return;
    this.#done.push(entry);
    this.#undone = [];
    this.#saveMemory();
    this.dispatchEvent(new Event('change'));
  }

  /** Lets go of the oldest pixels. The strokes stay, so these steps can still be undone. */
  #saveMemory() {
    let bytes = 0;
    for (const entry of [...this.#done, ...this.#undone].reverse()) {
      if (entry.kind === 'stroke' && entry.tiles) {
        entry.bytes = 0;
        for (const { pixels } of entry.tiles.values()) for (const { data } of pixels) entry.bytes += data.length;
      }
      bytes += entry.bytes;
      if (bytes > MAX_BYTES && entry.kind === 'stroke') entry.tiles = null;
      if (bytes > MAX_BYTES && entry.kind === 'clear') entry.other = this.#withoutPixels(entry.other);
    }
  }

  #withoutPixels(contents) {
    if (contents.outdated) return contents;
    // A fresh, empty surface takes no memory worth mentioning until it is painted on.
    const { strokes, secret } = contents;
    return { ...this.#layers.createContents(), secret: null, strokes, hadSecret: secret !== null, outdated: true };
  }
}
