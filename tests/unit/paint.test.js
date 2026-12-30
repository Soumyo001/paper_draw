import { describe, expect, test } from 'vitest';
import { paintMark } from '../../src/brush.js';
import { RESOLUTION } from '../../src/paper.js';
import { BRUSH, brushSpeed, isPaint, KINDS, paintInk, PALETTE, partsOf, RADIUS } from '../../src/paint.js';
import { isPencil } from '../../src/pencil.js';
import { repaint } from '../../src/repaint.js';
import { createSurface } from '../../src/surface.js';
import { fingerprint, lineMarks, uv } from './helpers.js';

const createLayer = () => ({ ...createSurface(RESOLUTION), secret: null, strokes: [] });

/** Paints a stroke through places on the paper, as the app does. */
function draw(layer, ink, places, { speed = 4, pieces = 20 } = {}) {
  const marks = places.slice(1).flatMap((place, i) => lineMarks(places[i], place, { speed, pieces }));
  marks.forEach((mark, i) => paintMark(layer, ink, mark, marks[i - 1]));
  layer.strokes.push({ tool: ink, marks });
}
const LINE = [[0.2, 0.5], [0.8, 0.5]];

/** The share of an area, in pixels, that is covered. */
function covered({ ctx }, x, y, width, height) {
  const { data } = ctx.getImageData(x, y, width, height);
  return data.filter((value, i) => i % 4 === 3 && value > 100).length / (width * height);
}
const colorAt = ({ ctx }, x, y) => [...ctx.getImageData(x, y, 1, 1).data];
/** The rows that a horizontal line covers. */
const thickness = (layer) => Array.from({ length: 200 }, (_, y) => covered(layer, 900, 617 + y, 200, 1)).filter((share) => share > 0.1).length;

describe.each(KINDS)('the %s', (kind) => {
  const ink = paintInk(kind, PALETTE.blue);
  const wild = [[0.2, 0.3], [0.5, 0.7], [0.52, 0.3], [0.52, 0.3], [0.8, 0.6], [0.2, 0.5]];

  test('leaves its colour, and the same drawing every time', () => {
    const layer = createLayer();
    draw(layer, ink, wild);
    const before = fingerprint(layer);
    const { data } = layer.ctx.getImageData(400, 400, 1200, 600);
    const colors = [0, 1, 2].map((c) => data.filter((_, i) => i % 4 === c && data[i - c + 3] > 200));
    const [r, g, b] = colors.map((values) => values.reduce((sum, value) => sum + value, 0) / values.length);
    expect(b).toBeGreaterThan(200);
    expect(r).toBeLessThan(90);
    expect(g).toBeLessThan(150);
    repaint(layer);
    expect(fingerprint(layer)).toBe(before);
  });

  test('paints over ink', () => {
    const layer = createLayer();
    draw(layer, 'red', LINE, { speed: 0 });
    draw(layer, ink, LINE, { speed: 1 });
    const { data } = layer.ctx.getImageData(600, 716, 800, 2);
    // Marker ink is clear, so the red gets darker instead.
    const isPainted = (i) => (kind === 'marker' ? data[i] < 200 : data[i + 2] > 180);
    const painted = Array.from({ length: 1600 }, (_, i) => isPainted(i * 4)).filter(Boolean).length;
    expect(painted / 1600).toBeGreaterThan(0.4);
  });

  test('can start at the edge of the paper', () => {
    const layer = createLayer();
    draw(layer, ink, [[0, 0], [0.1, 0.1]]);
    expect(covered(layer, 0, 1290, 144, 144)).toBeGreaterThan(0);
  });
});

test('wax and pencil leave the dents of the paper white, marker does not', () => {
  const share = (kind) => {
    const layer = createLayer();
    draw(layer, paintInk(kind, PALETTE.orange), LINE, { speed: 3 });
    return covered(layer, 800, 714, 400, 6);
  };
  expect(share('marker')).toBe(1);
  for (const kind of ['crayon', 'pencil']) {
    expect(share(kind)).toBeGreaterThan(0.5);
    expect(share(kind)).toBeLessThan(0.97);
  }
});

describe('a paint brush', () => {
  const ink = paintInk('brush', PALETTE.red);

  test('is broad when it is slow, and runs dry in a hurry', () => {
    const [slow, fast] = [createLayer(), createLayer()];
    draw(slow, ink, LINE, { speed: 1 });
    draw(fast, ink, LINE, { speed: 40 });
    expect(thickness(slow)).toBeGreaterThan(thickness(fast) * 2);
    expect(covered(slow, 800, 710, 400, 14)).toBeGreaterThan(covered(fast, 800, 710, 400, 14) + 0.1);
  });

  test('covers the outside of a corner', () => {
    const layer = createLayer();
    const corner = [[0.3, 0.5], [0.5, 0.5], [0.5, 0.8]];
    draw(layer, ink, corner, { speed: 1, pieces: 1 });
    // The corner is at (1024, 717), and its outside is on the lower right.
    expect(covered(layer, 1026, 719, 16, 16)).toBeGreaterThan(0.9);
    // Lines that don't belong together have a gap there.
    const apart = createLayer();
    draw(apart, ink, corner.slice(0, 2), { speed: 1, pieces: 1 });
    draw(apart, ink, corner.slice(1), { speed: 1, pieces: 1 });
    expect(covered(apart, 1026, 719, 16, 16)).toBeLessThan(0.9);
  });

  test('knows its width by its speed, and the other way round', () => {
    for (const radius of [BRUSH.least, 12, BRUSH.most]) expect(RADIUS.brush(brushSpeed(radius))).toBeCloseTo(radius);
  });
});

test('dark lines show through marker', () => {
  const layer = createLayer();
  draw(layer, 'black', [[0.5, 0.2], [0.5, 0.8]], { speed: 0 });
  draw(layer, paintInk('marker', PALETTE.pink), LINE);
  expect(colorAt(layer, 1024, 717).slice(0, 3).every((value) => value < 30)).toBe(true);
  expect(colorAt(layer, 1100, 717)).toEqual([255, 125, 184, 255]);
});

test.each(['crayon', 'pencil'])('a rubbing also works with a coloured %s', (kind) => {
  const layer = createLayer();
  const ink = paintInk(kind, PALETTE.green, [{ name: 'coin', x: 1024, y: 717 }]);
  for (let y = 0.42; y < 0.58; y += 0.008) draw(layer, ink, [[0.35, y], [0.65, y]], { speed: 12, pieces: 12 });
  const rim = Math.round(1024 - ((1.9 * 204.8) / 2) * 0.93);
  // The dents of the paper stay white beside the rim of the coin, but not on it.
  expect(covered(layer, rim - 3, 690, 6, 50)).toBeGreaterThan(0.98);
  expect(covered(layer, rim - 20, 690, 6, 50)).toBeLessThan(0.93);
});

test('the ink says which tool and colour it was, and what lay under the paper', () => {
  const things = [{ name: 'coin', x: 1, y: 2 }, { name: 'leaf', x: 3, y: 4 }];
  expect(paintInk('brush', '#2f6bff')).toBe('brush#2f6bff');
  expect(paintInk('crayon', '#ff8a1e', things)).toBe('crayon#ff8a1e:coin,1,2;leaf,3,4');
  expect(partsOf('crayon#ff8a1e:coin,1,2;leaf,3,4')).toEqual({ kind: 'crayon', color: '#ff8a1e', things });
  expect(['pencil#111216', 'marker#111216:coin,1,2'].every(isPaint)).toBe(true);
  expect(['pencil', 'pencil:coin,1,2', '#ff8a1e', 'red', 'eraser'].some(isPaint)).toBe(false);
  expect(isPencil('pencil')).toBe(true);
});

test('a line goes on after a mark that went nowhere', () => {
  const layer = createLayer();
  const ink = paintInk('brush', PALETTE.blue);
  const [here, there] = [uv(0.4, 0.5), uv(0.6, 0.5)];
  const still = { from: here, to: here, speed: 1 };
  paintMark(layer, ink, still);
  expect(covered(layer, 0, 0, 2048, 1434)).toBe(0);
  paintMark(layer, ink, { from: here, to: there, speed: 1 }, still);
  expect(covered(layer, 900, 714, 200, 6)).toBeGreaterThan(0.9);
});
