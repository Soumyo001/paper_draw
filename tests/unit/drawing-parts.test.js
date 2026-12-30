import { describe, expect, test, vi } from 'vitest';
import { RESOLUTION, TILES } from '../../src/paper.js';
import { repaint, repaintGently, repaintInBackground } from '../../src/repaint.js';
import { Smoother } from '../../src/smooth.js';
import { DirtyTiles, tilesUnder } from '../../src/tiles.js';
import { createLayers, drawStroke, fingerprint, pixel, uv } from './helpers.js';

describe('smoothing', () => {
  const start = uv(0.1, 0.5);

  test('leaves straight lines straight and ends at the pointer', () => {
    const smoother = new Smoother(start, RESOLUTION);
    const points = [...smoother.add([uv(0.2, 0.5), uv(0.3, 0.5)]), ...smoother.finish()];
    for (const point of points) expect(point.y).toBeCloseTo(0.5);
    expect(points[0].equals(start)).toBe(true);
    expect(points.at(-1).x).toBeCloseTo(0.3);
  });

  test('rounds corners off', () => {
    const smoother = new Smoother(start, RESOLUTION);
    const corner = uv(0.3, 0.8);
    const curve = smoother.add([corner, uv(0.5, 0.5)]);
    expect(curve.length).toBeGreaterThan(10);
    expect(Math.max(...curve.map(({ y }) => y))).toBeLessThan(corner.y);
  });

  test('takes tiny moves together', () => {
    const smoother = new Smoother(start, RESOLUTION);
    expect(smoother.add([uv(0.1001, 0.5)])).toHaveLength(1);
  });
});

describe('tiles', () => {
  const tiles = (from, to) => [...tilesUnder({ from: uv(...from), to: uv(...to) }, RESOLUTION, TILES)];

  test('are counted from the top left', () => {
    expect(tiles([0.06, 0.92], [0.06, 0.92])).toEqual([0]);
    expect(tiles([0.94, 0.08], [0.94, 0.08])).toEqual([47]);
  });

  test('include neighbours that a thick brush reaches', () => {
    expect(tiles([0.12, 0.92], [0.12, 0.92])).toEqual([0, 1]);
  });

  test('cover everything between both ends of a mark, in any direction', () => {
    expect(tiles([0, 0], [1, 1])).toHaveLength(48);
    expect(tiles([1, 1], [0, 0])).toHaveLength(48);
  });

  test('start with everything to redraw, and then only what changed', () => {
    const dirty = new DirtyTiles(RESOLUTION, TILES);
    const mark = { from: uv(0.2, 0.92), to: uv(0.2, 0.92) };
    dirty.add(mark);
    expect(dirty.take()).toBe('all');
    expect(dirty.take()).toEqual([]);
    dirty.add(mark);
    expect(dirty.take()).toEqual([{ x: 256, y: 0 }]);
    dirty.addAll();
    expect(dirty.take()).toBe('all');
  });

  test('become one large upload when there are many', () => {
    const dirty = new DirtyTiles(RESOLUTION, TILES);
    dirty.take();
    dirty.add({ from: uv(0, 0), to: uv(1, 1) });
    expect(dirty.take()).toBe('all');
  });
});

describe('repainting', () => {
  test('gives exactly the same drawing, with and without pauses', async () => {
    const layer = createLayers().active;
    createLayers().addSecret(layer);
    drawStroke(layer, 'red', [0.1, 0.1], [0.9, 0.9]);
    drawStroke(layer, 'secret', [0.1, 0.5], [0.9, 0.5]);
    drawStroke(layer, 'finger', [0.5, 0.4], [0.5, 0.6], { strength: 0.8 });
    drawStroke(layer, 'eraser', [0.2, 0.1], [0.2, 0.4]);
    drawStroke(layer, 'blue', [0.1, 0.8], [0.9, 0.8], { pieces: 1600 });
    const before = [fingerprint(layer), fingerprint(layer.secret)];

    drawStroke(layer, 'black', [0, 0.3], [1, 0.3]);
    layer.strokes.pop();
    expect(pixel(layer, 0.6, 0.3)[3]).toBeGreaterThan(0);
    repaint(layer);
    expect([fingerprint(layer), fingerprint(layer.secret)]).toEqual(before);
    await repaintGently(layer);
    expect([fingerprint(layer), fingerprint(layer.secret)]).toEqual(before);
    await repaintInBackground(layer);
    expect([fingerprint(layer), fingerprint(layer.secret)]).toEqual(before);
  });

  test.each(['visible', 'hidden'])('in the background only takes a moment at a time, on a %s page', async (state) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    const [layer] = createLayers(1).layers;
    drawStroke(layer, 'pencil', [0.1, 0.1], [0.9, 0.9], { pieces: 4000, speed: 12 });
    const before = fingerprint(layer);
    let longest = 0;
    let last = performance.now();
    const watch = setInterval(() => {
      longest = Math.max(longest, performance.now() - last);
      last = performance.now();
    });
    const start = performance.now();
    await repaintInBackground(layer);
    clearInterval(watch);
    // All at once, it would take as long as the whole.
    expect(longest).toBeLessThan((performance.now() - start) / 2);
    expect(fingerprint(layer)).toBe(before);
  });
});
