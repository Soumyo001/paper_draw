/**
 * The stack of drawing layers. Only the active layer is shown and edited.
 *
 * Events:
 *  - `change`: layers were added or removed, or another one became active
 *  - `paint`: the pixels on show are out of date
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
    const canvas = Object.assign(document.createElement('canvas'), this.#size);
    const layer = {
      name: `Layer ${++this.#created}`,
      canvas,
      ctx: canvas.getContext('2d'),
      /** Everything drawn since the layer was last cleared; `ink` is null for the eraser. */
      strokes: [],
      get hasInk() {
        return this.strokes.some(({ ink, marks }) => ink && marks.length > 0);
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
    this.select(layer === this.active ? this.layers[Math.min(index, this.layers.length - 1)] : this.active);
  }

  clearActive() {
    const { canvas, ctx } = this.active;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.active.strokes = [];
    this.markPainted();
  }

  markPainted() {
    this.dispatchEvent(new Event('paint'));
  }
}
