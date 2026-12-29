import { afterEach, describe, expect, test, vi } from 'vitest';
import { PaperPlane } from '../../src/plane.js';
import { createLayers, setReducedMotion, speedUp, wait, waitFor } from './helpers.js';

const paper = { drawPage: vi.fn() };
const layer = createLayers(1).active;
afterEach(() => speedUp(1));

function createPlane(reducedMotion = false) {
  setReducedMotion(reducedMotion);
  speedUp(6);
  return new PaperPlane(paper);
}

describe('a paper plane', () => {
  test('is folded, flies away, and is gone', async () => {
    const plane = createPlane();
    const onFold = vi.fn();
    const flight = plane.depart(layer, onFold);
    expect(onFold).toHaveBeenCalledOnce();
    expect(plane.busy).toBe(true);
    const [sheet] = plane.group.children;

    await flight;
    expect(sheet.position.x).toBeLessThan(-5);
    expect(sheet.position.y).toBeGreaterThan(5);
    expect(plane.group.children).toHaveLength(0);
    await waitFor(() => expect(plane.busy).toBe(false));
  });

  test('lands on the paper and unfolds into a flat sheet', async () => {
    const plane = createPlane();
    const onUnfold = vi.fn();
    const landing = plane.arrive(layer, onUnfold);
    const [sheet] = plane.group.children;
    expect(onUnfold).not.toHaveBeenCalled();

    await landing;
    expect(onUnfold).toHaveBeenCalledOnce();
    expect(sheet.position.length()).toBeLessThan(0.1);
    expect(sheet.scale.x).toBeCloseTo(1);
    const { position } = sheet.children[0].geometry.attributes;
    for (let i = 0; i < position.count; i += 97) expect(position.getY(i)).toBeCloseTo(0);
  });

  test('flies one at a time', async () => {
    const plane = createPlane();
    const flight = plane.depart(layer, () => {});
    const second = vi.fn();
    await plane.depart(layer, second);
    await plane.arrive(layer, second);
    expect(second).not.toHaveBeenCalled();
    expect(plane.group.children).toHaveLength(1);
    await flight;
  });

  test('is left out if less motion is wanted', async () => {
    const plane = createPlane(true);
    const callback = vi.fn();
    await plane.depart(layer, callback);
    await plane.arrive(layer, callback);
    await wait(50);
    expect(callback).not.toHaveBeenCalled();
    expect(plane.busy).toBe(false);
  });
});
