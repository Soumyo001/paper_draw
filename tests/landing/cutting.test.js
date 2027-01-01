import { beforeAll, describe, expect, test } from 'vitest';
import { wait, waitFor } from '../unit/helpers.js';
import { $, openPage } from './start.js';

const sheet = () => $('#cutting .sheet');
const scissors = () => $('#cutting .scissors').style;
const fresh = () => $('#new-print');

/** A pointer event at a place on the sheet, in pixels of its canvas. */
function point(type, x = 0, y = 0, options = {}) {
  const event = new PointerEvent(`pointer${type}`, { bubbles: true, isPrimary: true, ...options });
  Object.defineProperties(event, {
    offsetX: { value: (x / 1400) * sheet().offsetWidth },
    offsetY: { value: (y / 980) * sheet().offsetHeight },
  });
  sheet().dispatchEvent(event);
}

function drag(places, options) {
  point('down', ...places[0], options);
  for (const place of places.slice(1)) point('move', ...place, options);
  point('up', ...places.at(-1), options);
}

const around = ([x, y], size = 60) => [[x - size, y - size], [x + size, y - size], [x + size, y + size], [x - size, y + size]];
const pixel = ([x, y]) => [...$('#cutting canvas').getContext('2d').getImageData(x, y, 1, 1).data];
const isGrass = (place) => {
  const [, green, blue, opacity] = pixel(place);
  return opacity === 255 && green > blue + 20;
};
const isBare = (place) => pixel(place)[3] === 0;
const isPhoto = (place) => pixel(place)[3] === 255;

/** Places on the photo, on the grass, and beside it. */
const GRASS = [300, 740];
const MORE_GRASS = [600, 740];
const MOUNTAIN = [320, 440];
const BESIDE = [1180, 270];
const EMPTY = [1180, 700];

beforeAll(() => openPage({ animate: true }));

/** Starts again with a photo in one piece. */
async function start() {
  fresh().click();
  await waitFor(() => expect(isGrass(GRASS) && isGrass(MORE_GRASS) && isPhoto(MOUNTAIN) && isBare(BESIDE) && isBare(EMPTY)).toBe(true));
}

/** Waits until there is a loose piece at a place, which can be held. */
const isLoose = (place) =>
  waitFor(() => {
    point('move', ...place);
    expect(sheet().classList.contains('grabs')).toBe(true);
  });

describe('the photo that can be cut up', () => {
  test('is only printed when someone comes near, and nothing can be cut before', async () => {
    await wait(200);
    expect(fresh().disabled).toBe(true);
    drag(around(GRASS));
    expect(scissors().left).toBe('');
  });

  test('has a mountain cut out of it by itself, which is laid beside it', async () => {
    sheet().scrollIntoView({ block: 'center' });
    await waitFor(() => expect(Number.parseFloat(scissors().left)).toBeGreaterThan(0));
    // They must not start before the photo is there.
    expect(fresh().disabled).toBe(false);
    await waitFor(() => expect(isPhoto(MOUNTAIN)).toBe(true));
    await waitFor(() => expect(isPhoto(BESIDE) && isBare(MOUNTAIN)).toBe(true));
    await waitFor(() => expect(scissors().top).toMatch(/^65\.3/));
  });

  test('can be cut by the visitor, and the piece can be dragged', async () => {
    await start();
    drag(around(GRASS));
    // It lies where it was cut out.
    await isLoose(GRASS);
    drag([GRASS, [800, 700], EMPTY]);
    await waitFor(() => expect(isGrass(EMPTY) && isBare(GRASS)).toBe(true));
    point('move', ...BESIDE);
    expect(sheet().classList.contains('grabs')).toBe(false);
    expect(scissors().left).toMatch(/^84\.2/);
  });

  test('has the last piece glued down by the next cut', async () => {
    await start();
    drag(around(GRASS));
    await isLoose(GRASS);
    drag([GRASS, EMPTY]);
    drag(around(MORE_GRASS));
    await isLoose(MORE_GRASS);
    drag([MORE_GRASS, BESIDE]);
    await waitFor(() => expect(isGrass(EMPTY) && isGrass(BESIDE) && isBare(MORE_GRASS)).toBe(true));
    // What is glued down can't be dragged, but cut.
    point('move', ...EMPTY);
    expect(sheet().classList.contains('grabs')).toBe(false);
  });

  test('ignores cuts around nothing, other buttons and other fingers', async () => {
    await start();
    drag([GRASS, [310, 742]]);
    drag(around(GRASS), { button: 2 });
    drag(around(GRASS), { isPrimary: false });
    await wait(300);
    point('move', ...GRASS);
    expect(sheet().classList.contains('grabs')).toBe(false);
    expect(isGrass(GRASS)).toBe(true);
  });

  test('can be cut beyond the edge of the sheet', async () => {
    await start();
    drag([[1100, 600], [1600, 600], [1600, 800], [1100, 800]]);
    await isLoose(EMPTY);
    await waitFor(() => expect(pixel(EMPTY)[3]).toBe(255));
  });

  test('comes back in one piece, even while it is being cut', async () => {
    await start();
    drag(around(GRASS));
    fresh().click();
    await wait(400);
    await waitFor(() => expect(isGrass(GRASS)).toBe(true));
    point('move', ...GRASS);
    expect(sheet().classList.contains('grabs')).toBe(false);
  });
});

test('the drawing with ruler and compass has round wheels', async () => {
  const canvas = $('[data-mark="bicycle"]');
  canvas.scrollIntoView({ block: 'center' });
  const ink = (x, y) => canvas.getContext('2d').getImageData(Math.round(x * 1.4), Math.round(y * 1.4), 1, 1).data[3];
  await waitFor(() => expect(ink(560, 385)).toBe(255));
  for (let i = 0; i < 24; i++) {
    const angle = (i / 12) * Math.PI;
    expect(ink(710 + Math.cos(angle) * 150, 385 + Math.sin(angle) * 150)).toBe(255);
  }
});
