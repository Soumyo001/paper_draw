import { describe, expect, test, vi } from 'vitest';
import { platesIn } from '../../src/pencil.js';
import { addPlate, carve, Collection, isPlate, MAX_LEVEL, MAX_PLATES, MAX_SIDE, plateNamed } from '../../src/plates.js';
import { drawHeights, heightsOf, reliefOf } from '../../src/relief.js';
import { drawThing } from '../../src/things.js';
import { countEvents } from './helpers.js';

/** A picture file that `draw` paints. */
async function picture(width, height, draw) {
  const canvas = new OffscreenCanvas(width, height);
  draw(canvas.getContext('2d'));
  return canvas.convertToBlob();
}

/** A disc in the middle of a picture. */
const disc = (background, color) => (ctx) => {
  const { width, height } = ctx.canvas;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.fillStyle = color;
  ctx.arc(width / 2, height / 2, height / 4, 0, 7);
  ctx.fill();
};
const levelAt = ({ width, levels }, x, y) => levels[y * width + x];

describe('a picture becomes a plate', () => {
  test.each([
    ['dark on light', 'white', 'black'],
    ['light on dark', 'black', 'white'],
    ['pale', '#ffffff', '#cccccc'],
    ['black on nothing', null, 'black'],
    ['white on nothing', null, 'white'],
  ])('with what stands out raised: %s', async (_, background, color) => {
    const plate = await carve(await picture(100, 60, disc(background, color)));
    expect([plate.width, plate.height, plate.levels.length]).toEqual([100, 60, 6000]);
    expect(levelAt(plate, 50, 30)).toBe(MAX_LEVEL);
    expect(levelAt(plate, 2, 2)).toBe(0);
  });

  test('of a limited size, in its own proportions', async () => {
    const plate = await carve(await picture(800, 200, disc('white', 'black')));
    expect([plate.width, plate.height, plate.photo]).toEqual([192, 48, false]);
    const thin = await carve(await picture(1000, 1, (ctx) => ctx.fillRect(0, 0, 400, 1)));
    expect(thin.height).toBe(1);
  });

  test('even if only a few dots are drawn', async () => {
    const plate = await carve(await picture(100, 100, (ctx) => ctx.fillRect(50, 50, 3, 3)));
    expect(levelAt(plate, 51, 51)).toBe(MAX_LEVEL);
  });

  test('also from a drawing without a size', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M3 3h4v4H3z"/></svg>';
    const file = new Blob([svg], { type: 'image/svg+xml' });
    expect(Math.max(...(await carve(file)).levels)).toBe(MAX_LEVEL);
    // Some browsers say that it has none, others make one up.
    for (const side of ['naturalWidth', 'naturalHeight']) vi.spyOn(HTMLImageElement.prototype, side, 'get').mockReturnValue(0);
    const plate = await carve(file);
    expect(plate.width).toBe(192);
    expect(Math.max(...plate.levels)).toBe(MAX_LEVEL);
  });

  test('unless it is empty or no picture', async () => {
    await expect(carve(await picture(50, 50, disc('white', 'white')))).rejects.toThrow('nothing to feel');
    await expect(carve(new Blob(['Hello'], { type: 'image/png' }))).rejects.toThrow('PNG, JPG, WebP or SVG');
  });
});

describe('a photo', () => {
  /** Stripes that hardly stand out, in a dark and in a light half. */
  const stripes = (ctx) => {
    const { width, height } = ctx.canvas;
    for (let x = 0; x < width; x += 20) {
      const [stripe, half] = [(x / 20) % 2, x < width / 2 ? 25 : 215];
      ctx.fillStyle = `rgb(${Array(3).fill(half + stripe * 20)})`;
      ctx.fillRect(x, 0, 20, height);
    }
  };

  test('keeps its details in dark and light areas alike', async () => {
    const plate = await carve(await picture(1200, 900, stripes));
    expect([plate.photo, plate.width, plate.height]).toEqual([true, MAX_SIDE, MAX_SIDE * 0.75]);
    // They differ by a single level of 15 in the photo.
    const contrastAt = (x) => {
      const row = Array.from({ length: 10 }, (_, i) => levelAt(plate, x + i, 100));
      return Math.max(...row) - Math.min(...row);
    };
    expect(contrastAt(50)).toBeGreaterThan(3);
    expect(contrastAt(230)).toBeGreaterThan(3);
  });

  test('never becomes a negative, however dark it is', async () => {
    const plate = await carve(
      await picture(400, 300, (ctx) => {
        ctx.fillRect(0, 0, 400, 300);
        // Light comes in from the side.
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, 130, 300);
      }),
    );
    expect(plate.photo).toBe(true);
    expect(levelAt(plate, 40, 100)).toBeLessThan(levelAt(plate, 200, 100));
  });

  test('is larger than a drawing, dark where it is dark, and leaves no trace beside it', async () => {
    const levels = Uint8Array.from({ length: 80 * 60 }, (_, i) => (i % 80 < 40 ? 15 : 0));
    const [photo, drawing] = await Promise.all([true, false].map((kind) => addPlate({ photo: kind, width: 80, height: 60, levels })));
    const { size, touch } = reliefOf(photo);
    expect(size).toBeGreaterThan(reliefOf(drawing).size);
    const at = (x, y) => touch[Math.round(y * size) * size + Math.round(x * size)];
    expect(at(0.25, 0.5)).toBeGreaterThan(0.9);
    expect(at(0.75, 0.5)).toBeLessThan(0.1);
    expect(at(0.5, 0.05)).toBe(0.5);
    // In the drawer, it looks like the photo.
    const brightness = (name, x) => drawHeights(name, 100).getContext('2d').getImageData(x, 50, 1, 1).data[0];
    expect(brightness(photo, 25)).toBeLessThan(brightness(photo, 75));
    expect(brightness(drawing, 25)).toBeGreaterThan(brightness(drawing, 75));
  });
});

describe('a plate', () => {
  test('has a name that follows from what is on it', async () => {
    const plate = { photo: false, width: 2, height: 1, levels: new Uint8Array([0, 15]) };
    const name = await addPlate(plate);
    expect(isPlate(name)).toBe(true);
    expect(plateNamed(name)).toEqual(plate);
    expect(await addPlate({ ...plate })).toBe(name);
    expect(await addPlate({ ...plate, width: 1, height: 2 })).not.toBe(name);
    expect(await addPlate({ ...plate, photo: true })).not.toBe(name);
    expect(isPlate('coin')).toBe(false);
  });

  test('can be felt where it is raised, and not beside it', async () => {
    const name = await addPlate(await carve(await picture(100, 60, disc('white', 'black'))));
    const { size, touch } = reliefOf(name);
    const middle = Math.floor(size / 2);
    expect(touch[middle * size + middle]).toBeGreaterThan(0.8);
    expect(touch[0]).toBe(0.5);
    // The edge of the plate leaves no line.
    expect(touch[middle * size + 3]).toBe(0.5);
    // It can be seen as a whole, though.
    const alpha = (x, y) => drawHeights(name, 100).getContext('2d').getImageData(x, y, 1, 1).data[3];
    expect([alpha(1, 50), alpha(1, 1)]).toEqual([255, 0]);
    expect(heightsOf(name).width).toBe(size);
  });

  test('is found in the strokes that were drawn over it', () => {
    const tools = ['red', 'pencil', 'pencil:coin,1,2;own-a,3,4', 'pencil:own-a,5,6;own-b,7,8'];
    expect(platesIn(tools.map((tool) => ({ tool })))).toEqual(['own-a', 'own-b']);
  });
});

test('things have a colour on their buttons', () => {
  const canvas = drawThing('coin', 60);
  const [r, , b, a] = canvas.getContext('2d').getImageData(30, 57, 1, 1).data;
  expect(a).toBe(255);
  expect(r).toBeGreaterThan(b);
  expect(canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3]).toBe(0);
});

test('a collection has every picture once, and is full at some point', () => {
  const collection = new Collection();
  const changed = countEvents(collection, 'change');
  for (const name of ['own-1', 'own-2', 'own-1']) collection.add(name);
  expect(collection.names).toEqual(['own-2', 'own-1']);
  collection.remove('own-2');
  expect(collection.names).toEqual(['own-1']);
  expect(changed).toHaveBeenCalledTimes(4);
  for (let i = 2; i <= MAX_PLATES; i++) {
    expect(collection.isFull).toBe(false);
    collection.add(`own-${i}`);
  }
  expect(collection.isFull).toBe(true);
});
