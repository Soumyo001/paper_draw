/** Room around a mark for the widest brush, the eraser, in pixels. */
const MARGIN = 44;

/**
 * The numbers of the tiles that painting a mark can change. A mark goes from one UV
 * coordinate to another. Tiles are counted from the top left, row by row.
 */
export function* tilesUnder({ from, to }, { width, height }, { columns, rows }) {
  const column = (u, margin) => Math.floor(((u * width + margin) * columns) / width);
  const row = (v, margin) => Math.floor((((1 - v) * height + margin) * rows) / height);

  const left = Math.max(column(Math.min(from.x, to.x), -MARGIN), 0);
  const right = Math.min(column(Math.max(from.x, to.x), MARGIN), columns - 1);
  const top = Math.max(row(Math.max(from.y, to.y), -MARGIN), 0);
  const bottom = Math.min(row(Math.min(from.y, to.y), MARGIN), rows - 1);
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) yield y * columns + x;
  }
}

/**
 * Remembers which parts of a drawing changed, as tiles of a grid. Sending only those to
 * the GPU instead of the whole drawing is what keeps drawing smooth.
 */
export class DirtyTiles {
  #resolution;
  #grid;
  #dirty = new Set();
  #all = true;

  /** The columns and rows of the grid must divide the resolution evenly. */
  constructor(resolution, grid) {
    this.#resolution = resolution;
    this.#grid = grid;
    this.size = { width: resolution.width / grid.columns, height: resolution.height / grid.rows };
  }

  addAll() {
    this.#all = true;
  }

  /** Adds the tiles under a mark. */
  add(mark) {
    if (this.#all) return;
    for (const tile of tilesUnder(mark, this.#resolution, this.#grid)) this.#dirty.add(tile);
  }

  /** Returns the top left corners of the changed tiles, or 'all', and starts afresh. */
  take() {
    // Past this point, one large upload is cheaper than many small ones.
    const all = this.#all || this.#dirty.size > (this.#grid.columns * this.#grid.rows) / 3;
    const tiles = [...this.#dirty].map((i) => ({
      x: (i % this.#grid.columns) * this.size.width,
      y: Math.floor(i / this.#grid.columns) * this.size.height,
    }));
    this.#all = false;
    this.#dirty.clear();
    return all ? 'all' : tiles;
  }
}
