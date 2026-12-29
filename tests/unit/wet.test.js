import { describe, expect, test } from 'vitest';
import { RESOLUTION } from '../../src/paper.js';
import { createSurface } from '../../src/surface.js';
import { addWetInk, fadeShine, isWet, paintShine, rub, wipeWetInk } from '../../src/wet.js';
import { createLayers, lineMarks, pixel, uv } from './helpers.js';

function wetLine(from, to, { now = 0, secret = false, ...options } = {}) {
  const layer = createLayers(1).active;
  for (const mark of lineMarks(from, to, options)) addWetInk(layer, mark, now, secret);
  return layer;
}
const line = (options) => wetLine([0.1, 0.5], [0.9, 0.5], options);
const rubAcross = (layer, now, x = 0.5) => rub(layer, uv(x, 0.51), uv(x, 0.5), 0, now);

describe('rubbing', () => {
  test('is strong on fresh ink, weaker as it dries, and does nothing once it is dry', () => {
    expect(rubAcross(line(), 1)).toBe(1);
    expect(rubAcross(line(), 15)).toBeCloseTo(0.5);
    expect(rubAcross(line(), 25)).toBe(0);
  });

  test('does nothing beside the ink', () => {
    const layer = line();
    expect(rub(layer, uv(0.5, 0.9), uv(0.5, 0.88), 0, 1)).toBe(0);
    expect(rub(layer, uv(0.5, 0.1), uv(0.5, 0.12), 0, 1)).toBe(0);
    expect(rub(layer, uv(0.01, 0.5), uv(0.02, 0.5), 0, 1)).toBe(0);
    expect(rub(layer, uv(0.99, 0.5), uv(0.98, 0.5), 0, 1)).toBe(0);
  });

  test('works on a dot too', () => {
    const layer = wetLine([0.5, 0.5], [0.5, 0.5], { pieces: 1 });
    expect(rubAcross(layer, 1)).toBe(1);
  });

  test('carries ink along for a while', () => {
    const layer = createLayers(1).active;
    const near = rub(layer, uv(0.5, 0.5), uv(0.5, 0.49), 1, 0);
    const far = rub(layer, uv(0.5, 0.5), uv(0.5, 0.2), 1, 0);
    expect(near).toBeGreaterThan(0.7);
    expect(far).toBeLessThan(0.05);
  });

  test('passes slanted ink that is only near the corner of its box', () => {
    const layer = wetLine([0.4, 0.4], [0.6, 0.6], { pieces: 1 });
    expect(rub(layer, uv(0.41, 0.59), uv(0.41, 0.59), 0, 1)).toBe(0);
  });

  test('ignores ink that was erased', () => {
    const layer = line();
    wipeWetInk(layer, uv(0.5, 0.5));
    expect(rubAcross(layer, 1)).toBe(0);
    expect(rubAcross(layer, 1, 0.8)).toBe(1);
  });
});

describe('wet ink under the mouse', () => {
  test('is found while it is wet', () => {
    const layer = line();
    expect(isWet(layer, uv(0.5, 0.5), 1)).toBe(true);
    expect(isWet(layer, uv(0.5, 0.8), 1)).toBe(false);
    expect(isWet(layer, uv(0.5, 0.5), 30)).toBe(false);
  });

  test('is not given away if it is secret', () => {
    expect(isWet(line({ secret: true }), uv(0.5, 0.5), 1)).toBe(false);
  });
});

describe('drying', () => {
  test('changes the shine in steps and forgets dry ink', () => {
    const layer = line({ pieces: 4 });
    expect(fadeShine(layer, 1)).toHaveLength(0);
    expect(fadeShine(layer, 16)).toHaveLength(4);
    expect(fadeShine(layer, 16.1)).toHaveLength(0);
    expect(layer.wet).toHaveLength(4);
    fadeShine(layer, 21);
    expect(layer.wet).toHaveLength(0);
  });

  test('is faster for secret ink', () => {
    const layer = line({ secret: true });
    fadeShine(layer, 9);
    expect(layer.wet).toHaveLength(0);
  });

  test('takes the shine of ink that was rubbed or erased', () => {
    const layer = line({ pieces: 4 });
    rubAcross(layer, 1, 0.2);
    wipeWetInk(layer, uv(0.8, 0.5));
    expect(fadeShine(layer, 1)).toHaveLength(2);
    expect(layer.wet.map(({ shine }) => shine)).toEqual([0, 1, 1, 0]);
  });
});

describe('the shine', () => {
  const paint = (layer, left = 0, top = 0) => {
    const surface = createSurface(RESOLUTION);
    paintShine(surface.ctx, layer, left, top);
    return surface;
  };
  const isPainted = (surface, x, y) => {
    const { data } = surface.ctx.getImageData(x * 2048 - 3, (1 - y) * 1434 - 8, 6, 16);
    return data.some((value, i) => i % 4 === 3 && value > 0);
  };

  test('is painted where ink is wet', () => {
    const surface = paint(line({ speed: 0 }));
    expect(isPainted(surface, 0.5, 0.5)).toBe(true);
    expect(isPainted(surface, 0.5, 0.7)).toBe(false);
  });

  test('is only painted on the part that is asked for', () => {
    const surface = createSurface({ width: 256, height: 239 });
    paintShine(surface.ctx, line({ speed: 0 }), 512, 0);
    expect(surface.ctx.getImageData(0, 0, 256, 239).data.some(Boolean)).toBe(false);
    paintShine(surface.ctx, line({ speed: 0 }), 512, 600);
    expect(surface.ctx.getImageData(0, 0, 256, 239).data.some(Boolean)).toBe(true);
  });

  test('shows secret ink in a colour of its own', () => {
    const [red, , blue, opacity] = pixel(paint(line({ speed: 0, secret: true })), 0.5, 0.5);
    expect(opacity).toBeGreaterThan(50);
    expect(blue).toBeGreaterThan(red);
  });

  test('handles lines that change or are not connected', () => {
    const layer = line({ speed: 0, pieces: 4 });
    layer.wet[1].shine = 0.6;
    layer.wet[2].shine = 0;
    for (const mark of lineMarks([0.9, 0.5], [0.9, 0.9], { speed: 50, pieces: 2 })) addWetInk(layer, mark, 0, false);
    for (const mark of lineMarks([0.9, 0.9], [0.1, 0.9], { speed: 50, pieces: 2 })) addWetInk(layer, mark, 0, true);
    const surface = paint(layer);
    expect(isPainted(surface, 0.2, 0.5)).toBe(true);
    expect(isPainted(surface, 0.4, 0.5)).toBe(true);
    expect(isPainted(surface, 0.6, 0.5)).toBe(false);
    expect(isPainted(surface, 0.9, 0.7)).toBe(true);
    expect(isPainted(surface, 0.5, 0.9)).toBe(true);
  });

  test('of a layer without wet ink is nothing', () => {
    const surface = paint(createLayers(1).active);
    expect(isPainted(surface, 0.5, 0.5)).toBe(false);
  });
});
