import { describe, expect, test } from 'vitest';
import { paintMark } from '../../src/brush.js';
import { RESOLUTION } from '../../src/paper.js';
import { eraserPressure, eraserSpeed, inkRadius, inkSpeed } from '../../src/pressure.js';
import { createSurface } from '../../src/surface.js';
import { fingerprint, lineMarks, pixel, uv } from './helpers.js';

const createLayer = (secret = false) => ({
  ...createSurface(RESOLUTION),
  secret: secret ? createSurface(RESOLUTION) : null,
});

function paint(layer, tool, from, to, options) {
  for (const mark of lineMarks(from, to, options)) paintMark(layer, tool, mark);
}

/** How many pixels of a column are covered, which is the thickness of a horizontal line. */
function thickness({ ctx, canvas }, x) {
  const { data } = ctx.getImageData(Math.round(x * canvas.width), 0, 1, canvas.height);
  return data.filter((value, i) => i % 4 === 3 && value > 100).length;
}

describe('ink', () => {
  test('has the exact colour of the pen, also in slow strokes', () => {
    const layer = createLayer();
    paint(layer, 'red', [0.2, 0.5], [0.8, 0.5], { speed: 0 });
    expect(pixel(layer, 0.5, 0.5)).toEqual([255, 0, 0, 255]);
    expect(pixel(layer, 0.5, 0.6)[3]).toBe(0);
  });

  test('is thicker the slower the pen moves', () => {
    const [slow, fast] = [createLayer(), createLayer()];
    paint(slow, 'black', [0.2, 0.5], [0.8, 0.5], { speed: 0 });
    paint(fast, 'black', [0.2, 0.5], [0.8, 0.5], { speed: 50 });
    expect(thickness(slow, 0.5)).toBeGreaterThan(thickness(fast, 0.5) * 1.5);
  });

  test('is the same every time', () => {
    const [first, second] = [createLayer(), createLayer()];
    for (const layer of [first, second]) paint(layer, 'blue', [0.1, 0.2], [0.7, 0.9]);
    expect(fingerprint(first)).toBe(fingerprint(second));
  });

  test('shows even if the pen did not move', () => {
    const layer = createLayer();
    paintMark(layer, 'green', { from: uv(0.5, 0.5), to: uv(0.5, 0.5), speed: 0 });
    expect(pixel(layer, 0.5, 0.5)[3]).toBeGreaterThan(200);
  });
});

describe('the eraser', () => {
  test('clears ink when it is moved slowly, and only softens it when it is fast', () => {
    const layer = createLayer();
    paint(layer, 'red', [0.1, 0.5], [0.9, 0.5], { speed: 0 });
    paint(layer, 'eraser', [0.3, 0.6], [0.3, 0.4], { speed: 0 });
    paint(layer, 'eraser', [0.6, 0.6], [0.6, 0.4], { speed: 500, pieces: 1 });
    expect(pixel(layer, 0.3, 0.5)[3]).toBeLessThan(10);
    expect(pixel(layer, 0.6, 0.5)[3]).toBeGreaterThan(100);
    expect(pixel(layer, 0.6, 0.5)[3]).toBeLessThan(255);
    expect(pixel(layer, 0.8, 0.5)[3]).toBe(255);
  });
});

describe('a finger', () => {
  test('drags ink along', () => {
    const layer = createLayer();
    paint(layer, 'red', [0.1, 0.5], [0.9, 0.5], { speed: 0 });
    expect(pixel(layer, 0.5, 0.485)[3]).toBe(0);
    paint(layer, 'finger', [0.5, 0.52], [0.5, 0.46], { strength: 1 });
    expect(pixel(layer, 0.5, 0.485)[3]).toBeGreaterThan(100);
    expect(pixel(layer, 0.7, 0.485)[3]).toBe(0);
  });

  test('does not turn ink black, however often it rubs', () => {
    const layer = createLayer();
    paint(layer, 'red', [0.4, 0.5], [0.6, 0.5], { speed: 0 });
    for (let i = 0; i < 60; i++) {
      paint(layer, 'finger', [0.48, 0.5], [0.52, 0.5], { strength: 1, pieces: 4 });
      paint(layer, 'finger', [0.52, 0.5], [0.48, 0.5], { strength: 1, pieces: 4 });
    }
    const [red, green, blue, opacity] = pixel(layer, 0.5, 0.5);
    expect(opacity).toBeGreaterThan(50);
    expect(red).toBeGreaterThan(250);
    expect(green + blue).toBeLessThan(6);
  });

  test('can rub on the spot and over the edge of the sheet', () => {
    const layer = createLayer();
    paint(layer, 'red', [0, 0.5], [0.2, 0.5], { speed: 0 });
    paintMark(layer, 'finger', { from: uv(0, 0.5), to: uv(0, 0.5), strength: 1 });
    expect(pixel(layer, 0.1, 0.5)).toEqual([255, 0, 0, 255]);
  });
});

describe('secret ink', () => {
  test('goes on its own surface only', () => {
    const layer = createLayer(true);
    paint(layer, 'secret', [0.2, 0.5], [0.8, 0.5]);
    expect(pixel(layer, 0.5, 0.5)[3]).toBe(0);
    expect(pixel(layer.secret, 0.5, 0.5)[3]).toBe(255);
  });

  test('is left out if there is no surface for it', () => {
    const layer = createLayer();
    const empty = fingerprint(layer);
    paint(layer, 'secret', [0.2, 0.5], [0.8, 0.5]);
    expect(fingerprint(layer)).toBe(empty);
  });

  test('can be erased and smudged like other ink', () => {
    const layer = createLayer(true);
    paint(layer, 'secret', [0.1, 0.5], [0.9, 0.5], { speed: 0 });
    paint(layer, 'eraser', [0.3, 0.6], [0.3, 0.4], { speed: 0 });
    paint(layer, 'finger', [0.6, 0.52], [0.6, 0.46], { strength: 1 });
    expect(pixel(layer.secret, 0.3, 0.5)[3]).toBeLessThan(10);
    expect(pixel(layer.secret, 0.6, 0.485)[3]).toBeGreaterThan(100);
  });
});

test('thickness and pressure can be turned back into a speed', () => {
  for (const radius of [1.5, 2, 3.3, 4]) expect(inkRadius(inkSpeed(radius))).toBeCloseTo(radius);
  for (const pressure of [0.1, 0.5, 1]) expect(eraserPressure(eraserSpeed(pressure))).toBeCloseTo(pressure);
});
