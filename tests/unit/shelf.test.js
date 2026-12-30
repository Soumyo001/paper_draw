import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { Mixture } from '../../src/mixture.js';
import { Shelf } from '../../src/shelf.js';
import { countEvents, setReducedMotion, speedUp, waitFor } from './helpers.js';
import { rayAt } from './scene.js';

const BOTTLE = { red: -0.85, yellow: -0.13, blue: 0.59, black: 1.31, water: 2.03 };
const SPONGE = -1.65;
const ROW = -4.6;

beforeEach(() => localStorage.clear());
afterEach(() => speedUp(1));

function createShelf({ reducedMotion = true } = {}) {
  setReducedMotion(reducedMotion);
  const mixture = new Mixture();
  const shelf = new Shelf(mixture);
  shelf.group.updateMatrixWorld(true);
  const [surface] = shelf.well.children.slice(-1);
  const drops = countEvents(shelf, 'drop');
  return { mixture, shelf, surface, drops, click: (x) => shelf.handleClick(rayAt(x, ROW)) };
}

describe('the bottles', () => {
  test('add a drop of what is in them', () => {
    const { mixture, click } = createShelf();
    mixture.pour();
    for (const x of Object.values(BOTTLE)) expect(click(x)).toBe(true);
    expect(mixture.drops).toEqual({ red: 1, yellow: 1, blue: 1, black: 1, water: 1 });
  });

  test('are followed by a sponge that empties the inkwell', () => {
    const { mixture, surface, click } = createShelf();
    expect(surface.visible).toBe(true);
    expect(click(SPONGE)).toBe(true);
    expect(mixture.level).toBe(0);
    expect(surface.visible).toBe(false);
    expect(click(-6)).toBe(false);
  });

  test('say what they are for', () => {
    const labels = createShelf().shelf.things.map(({ text }) => text());
    expect(labels).toHaveLength(6);
    expect(labels[0]).toContain('red');
    expect(labels[4]).toContain('lighter');
    expect(labels[5]).toContain('Sponge');
  });

  test('stay where they are if less motion is wanted', async () => {
    const { shelf, drops, surface, mixture, click } = createShelf();
    click(BOTTLE.blue);
    expect(shelf.busy).toBe(false);
    await waitFor(() => expect(drops).toHaveBeenCalledOnce());
    await waitFor(() => expect(`#${surface.material.color.getHexString()}`).toBe(mixture.color));
  });
});

describe('a bottle in motion', () => {
  test('drips into the inkwell and returns', async () => {
    const { shelf, drops, surface, mixture, click } = createShelf({ reducedMotion: false });
    speedUp(4);
    const [, , blue] = shelf.group.children;
    const home = blue.position.clone();
    const before = surface.material.color.getHex();
    click(BOTTLE.blue);
    expect(shelf.busy).toBe(true);
    // The ink changes when the drop has fallen, not before.
    expect(surface.material.color.getHex()).toBe(before);
    await waitFor(() => expect(drops).toHaveBeenCalledOnce());
    await waitFor(() => expect(shelf.busy).toBe(false));
    expect(blue.position.distanceTo(home)).toBeLessThan(0.001);
    expect(blue.rotation.z).toBeCloseTo(0);
    await waitFor(() => expect(`#${surface.material.color.getHexString()}`).toBe(mixture.color));
  });

  test('can be clicked again', async () => {
    const { shelf, mixture, click } = createShelf({ reducedMotion: false });
    speedUp(4);
    mixture.pour();
    shelf.add('blue');
    shelf.add('blue');
    click(BOTTLE.red);
    await waitFor(() => expect(shelf.busy).toBe(false));
    expect(mixture.drops).toEqual({ blue: 2, red: 1 });
  });

  test('is not needed for a full inkwell', () => {
    const { shelf, mixture } = createShelf({ reducedMotion: false });
    mixture.pour({ red: 24 });
    shelf.add('blue');
    expect(shelf.busy).toBe(false);
  });
});
