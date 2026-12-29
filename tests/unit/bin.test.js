import { afterEach, describe, expect, test, vi } from 'vitest';
import { Raycaster, Vector3 } from 'three';
import { Bin } from '../../src/bin.js';
import { countEvents, createLayers, nextFrame, setReducedMotion, speedUp } from './helpers.js';

const paper = { drawPage: vi.fn() };
afterEach(() => speedUp(1));

function createBin({ count = 3, reducedMotion = true } = {}) {
  setReducedMotion(reducedMotion);
  const layers = createLayers(count);
  return { layers, bin: new Bin(layers, paper) };
}

const sheets = (bin) => bin.group.children.slice(1);
const rayFrom = (x, y, z) => new Raycaster(new Vector3(x, y, z), new Vector3(0, -1, 0));

describe('the bin', () => {
  test('keeps deleted layers and gives back the newest first', () => {
    const { bin, layers } = createBin();
    const [first, second, third] = layers.layers;
    expect(bin.newest).toBeNull();
    layers.remove(first);
    layers.remove(second);
    expect(bin.newest).toBe(second);
    expect(sheets(bin)).toHaveLength(2);
    bin.takeOut();
    bin.takeOut();
    expect(layers.layers).toEqual([first, second, third]);
    expect(sheets(bin)).toHaveLength(0);
  });

  test('gives back a layer from the middle, and lets the others sink', () => {
    const { bin, layers } = createBin({ count: 6 });
    const removed = layers.layers.slice(0, 4);
    for (const layer of removed) layers.remove(layer);
    const top = sheets(bin)[3];
    // Movements end with one more frame, and until then a sheet is left alone.
    return nextFrame()
      .then(nextFrame)
      .then(() => {
        const height = top.position.y;
        bin.takeOut(removed[0]);
        expect(layers.active).toBe(removed[0]);
        expect(top.position.y).toBeLessThan(height);
      });
  });

  test('ignores layers that are not in it', () => {
    const { bin, layers } = createBin();
    const changes = countEvents(bin, 'change');
    bin.takeOut();
    bin.takeOut(layers.active);
    expect(changes).not.toHaveBeenCalled();
  });

  test('gives up the oldest layer when it is full', () => {
    const { bin, layers } = createBin({ count: 12 });
    const discarded = countEvents(bin, 'discard');
    const [oldest] = layers.layers;
    for (const layer of layers.layers.slice(0, 9)) layers.remove(layer);
    expect(discarded).toHaveBeenCalledOnce();
    expect(discarded.mock.calls[0][0].layer).toBe(oldest);
    expect(sheets(bin)).toHaveLength(8);
  });

  test('can be clicked', () => {
    const { bin, layers } = createBin();
    const [first] = layers.layers;
    layers.remove(first);
    bin.group.updateMatrixWorld(true);
    expect(bin.handleClick(rayFrom(0, 10, 0))).toBe(false);
    expect(layers.layers).not.toContain(first);
    expect(bin.handleClick(rayFrom(-6.35, 10, 2.2))).toBe(true);
    expect(layers.layers).toContain(first);
  });
});

describe('a crumpled sheet', () => {
  test('flies into the bin and back', async () => {
    const { bin, layers } = createBin({ reducedMotion: false });
    speedUp(8);
    const [first] = layers.layers;
    layers.remove(first);
    expect(bin.busy).toBe(true);
    const [sheet] = sheets(bin);
    await vi.waitFor(() => expect(bin.busy).toBe(false), 5000);
    expect(sheet.position.distanceTo(new Vector3(-6.35, 0, 2.2))).toBeLessThan(1);

    bin.takeOut();
    expect(layers.layers).not.toContain(first);
    await vi.waitFor(() => expect(layers.layers).toContain(first), 5000);
    await vi.waitFor(() => expect(bin.busy).toBe(false), 5000);
  });

  test('can be taken out while it is still flying, and others sink meanwhile', async () => {
    const { bin, layers } = createBin({ count: 8, reducedMotion: false });
    speedUp(8);
    const [first, second, third, fourth, fifth] = layers.layers;
    for (const layer of [first, second, third, fourth]) layers.remove(layer);
    await vi.waitFor(() => expect(bin.busy).toBe(false), 5000);
    const heights = sheets(bin).map(({ position }) => position.y);
    layers.remove(fifth);
    bin.takeOut(first);
    bin.takeOut(fifth);
    await vi.waitFor(() => expect(bin.busy).toBe(false), 5000);
    expect(sheets(bin)).toHaveLength(3);
    expect(sheets(bin)[2].position.y).toBeLessThan(heights[3]);
  });

  test('that is given up while it still moves is gone at once', () => {
    const { bin, layers } = createBin({ count: 10, reducedMotion: false });
    for (const layer of layers.layers.slice(0, 9)) layers.remove(layer);
    expect(sheets(bin)).toHaveLength(8);
  });
});
