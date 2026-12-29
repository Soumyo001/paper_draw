/** Pieces of a curve are about this long, in pixels, */
const PIECE_LENGTH = 10;
const MAX_PIECES = 16;
/** and pointer moves shorter than this are taken together. */
const MIN_MOVE = 1.5;

/**
 * Turns the points a pointer passes through into a smooth curve. Pointers report only so
 * many points per second, so straight lines between them show corners in fast strokes.
 */
export class Smoother {
  #size;
  #last;
  #end;

  constructor(start, size) {
    this.#size = size;
    this.#last = start;
    this.#end = start;
  }

  #distance(a, b) {
    return Math.hypot((a.x - b.x) * this.#size.width, (a.y - b.y) * this.#size.height);
  }

  /** Adds points and returns the points of the curve so far, from where it last ended. */
  add(points) {
    const curve = [this.#end];
    for (const point of points) {
      if (this.#distance(this.#last, point) < MIN_MOVE) continue;
      // Curves run between the middles of the lines, bending at the points themselves.
      const start = this.#end;
      const end = this.#last.clone().lerp(point, 0.5);
      const length = this.#distance(start, this.#last) + this.#distance(this.#last, end);
      const pieces = Math.min(Math.max(Math.ceil(length / PIECE_LENGTH), 1), MAX_PIECES);
      for (let i = 1; i <= pieces; i++) {
        const t = i / pieces;
        const bend = this.#last.clone();
        curve.push(start.clone().lerp(bend, t).lerp(bend.lerp(end, t), t));
      }
      this.#end = end;
      this.#last = point;
    }
    return curve;
  }

  /** Returns the last piece, up to the pointer itself. */
  finish() {
    return [this.#end, this.#last];
  }
}
