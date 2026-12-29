import gsap from 'gsap';
import { Vector2 } from 'three';
import { vi } from 'vitest';
import { paintMark } from '../../src/brush.js';
import { LayerStack } from '../../src/layers.js';
import { RESOLUTION } from '../../src/paper.js';

export const uv = (x, y) => new Vector2(x, y);

/** A straight line as marks that follow each other, like the app records them. */
export function lineMarks(from, to, { pieces = 20, ...properties } = {}) {
  const [a, b] = [uv(...from), uv(...to)];
  const points = Array.from({ length: pieces + 1 }, (_, i) => a.clone().lerp(b, i / pieces));
  return points.slice(1).map((point, i) => ({ from: points[i], to: point, speed: 2, seconds: 0.01, ...properties }));
}

/** Records and paints a stroke on a layer. */
export function drawStroke(layer, tool, from, to, options) {
  const stroke = { tool, marks: lineMarks(from, to, options) };
  layer.strokes.push(stroke);
  for (const mark of stroke.marks) paintMark(layer, tool, mark);
  return stroke;
}

export const createLayers = (count = 3) => new LayerStack({ ...RESOLUTION, count });

/** The colour of a drawing at a UV coordinate, as `[red, green, blue, opacity]`. */
export function pixel({ canvas, ctx }, x, y) {
  return [...ctx.getImageData(Math.round(x * canvas.width), Math.round((1 - y) * canvas.height), 1, 1).data];
}

/** All pixels of a drawing in one number, to tell whether two are the same. */
export function fingerprint({ canvas, ctx }) {
  const words = new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
  let sum = 17;
  for (const word of words) sum = (Math.imul(sum, 31) + word) | 0;
  return sum;
}

/** Counts how often an object dispatches an event. */
export function countEvents(target, type) {
  const listener = vi.fn();
  target.addEventListener(type, listener);
  return listener;
}

/** Sets whether the system asks for less animation. */
export function setReducedMotion(reduced) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: reduced && query.includes('reduced-motion'),
    media: query,
  }));
}

/** Lets animations run this many times faster. */
export function speedUp(times) {
  // Not returned: it looks like a promise, and tests would wait for it.
  gsap.globalTimeline.timeScale(times);
}

/** Waits until a check passes. The limit is generous, as frames take long without a graphics card. */
export const waitFor = (check) => vi.waitFor(check, 30_000);

export const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
export const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
