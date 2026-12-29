/** Room around a mark for the widest brush, the eraser, in pixels. */
const MARGIN = 44;

/**
 * Remembers which parts of a drawing changed, as tiles of a grid. Sending only those to
 * the GPU instead of the whole drawing is what keeps drawing smooth.
 */
export class DirtyTiles {
  #width;
  #height;
  #columns;
  #rows;
  #dirty = new Set();
  #all = true;

  /** The columns and rows must divide the size evenly. */
  constructor({ width, height }, columns, rows) {
    this.#width = width;
    this.#height = height;
    this.#columns = columns;
    this.#rows = rows;
    this.size = { width: width / columns, height: height / rows };
  }

  addAll() {
    this.#all = true;
  }

  /** Adds the tiles under a mark, given by the UV coordinates it goes between. */
  add({ from, to }) {
    if (this.#all) return;
    const { width, height } = this.size;
    const column = (u, margin) => Math.floor((u * this.#width + margin) / width);
    const row = (v, margin) => Math.floor(((1 - v) * this.#height + margin) / height);

    const right = Math.min(column(Math.max(from.x, to.x), MARGIN), this.#columns - 1);
    const bottom = Math.min(row(Math.min(from.y, to.y), MARGIN), this.#rows - 1);
    for (let y = Math.max(row(Math.max(from.y, to.y), -MARGIN), 0); y <= bottom; y++) {
      for (let x = Math.max(column(Math.min(from.x, to.x), -MARGIN), 0); x <= right; x++) {
        this.#dirty.add(y * this.#columns + x);
      }
    }
  }

  /** Returns the top left corners of the changed tiles, or 'all', and starts afresh. */
  take() {
    // Past this point, one large upload is cheaper than many small ones.
    const all = this.#all || this.#dirty.size > (this.#columns * this.#rows) / 3;
    const tiles = [...this.#dirty].map((i) => ({
      x: (i % this.#columns) * this.size.width,
      y: Math.floor(i / this.#columns) * this.size.height,
    }));
    this.#all = false;
    this.#dirty.clear();
    return all ? 'all' : tiles;
  }
}
