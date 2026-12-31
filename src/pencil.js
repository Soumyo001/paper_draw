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
 * What a pencil stroke is recorded as: `graphite`, followed by the things under the paper, with
 * the pixels of the drawing they are centred on: `graphite:coin,612,500;leaf,1400,700`.
 *
 * Older strokes are recorded as `pencil`. That left nothing on what covers the paper completely,
 * like marker or a piece that was glued on, and they must still look as they did.
 */
export const pencilInk = (things, kind = 'graphite') =>
  [kind, things.map(({ name, x, y }) => `${name},${x},${y}`).join(';')].filter(Boolean).join(':');

export const isGraphite = (ink) => ink.startsWith('graphite');
export const isPencil = (ink) => ink.startsWith('pencil') || isGraphite(ink);

/** The things in the ink of a pencil or crayon. */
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
  const names = strokes.flatMap(({ tool }) => thingsIn(tool).map(({ name }) => name));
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

/** The things of the latest ink with their reliefs, as all marks of a stroke have the same. */
let latest = { ink: null, things: [] };
function reliefsIn(ink) {
  if (latest.ink !== ink) {
    const things = thingsIn(ink).map(({ name, x, y }) => {
      const { size, touch } = reliefOf(name);
      return { size, touch, left: Math.round(x - size / 2), top: Math.round(y - size / 2) };
    });
    latest = { ink, things };
  }
  return latest.things;
}

/** How firmly a tool touches the paper at a pixel, given what lies under it; 0.5 is as usual. */
export function feelOf(ink) {
  const things = reliefsIn(ink);
  return (x, y) => {
    let touch = 0.5;
    for (const { size, touch: relief, left, top } of things) {
      const [u, v] = [x - left, y - top];
      if (u >= 0 && v >= 0 && u < size && v < size) touch += relief[v * size + u] - 0.5;
    }
    return touch;
  };
}

/**
 * Paints a mark of a pencil: graphite collects on the paper where it is pushed up. Drawings have
 * tens of thousands of marks, which are all painted when they are opened, so this must be fast.
 */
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

  const things = reliefsIn(ink);
  const covers = isGraphite(ink);
  const squared = length * length || 1;
  const farthest = reach * reach;

  for (let row = 0; row < height; row++) {
    const y = top + row;
    for (let column = 0; column < width; column++) {
      const x = left + column;
      const t = Math.min(Math.max(((x - x0) * dx + (y - y0) * dy) / squared, 0), 1);
      const across = x - x0 - dx * t;
      const down = y - y0 - dy * t;
      const distance = across * across + down * down;
      if (distance >= farthest) continue;

      let touch = 0.5;
      for (const thing of things) {
        const u = x - thing.left;
        const v = y - thing.top;
        if (u >= 0 && v >= 0 && u < thing.size && v < thing.size) touch += thing.touch[v * thing.size + u] - 0.5;
      }
      const tooth = grain[(y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))];
      // The harder it touches, the deeper into the dents it reaches.
      const filled = Math.min(Math.max((tooth - 0.72 + depth + touch * 0.62) * 3.4, 0), 1);
      const away = distance / farthest;
      const most = filled * Math.min(0.25 + depth + touch * 0.75, 1) * pressure * (1 - away * away);

      const i = (row * width + column) * 4;
      const before = data[i + 3] / 255;
      if (covers && before > 0) {
        // It darkens what is there already, as far as it would darken white paper.
        for (let c = 0; c < 3; c++) {
          const darkest = 255 - most * (255 - GRAPHITE[c]);
          if (data[i + c] > darkest) data[i + c] = Math.max(Math.floor(data[i + c] + (darkest - data[i + c]) * share), darkest);
        }
      }
      if (most <= before) continue;
      const after = before + (most - before) * share;
      const fresh = (after - before) / (1 - before);
      for (let c = 0; c < 3; c++) data[i + c] = (GRAPHITE[c] * fresh + data[i + c] * before * (1 - fresh)) / after;
      data[i + 3] = after * 255;
    }
  }
  ctx.putImageData(image, left, top);
}
