import { describe, expect, test } from 'vitest';
import { paintMark } from '../../src/brush.js';
import { RESOLUTION } from '../../src/paper.js';
import {
  addScrap, boundsOf, cornersOf, cutInk, cutOut, isCut, isScrap, MAX_CORNERS, outlineOf, placeOf, rememberScrap, scrapInk, scrapNamed,
  scrapsIn, sizeOfJpeg, usesSecret,
} from '../../src/scrap.js';
import { createSurface } from '../../src/surface.js';
import { fingerprint, uv } from './helpers.js';

const createLayer = ({ secret = false } = {}) => ({ ...createSurface(RESOLUTION), secret: secret ? createSurface(RESOLUTION) : null });
const SQUARE = [[400, 400], [600, 400], [600, 600], [400, 600]];
const MARK = { from: uv(0, 1), to: uv(1, 0) };
const at = ({ ctx }, x, y) => [...ctx.getImageData(x, y, 1, 1).data];
const box = (color, x, y, width, height) => (ctx) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
};
/** A white sheet with a red box that reaches into the right half of the square. */
const sheet = (ctx) => {
  box('white', 0, 0, 2048, 1434)(ctx);
  box('red', 500, 0, 500, 1434)(ctx);
};

test('a hole takes ink and secret ink away, and nothing beside it', () => {
  const layer = createLayer({ secret: true });
  for (const { ctx } of [layer, layer.secret]) box('blue', 0, 0, 2048, 1434)(ctx);
  paintMark(layer, cutInk(SQUARE), MARK);
  for (const surface of [layer, layer.secret]) {
    expect(at(surface, 500, 500)[3]).toBe(0);
    expect(at(surface, 380, 500)[3]).toBe(255);
  }
});

describe('a piece', () => {
  const glue = (layer, name, x, y, angle = 0) => paintMark(layer, scrapInk({ name, x, y, angle }), MARK);

  test('has what was on the sheet, and covers what is below', async () => {
    const name = await cutOut(SQUARE, sheet, null);
    const layer = createLayer();
    box('blue', 0, 0, 2048, 1434)(layer.ctx);
    glue(layer, name, 1200, 800);
    const [left, right] = [at(layer, 1130, 800), at(layer, 1270, 800)];
    expect(Math.min(...left)).toBeGreaterThan(250);
    expect(right[0]).toBeGreaterThan(245);
    expect(right[1]).toBeLessThan(10);
    expect(at(layer, 1000, 800)).toEqual([0, 0, 255, 255]);
    // Its edge has a shadow.
    expect(at(layer, 1097, 800)[2]).toBeLessThan(255);
  });

  test('can be turned', async () => {
    const name = await cutOut(SQUARE, sheet, null);
    const layer = createLayer();
    glue(layer, name, 1200, 800, 900);
    expect(at(layer, 1200, 870)[1]).toBeLessThan(10);
    expect(Math.min(...at(layer, 1200, 730))).toBeGreaterThan(250);
  });

  test('brings its secret ink along, and hides what was below', async () => {
    const plain = await cutOut(SQUARE, sheet, null);
    const secret = await cutOut(SQUARE, sheet, box('lime', 400, 400, 200, 200));
    expect(usesSecret(scrapInk({ name: secret, x: 1, y: 1, angle: 0 }))).toBe(true);
    expect(usesSecret(scrapInk({ name: plain, x: 1, y: 1, angle: 0 }))).toBe(false);
    expect([usesSecret('secret'), usesSecret('red')]).toEqual([true, false]);
    const layer = createLayer({ secret: true });
    box('lime', 0, 0, 2048, 1434)(layer.secret.ctx);
    glue(layer, plain, 1200, 800);
    expect(at(layer.secret, 1200, 800)[3]).toBe(0);
    glue(layer, secret, 1200, 800);
    expect(at(layer.secret, 1200, 800)[1]).toBeGreaterThan(245);
  });

  test('looks the same every time, also after it was saved', async () => {
    const name = await cutOut(SQUARE, sheet, null);
    const [one, other] = [createLayer(), createLayer()];
    glue(one, name, 1200, 800, 333);
    const { width, height, outline, image, secret } = scrapNamed(name);
    await rememberScrap({ name: 'saved', width, height, outline, image, secret });
    glue(other, 'saved', 1200, 800, 333);
    expect(fingerprint(other)).toBe(fingerprint(one));
    // The same piece always gets the same name.
    expect(await addScrap({ width, height, outline, image, secret })).toBe(name);
  });
});

describe('an outline', () => {
  test('has no more corners than it needs', () => {
    const path = [];
    for (let i = 0; i < 100; i++) path.push([100 + i, 100.2]);
    for (let i = 0; i < 100; i++) path.push([200, 100 + i]);
    const outline = outlineOf([...path, [100, 200], [100, 101]]);
    expect(outline.length).toBeLessThan(7);
    expect(boundsOf(outline)).toEqual({ left: 100, top: 100, width: 100, height: 100 });
  });

  test('of a long way round still fits into a link', () => {
    const spiky = Array.from({ length: 3000 }, (_, i) => {
      const angle = (i / 3000) * Math.PI * 2;
      const radius = i % 2 ? 600 : 400;
      return [700 + Math.cos(angle) * radius, 700 + Math.sin(angle) * radius];
    });
    expect(outlineOf(spiky).length).toBeLessThanOrEqual(MAX_CORNERS);
  });

  test('needs something to hold', () => {
    expect(outlineOf([[0, 0], [500, 0], [1000, 0]])).toBeNull();
    expect(outlineOf([[5, 5], [5, 5], [5, 5]])).toBeNull();
    expect(outlineOf([[0, 0], [20, 0], [20, 20], [0, 20]])).toBeNull();
  });
});

test('strokes say what was cut and glued', () => {
  const [cut, scrap] = [cutInk(SQUARE), scrapInk({ name: 'abc', x: 5, y: 6, angle: 900 })];
  expect(cut).toBe('cut:400,400;600,400;600,600;400,600');
  expect(cornersOf(cut)).toEqual(SQUARE);
  expect(placeOf(scrap)).toEqual({ name: 'abc', x: 5, y: 6, angle: 900 });
  expect([cut, scrap, 'red'].map(isCut)).toEqual([true, false, false]);
  expect([cut, scrap, 'red'].map(isScrap)).toEqual([false, true, false]);
  expect(scrapsIn([{ tool: scrap }, { tool: cut }, { tool: scrap }])).toEqual(['abc']);
});

test('the size of a picture is known before it is decoded', async () => {
  const { image, width, height, outline } = scrapNamed(await cutOut(SQUARE, sheet, null));
  expect(sizeOfJpeg(image)).toEqual({ width: 200, height: 200 });
  expect(() => sizeOfJpeg(new Uint8Array(50))).toThrow('Not a picture');
  expect(() => sizeOfJpeg(image.subarray(0, 40))).toThrow('Not a picture');
  await expect(addScrap({ width: width + 2, height, outline, image, secret: null })).rejects.toThrow('Wrong size');
});
