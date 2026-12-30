import { Color, SRGBColorSpace } from 'three';
import { beforeEach, describe, expect, test } from 'vitest';
import { colorOf, describe as inWords, Mixture } from '../../src/mixture.js';
import { countEvents } from './helpers.js';

beforeEach(() => localStorage.clear());

const hsl = (drops) => {
  const { h, s, l } = new Color(colorOf(drops)).getHSL({}, SRGBColorSpace);
  return { hue: Math.round(h * 360), saturation: s, lightness: l };
};

describe('mixing', () => {
  test.each([
    ['yellow and blue', 'green', { yellow: 1, blue: 1 }, 80, 150],
    ['red and yellow', 'orange', { red: 1, yellow: 2 }, 15, 40],
    ['red and blue', 'violet', { red: 1, blue: 1 }, 250, 300],
  ])('%s gives %s', (_, __, drops, from, to) => {
    const { hue, saturation } = hsl(drops);
    expect(hue).toBeGreaterThan(from);
    expect(hue).toBeLessThan(to);
    expect(saturation).toBeGreaterThan(0.3);
  });

  test('all of them gives something dull', () => {
    const { saturation } = hsl({ red: 1, yellow: 1, blue: 1 });
    expect(saturation).toBeLessThan(0.3);
  });

  test('with water gets lighter, with black darker', () => {
    const { lightness } = hsl({ red: 1 });
    expect(hsl({ red: 1, water: 3 }).lightness).toBeGreaterThan(lightness);
    expect(hsl({ red: 1, black: 1 }).lightness).toBeLessThan(lightness);
  });

  test('depends on the proportions only', () => {
    expect(colorOf({ red: 2, blue: 4 })).toBe(colorOf({ blue: 2, red: 1 }));
  });

  test('nothing, or only water, is no ink', () => {
    expect(colorOf({})).toBeNull();
    expect(colorOf({ water: 3 })).toBeNull();
  });

  test('can be put into words', () => {
    expect(inWords({ red: 1, yellow: 3 })).toBe('3 yellow, 1 red');
    expect(inWords({})).toBe('');
  });
});

describe('the inkwell', () => {
  test('has some ink in it from the start, and collects drops', () => {
    const mixture = new Mixture();
    expect(mixture.color).not.toBeNull();
    const changes = countEvents(mixture, 'change');
    mixture.pour();
    mixture.add('blue');
    mixture.add('blue');
    expect(mixture.drops).toEqual({ blue: 2 });
    expect(changes).toHaveBeenCalledTimes(3);
  });

  test('can be full', () => {
    const mixture = new Mixture();
    const full = countEvents(mixture, 'full');
    mixture.pour({ red: 23 });
    mixture.add('blue');
    expect(mixture.level).toBe(1);
    expect(full).not.toHaveBeenCalled();
    mixture.add('blue');
    expect(full).toHaveBeenCalledOnce();
    expect(mixture.drops).toEqual({ red: 23, blue: 1 });
  });

  test('remembers the last colours that were used, each of them once', () => {
    const mixture = new Mixture();
    const inks = ['red', 'yellow', 'blue', 'black'];
    for (const ink of [...inks, 'red', 'red']) {
      mixture.pour({ [ink]: 1 });
      mixture.use();
    }
    expect(mixture.recent.map((drops) => Object.keys(drops)[0])).toEqual(['red', 'black', 'blue', 'yellow']);
    for (let water = 1; water < 5; water++) {
      mixture.pour({ red: 1, water });
      mixture.use();
    }
    expect(mixture.recent).toHaveLength(6);
    expect(mixture.recent[0]).toEqual({ red: 1, water: 4 });
  });

  test('is still the same on the next visit', () => {
    const mixture = new Mixture();
    mixture.pour({ red: 2, water: 1 });
    mixture.use();
    const next = new Mixture();
    expect(next.color).toBe(mixture.color);
    expect(next.recent).toEqual(mixture.recent);
  });
});

test('colours are those of Three.js, which mixed them at first', () => {
  const INKS = { red: [0.75, 0.012, 0.1], yellow: [0.98, 0.75, 0.01], blue: [0.02, 0.22, 0.65], black: [0.012, 0.012, 0.016], water: [1, 1, 1] };
  const names = Object.keys(INKS);
  for (let i = 1; i < 1024; i++) {
    // Up to 3 drops of each.
    const drops = Object.fromEntries(names.map((name, k) => [name, (i >> (k * 2)) & 3]));
    const total = Object.values(drops).reduce((sum, count) => sum + count, 0);
    if (total === drops.water) continue;
    const light = [0, 1, 2].map((c) => names.reduce((left, name) => left * INKS[name][c] ** (drops[name] / total), 1));
    expect(colorOf(drops)).toBe(`#${new Color().setRGB(...light).getHexString()}`);
  }
});
