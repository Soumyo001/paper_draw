import { createSurface } from './surface.js';

/** Tools that leave nothing anyone can see. */
const UNSEEN = ['eraser', 'finger', 'secret', 'cut'];

/**
 * The stack of drawing layers. Only the active layer is shown and edited.
 *
 * Events:
 *  - `change`: layers were added or removed, or another one became active
 *  - `remove`: `event.layer` was removed; it was at `event.index`
 *  - `restore`: `event.layer` was put back, or added from elsewhere
 *  - `clear`: `event.layer` was cleared; `event.before` is what it contained
 *  - `rename`: a layer got another name
 *  - `loose`: something was cut out, moved, or glued down
 *  - `paint`: the pixels on show are out of date, only around `event.mark` if there is one
 */
export class LayerStack extends EventTarget {
  #size;
  #created = 0;

  layers = [];
  active = null;
  /** The stroke that would glue down what lies loose on the active layer, or null; see `loose.js`. */
  loose = null;

  constructor({ width, height, count }) {
    super();
    this.#size = { width, height };
    for (let i = 0; i < count; i++) this.layers.push(this.create());
    this.active = this.layers[0];
  }

  /** Creates a layer that isn't part of the stack yet; `restore` puts it in. */
  create(name) {
    const layer = {
      name: name || `Layer ${++this.#created}`,
      ...this.createContents(),
      /** The surface for secret ink, created when it is first needed; see `addSecret`. */
      secret: null,
      /** Ink that hasn't dried yet; see `wet.js`. */
      wet: [],
      /** The key of the paper plane it came with, which a reply needs, or null. */
      origin: null,
      get hasInk() {
        return this.strokes.some(({ tool, marks }) => !UNSEEN.includes(tool.split(':')[0]) && marks.length > 0);
      },
    };
    return layer;
  }

  /** What an empty layer contains: a surface, and the strokes that were painted on it. */
  createContents() {
    return {
      ...createSurface(this.#size),
      /** Everything done since the layer was last cleared, as `{ tool, marks }`, where `tool` is what `paintMark` takes. */
      strokes: [],
    };
  }

  /** How many layers have been numbered so far. */
  get created() {
    return this.#created;
  }

  /** Replaces the whole stack by layers that were made with `create`. */
  replaceAll(layers, active, created) {
    this.layers = layers;
    this.#created = created;
    this.select(active);
  }

  rename(layer, name) {
    layer.name = name;
    this.dispatchEvent(new Event('rename'));
  }

  add() {
    const layer = this.create();
    this.layers.push(layer);
    this.select(layer);
  }

  select(layer) {
    this.active = layer;
    this.dispatchEvent(new Event('change'));
    this.markPainted();
  }

  /** Removes a layer; the last remaining one is always kept. */
  remove(layer) {
    const index = this.layers.indexOf(layer);
    if (index === -1 || this.layers.length === 1) return;
    this.layers.splice(index, 1);
    this.dispatchEvent(Object.assign(new Event('remove'), { layer, index }));
    this.select(layer === this.active ? this.layers[Math.min(index, this.layers.length - 1)] : this.active);
  }

  /** Puts a removed layer back where it was, as far as that place still exists. */
  restore(layer, index) {
    this.layers.splice(Math.min(index, this.layers.length), 0, layer);
    this.dispatchEvent(Object.assign(new Event('restore'), { layer }));
    this.select(layer);
  }

  clearActive() {
    const layer = this.active;
    if (layer.strokes.length === 0) return;
    const { canvas, ctx, secret, strokes } = layer;
    Object.assign(layer, this.createContents(), { secret: null, wet: [] });
    this.dispatchEvent(Object.assign(new Event('clear'), { layer, before: { canvas, ctx, secret, strokes } }));
    this.markPainted();
  }

  /** Gives a layer a surface for secret ink. */
  addSecret(layer = this.active) {
    layer.secret ??= createSurface(this.#size);
  }

  /** Remembers what lies loose on the active layer, so that it's saved too. */
  setLoose(stroke) {
    if (stroke === this.loose) return;
    this.loose = stroke;
    this.dispatchEvent(new Event('loose'));
  }

  /** Call this after painting. Without the `mark` that was painted, the whole layer is redrawn. */
  markPainted(mark) {
    this.dispatchEvent(Object.assign(new Event('paint'), { mark }));
  }
}
