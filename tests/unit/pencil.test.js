import { describe, expect, test } from 'vitest';
import { paintMark } from '../../src/brush.js';
import { RESOLUTION } from '../../src/paper.js';
import { isPencil, pencilInk, pencilRadius, pencilSpeed, thingsIn } from '../../src/pencil.js';
import { bumpOf, heightsOf, reliefOf, THINGS } from '../../src/relief.js';
import { createSurface } from '../../src/surface.js';
import { fingerprint, lineMarks } from './helpers.js';

const createLayer = () => ({ ...createSurface(RESOLUTION), secret: null });

function draw(layer, ink, from, to, options) {
  for (const mark of lineMarks(from, to, options)) paintMark(layer, ink, mark);
}

/** Shades a square around the middle of the paper. */
function shade(layer, ink) {
  for (let y = 0.3; y < 0.7; y += 0.008) draw(layer, ink, [0.35, y], [0.65, y], { speed: 12, pieces: 12 });
}

/** The average darkness of an area, from 0 to 255. */
function darkness({ ctx }, x, y, width, height) {
  const { data } = ctx.getImageData(x, y, width, height);
  return data.reduce((sum, value, i) => (i % 4 === 3 ? sum + value : sum), 0) / (width * height);
}

describe('graphite', () => {
  const pixels = ({ ctx }) => ctx.getImageData(700, 500, 600, 400).data;
  const cover = (color) => {
    const layer = createLayer();
    layer.ctx.fillStyle = color;
    layer.ctx.fillRect(0, 0, 2048, 1434);
    return layer;
  };
  const brightness = (layer) => pixels(layer).reduce((sum, value, i) => (i % 4 === 3 ? sum : sum + value), 0) / (600 * 400 * 3);

  test('looks on blank paper as it always did', () => {
    const [before, now] = [createLayer(), createLayer()];
    shade(before, 'pencil:coin,1024,717');
    shade(now, 'graphite:coin,1024,717');
    const old = pixels(before);
    expect(pixels(now).every((value, i) => Math.abs(value - old[i]) <= 3)).toBe(true);
  });

  test('shows on what covers the paper, unlike in older drawings', () => {
    const [before, now] = [cover('#ff7db8'), cover('#ff7db8')];
    const bare = brightness(now);
    shade(before, 'pencil');
    shade(now, 'graphite');
    expect(brightness(before)).toBe(bare);
    expect(brightness(now)).toBeLessThan(bare * 0.95);
  });

  test('gets no darker than on white paper, and does not lighten ink', () => {
    const [white, black] = [cover('white'), cover('black')];
    for (let i = 0; i < 4; i++) for (const layer of [white, black]) shade(layer, 'graphite');
    expect(pixels(white).every((value) => value >= 52)).toBe(true);
    expect(brightness(white)).toBeGreaterThan(130);
    expect(brightness(black)).toBe(0);
  });
});

describe('a pencil', () => {
  test('makes fine, dark lines slowly, and broad, light ones in a hurry', () => {
    const [slow, fast] = [createLayer(), createLayer()];
    draw(slow, 'pencil', [0.2, 0.5], [0.8, 0.5], { speed: 0.5 });
    draw(fast, 'pencil', [0.2, 0.5], [0.8, 0.5], { speed: 12 });
    const width = ({ ctx }) => {
      const { data } = ctx.getImageData(1000, 650, 40, 134);
      const rows = Array.from({ length: 134 }, (_, y) => data.slice(y * 160, y * 160 + 160).some((value, i) => i % 4 === 3 && value > 20));
      return rows.filter(Boolean).length;
    };
    expect(width(fast)).toBeGreaterThan(width(slow) * 4);
    expect(darkness(slow, 800, 716, 400, 2)).toBeGreaterThan(darkness(fast, 800, 716, 400, 2) * 1.2);
  });

  test('leaves dents of the paper white, however often it passes', () => {
    const layer = createLayer();
    for (let i = 0; i < 20; i++) draw(layer, 'pencil', [0.4, 0.5], [0.6, 0.5], { speed: 12, pieces: 4 });
    const { data } = layer.ctx.getImageData(950, 700, 100, 30);
    const alphas = data.filter((_, i) => i % 4 === 3);
    expect(alphas.some((alpha) => alpha === 0)).toBe(true);
    expect(alphas.some((alpha) => alpha > 60)).toBe(true);
  });

  test('gives the same drawing every time, and does not darken ink', () => {
    const [first, second] = [createLayer(), createLayer()];
    for (const layer of [first, second]) {
      draw(layer, 'red', [0.3, 0.5], [0.7, 0.5], { speed: 0 });
      shade(layer, 'pencil:coin,1024,717');
    }
    expect(fingerprint(first)).toBe(fingerprint(second));
    expect([...first.ctx.getImageData(1024, 717, 1, 1).data]).toEqual([255, 0, 0, 255]);
  });

  test('can make a dot, also at the edge of the paper', () => {
    const layer = createLayer();
    draw(layer, 'pencil', [0, 0.5], [0, 0.5], { speed: 0.5, pieces: 1 });
    expect(darkness(layer, 0, 714, 4, 6)).toBeGreaterThan(0);
  });

  test('knows its thickness by its speed, and the other way round', () => {
    for (const radius of [1.5, 5, 12]) expect(pencilRadius(pencilSpeed(radius))).toBeCloseTo(radius);
  });
});

describe('a rubbing', () => {
  test('follows what lies under the paper from one mark to the next', () => {
    const [mixed, alone] = [createLayer(), createLayer()];
    const [mark] = lineMarks([0.45, 0.5], [0.5, 0.5], { speed: 9, pieces: 1 });
    const [other] = lineMarks([0.1, 0.1], [0.15, 0.1], { speed: 9, pieces: 1 });
    paintMark(mixed, 'pencil', other);
    paintMark(mixed, 'pencil:lace,1000,717', mark);
    paintMark(alone, 'pencil:lace,1000,717', mark);
    paintMark(alone, 'pencil', other);
    expect(fingerprint(mixed)).toBe(fingerprint(alone));
  });

  test('shows edges dark, and light beside them', () => {
    const layer = createLayer();
    shade(layer, 'pencil:coin,1024,717');
    const radius = (THINGS.coin.size * 204.8) / 2;
    const rim = Math.round(1024 - radius * 0.93);
    const outside = Math.round(1024 - radius * 1.02);
    expect(darkness(layer, rim - 3, 700, 6, 34)).toBeGreaterThan(darkness(layer, outside - 6, 700, 6, 34) * 2);
    // Elsewhere it's shaded as if there was nothing.
    const plain = createLayer();
    shade(plain, 'pencil');
    expect(darkness(layer, 740, 500, 40, 40)).toBeCloseTo(darkness(plain, 740, 500, 40, 40));
  });

  test('can show several things at once', () => {
    const [one, two] = [createLayer(), createLayer()];
    shade(one, 'pencil:leaf,900,717');
    shade(two, 'pencil:leaf,900,717;key,1150,717');
    expect(fingerprint(one)).not.toBe(fingerprint(two));
  });
});

test('the ink of a pencil says what lies under the paper', () => {
  const things = [{ name: 'coin', x: 612, y: 500 }, { name: 'lace', x: 1, y: 2 }];
  expect(pencilInk([])).toBe('graphite');
  expect(pencilInk(things)).toBe('graphite:coin,612,500;lace,1,2');
  expect(pencilInk([], 'pencil')).toBe('pencil');
  expect(isPencil('graphite')).toBe(true);
  expect(thingsIn(pencilInk(things))).toEqual(things);
  expect(thingsIn('pencil')).toEqual([]);
  expect(isPencil('pencil:coin,612,500')).toBe(true);
  expect(isPencil('red')).toBe(false);
});

describe.each(Object.keys(THINGS))('the %s', (name) => {
  test('has edges that can be felt through the paper', () => {
    const { size, touch } = reliefOf(name);
    expect(touch).toHaveLength(size * size);
    expect(touch.filter((value) => value > 0.8).length).toBeGreaterThan(500);
    expect(touch.filter((value) => value < 0.3).length).toBeGreaterThan(500);
    // Its corners are only desk.
    expect(touch[0]).toBeCloseTo(0.5);
  });

  test('is only drawn once', () => {
    expect(heightsOf(name)).toBe(heightsOf(name));
    expect(bumpOf(name)).toBe(bumpOf(name));
    expect(bumpOf(name).width).toBe(reliefOf(name).size);
  });
});

// Among the first four, the leaf and the key just touch it. They can't be changed any more.
test.each(Object.keys(THINGS).slice(4))('the %s is not cut off at the edge of its picture', (name) => {
  const canvas = heightsOf(name);
  const { width } = canvas;
  for (const edge of [[0, 0, width, 1], [0, width - 1, width, 1], [0, 0, 1, width], [width - 1, 0, 1, width]]) {
    const { data } = canvas.getContext('2d').getImageData(...edge);
    expect(data.every((value) => value === 0)).toBe(true);
  }
});
