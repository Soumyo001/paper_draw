import { createSurface } from './surface.js';

/** Tools that leave nothing anyone can see. */
const UNSEEN = ['eraser', 'finger', 'secret'];

/**
 * The stack of drawing layers. Only the active layer is shown and edited.
 *
 * Events:
 *  - `change`: layers were added or removed, or another one became active
 *  - `remove`: `event.layer` was removed; it was at `event.index`
 *  - `paint`: the pixels on show are out of date, only around `event.mark` if there is one
 */
export class LayerStack extends EventTarget {
  #size;
  #created = 0;

  layers = [];
  active = null;

  constructor({ width, height, count }) {
    super();
    this.#size = { width, height };
    for (let i = 0; i < count; i++) this.#create();
    this.active = this.layers[0];
  }

  #create() {
    const layer = {
      name: `Layer ${++this.#created}`,
      ...createSurface(this.#size),
      /** The surface for secret ink, created when it is first needed; see `addSecret`. */
      secret: null,
      /** Everything done since the layer was last cleared, as `{ tool, marks }`; see `paintMark`. */
      strokes: [],
      /** Ink that hasn't dried yet; see `wet.js`. */
      wet: [],
      get hasInk() {
        return this.strokes.some(({ tool, marks }) => !UNSEEN.includes(tool) && marks.length > 0);
      },
    };
    this.layers.push(layer);
    return layer;
  }

  add() {
    this.select(this.#create());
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
    this.select(layer);
  }

  clearActive() {
    const { canvas, ctx } = this.active;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.active.strokes = [];
    this.active.wet = [];
    this.active.secret = null;
    this.markPainted();
  }

  /** Gives the active layer a surface for secret ink. */
  addSecret() {
    this.active.secret ??= createSurface(this.#size);
  }

  /** Call this after painting. Without the `mark` that was painted, the whole layer is redrawn. */
  markPainted(mark) {
    this.dispatchEvent(Object.assign(new Event('paint'), { mark }));
  }
}
