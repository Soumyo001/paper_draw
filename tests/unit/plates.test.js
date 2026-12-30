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
    expect([plate.width, plate.height]).toEqual([MAX_SIDE, MAX_SIDE / 4]);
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
    expect(plate.width).toBe(MAX_SIDE);
    expect(Math.max(...plate.levels)).toBe(MAX_LEVEL);
  });

  test('unless it is empty or no picture', async () => {
    await expect(carve(await picture(50, 50, disc('white', 'white')))).rejects.toThrow('nothing to feel');
    await expect(carve(new Blob(['Hello'], { type: 'image/png' }))).rejects.toThrow("can't be opened");
  });
});

describe('a plate', () => {
  test('has a name that follows from what is on it', async () => {
    const plate = { width: 2, height: 1, levels: new Uint8Array([0, 15]) };
    const name = await addPlate(plate);
    expect(isPlate(name)).toBe(true);
    expect(plateNamed(name)).toEqual(plate);
    expect(await addPlate({ ...plate })).toBe(name);
    expect(await addPlate({ ...plate, width: 1, height: 2 })).not.toBe(name);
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
