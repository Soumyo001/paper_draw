import { isPlate } from './plates.js';
import { reliefOf } from './relief.js';

const GRAPHITE = [52, 52, 58];
/** Sizes are in pixels of a 1024px wide drawing. */
const REFERENCE_WIDTH = 1024;
export const POINT = 1.5;
export const SIDE = 12;
const GRAIN = 256;

/** Drawn slowly, a pencil makes a fine line. In a hurry it lies on its side, which shades. */
export const pencilRadius = (speed) => Math.min(Math.max(POINT + (speed - 1) * 1.2, POINT), SIDE);
/** The speed that gives a line of this radius. */
export const pencilSpeed = (radius) => (radius - POINT) / 1.2 + 1;

/**
 * What a pencil stroke is recorded as: `pencil`, followed by the things under the paper, with
 * the pixels of the drawing they are centred on: `pencil:coin,612,500;leaf,1400,700`.
 */
export const pencilInk = (things) =>
  ['pencil', things.map(({ name, x, y }) => `${name},${x},${y}`).join(';')].filter(Boolean).join(':');

export const isPencil = (ink) => ink.startsWith('pencil');

/** The things in the ink of a pencil. */
export function thingsIn(ink) {
  const [, things] = ink.split(':');
  if (!things) return [];
  return things.split(';').map((thing) => {
    const [name, x, y] = thing.split(',');
    return { name, x: Number(x), y: Number(y) };
  });
}

/** The names of people's own pictures that strokes were drawn over. */
export function platesIn(strokes) {
  const names = strokes.flatMap(({ tool }) => (isPencil(tool) ? thingsIn(tool).map(({ name }) => name) : []));
  return [...new Set(names.filter(isPlate))];
}

/** The tooth of the paper, a tile that repeats: 0 is a dent that graphite can't reach, 1 a hill. */
const grain = (() => {
  let seed = 11;
  const random = () => {
    // A fixed series of numbers, as the same marks must always give the same drawing.
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const noise = Float32Array.from({ length: GRAIN * GRAIN }, random);
  const at = (x, y) => noise[(y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))];
  return noise.map((value, i) => {
    const [x, y] = [i % GRAIN, Math.floor(i / GRAIN)];
    return (value * 2 + at(x + 1, y) + at(x, y + 1) + at(x - 1, y) + at(x, y - 1)) / 6;
  });
})();

/** Paints a mark of a pencil: graphite collects on the paper where it is pushed up. */
export function pencilLine({ canvas, ctx }, from, to, speed, ink) {
  const scale = canvas.width / REFERENCE_WIDTH;
  const radius = pencilRadius(speed);
  const reach = radius * scale;
  // On its side, the pencil presses less.
  const lying = (radius - POINT) / (SIDE - POINT);
  const pressure = 1 - 0.3 * lying;
  const depth = 0.41 * (1 - lying);

  const [x0, y0] = [from.x * canvas.width, (1 - from.y) * canvas.height];
  const [dx, dy] = [to.x * canvas.width - x0, (1 - to.y) * canvas.height - y0];
  const length = Math.hypot(dx, dy);
  // Two short marks leave as much as a long one.
  const share = 1 - 0.5 ** (length / (reach * 0.7) + 0.1);

  const left = Math.floor(Math.min(x0, x0 + dx) - reach);
  const top = Math.floor(Math.min(y0, y0 + dy) - reach);
  const width = Math.ceil(Math.abs(dx) + reach * 2) + 2;
  const height = Math.ceil(Math.abs(dy) + reach * 2) + 2;
  const image = ctx.getImageData(left, top, width, height);
  const { data } = image;

  const things = thingsIn(ink).map(({ name, x, y }) => {
    const { size, touch } = reliefOf(name);
    return { size, touch, left: Math.round(x - size / 2), top: Math.round(y - size / 2) };
  });

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const [x, y] = [left + column, top + row];
      const along = ((x - x0) * dx + (y - y0) * dy) / (length * length || 1);
      const t = Math.min(Math.max(along, 0), 1);
      const away = Math.hypot(x - x0 - dx * t, y - y0 - dy * t) / reach;
      if (away >= 1) continue;

      let touch = 0.5;
      for (const thing of things) {
        const [u, v] = [x - thing.left, y - thing.top];
        if (u >= 0 && v >= 0 && u < thing.size && v < thing.size) touch += thing.touch[v * thing.size + u] - 0.5;
      }
      const tooth = grain[(y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))];
      // The harder it touches, the deeper into the dents it reaches.
      const filled = Math.min(Math.max((tooth - 0.72 + depth + touch * 0.62) * 3.4, 0), 1);
      const most = filled * Math.min(0.25 + depth + touch * 0.75, 1) * pressure * (1 - away ** 4);

      const i = (row * width + column) * 4;
      const before = data[i + 3] / 255;
      if (most <= before) continue;
      const after = before + (most - before) * share;
      const fresh = (after - before) / (1 - before);
      for (let c = 0; c < 3; c++) data[i + c] = (GRAPHITE[c] * fresh + data[i + c] * before * (1 - fresh)) / after;
      data[i + 3] = after * 255;
    }
  }
  ctx.putImageData(image, left, top);
}
