/**
 * Lays a flat rectangle onto four corners on the screen, given clockwise from the top left.
 * It works both ways: `toScreen` for drawing things, `toSheet` for the pointer.
 */
export class Perspective {
  #m;

  constructor({ width, height }, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
    const [dx1, dx2, sx] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
    const [dy1, dy2, sy] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
    const determinant = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / determinant;
    const h = (dx1 * sy - sx * dy1) / determinant;
    this.#m = [
      ...[(x1 - x0 + g * x1) / width, (x3 - x0 + h * x3) / height, x0],
      ...[(y1 - y0 + g * y1) / width, (y3 - y0 + h * y3) / height, y0],
      ...[g / width, h / height],
    ];
  }

  /** For an element's `transform`, with its origin in the top left corner. */
  get css() {
    const [a, b, c, d, e, f, g, h] = this.#m;
    return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1]})`;
  }

  toScreen([x, y]) {
    const [a, b, c, d, e, f, g, h] = this.#m;
    const depth = g * x + h * y + 1;
    return [(a * x + b * y + c) / depth, (d * x + e * y + f) / depth];
  }

  toSheet([x, y]) {
    const [a, b, c, d, e, f, g, h] = this.#m;
    const [p, q, r] = [a - g * x, b - h * x, x - c];
    const [s, t, u] = [d - g * y, e - h * y, y - f];
    const determinant = p * t - q * s;
    return [(r * t - q * u) / determinant, (p * u - r * s) / determinant];
  }
}
