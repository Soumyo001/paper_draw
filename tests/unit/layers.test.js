import { describe, expect, test } from 'vitest';
import { countEvents, createLayers, drawStroke, pixel } from './helpers.js';

const names = ({ layers }) => layers.map(({ name }) => name);

describe('the stack of layers', () => {
  test('starts with empty, numbered layers', () => {
    const stack = createLayers();
    expect(names(stack)).toEqual(['Layer 1', 'Layer 2', 'Layer 3']);
    expect(stack.active).toBe(stack.layers[0]);
    expect(stack.active.hasInk).toBe(false);
  });

  test('selects a layer when it is added', () => {
    const stack = createLayers();
    const changes = countEvents(stack, 'change');
    stack.add();
    expect(stack.active.name).toBe('Layer 4');
    expect(changes).toHaveBeenCalledOnce();
  });

  test('never reuses a number', () => {
    const stack = createLayers();
    stack.remove(stack.layers[2]);
    stack.add();
    expect(names(stack)).toEqual(['Layer 1', 'Layer 2', 'Layer 4']);
  });

  test('keeps the active layer when another one is removed', () => {
    const stack = createLayers();
    const [first, second, third] = stack.layers;
    stack.select(second);
    stack.remove(first);
    expect(stack.active).toBe(second);
    stack.remove(second);
    expect(stack.active).toBe(third);
  });

  test('always keeps one layer, and ignores ones it does not have', () => {
    const stack = createLayers(1);
    const removed = countEvents(stack, 'remove');
    stack.remove(stack.active);
    stack.remove(createLayers(1).active);
    expect(stack.layers).toHaveLength(1);
    expect(removed).not.toHaveBeenCalled();
  });

  test('puts a layer back where it was, or at the end', () => {
    const stack = createLayers();
    const [first, second] = stack.layers;
    stack.remove(second);
    stack.restore(second, 1);
    expect(names(stack)).toEqual(['Layer 1', 'Layer 2', 'Layer 3']);
    stack.remove(first);
    stack.restore(first, 9);
    expect(names(stack)).toEqual(['Layer 2', 'Layer 3', 'Layer 1']);
    expect(stack.active).toBe(first);
  });

  test('can be replaced as a whole', () => {
    const stack = createLayers();
    const layers = [stack.create('A'), stack.create('B')];
    stack.replaceAll(layers, layers[1], 7);
    expect(names(stack)).toEqual(['A', 'B']);
    expect(stack.active.name).toBe('B');
    expect(stack.created).toBe(7);
    stack.add();
    expect(stack.active.name).toBe('Layer 8');
  });

  test('announces new names', () => {
    const stack = createLayers();
    const renames = countEvents(stack, 'rename');
    stack.rename(stack.active, 'Sky');
    expect(stack.active.name).toBe('Sky');
    expect(renames).toHaveBeenCalledOnce();
  });
});

describe('a layer', () => {
  test('has ink only if there is something to see', () => {
    const { active } = createLayers();
    active.strokes.push({ tool: 'red', marks: [] });
    drawStroke(active, 'eraser', [0.1, 0.1], [0.2, 0.2]);
    drawStroke(active, 'finger', [0.1, 0.1], [0.2, 0.2], { strength: 1 });
    drawStroke(active, 'secret', [0.1, 0.1], [0.2, 0.2]);
    expect(active.hasInk).toBe(false);
    drawStroke(active, 'red', [0.1, 0.1], [0.2, 0.2]);
    expect(active.hasInk).toBe(true);
  });

  test('is emptied when it is cleared, and hands over what it contained', () => {
    const stack = createLayers();
    const cleared = countEvents(stack, 'clear');
    drawStroke(stack.active, 'red', [0.1, 0.5], [0.9, 0.5]);
    stack.addSecret();
    const { strokes, secret } = stack.active;
    stack.clearActive();
    expect(stack.active.strokes).toEqual([]);
    expect(stack.active.secret).toBeNull();
    expect(pixel(stack.active, 0.5, 0.5)[3]).toBe(0);
    const { before } = cleared.mock.calls[0][0];
    expect(before.strokes).toBe(strokes);
    expect(before.secret).toBe(secret);
    expect(pixel(before, 0.5, 0.5)[3]).toBe(255);
  });

  test('is not cleared if it is empty already', () => {
    const stack = createLayers();
    const cleared = countEvents(stack, 'clear');
    stack.clearActive();
    expect(cleared).not.toHaveBeenCalled();
  });

  test('gets one surface for secret ink', () => {
    const stack = createLayers();
    stack.addSecret();
    const { secret } = stack.active;
    stack.addSecret();
    expect(stack.active.secret).toBe(secret);
  });
});
