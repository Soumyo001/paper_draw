import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { colorOf } from '../../src/mixture.js';
import { $, inked, openPage, pixel } from './start.js';

beforeAll(async () => {
  localStorage.clear();
  await openPage();
});

const add = (...names) => names.forEach((name) => $(`[data-ink="${name}"]`).click());
const mixed = () => $('#mixing').style.getPropertyValue('--mixed');
const saved = () => JSON.parse(localStorage.getItem('mixture')).drops;
/** The colour of a line of the fish's tail. */
const fishColor = () => {
  const { data } = $('#sample').getContext('2d').getImageData(580, 300, 160, 400);
  const i = data.findIndex((value, k) => k % 4 === 3 && value === 255);
  return [...data.slice(i - 3, i)];
};

describe('mixing ink', () => {
  beforeEach(() => $('#rinse').click());

  test('gives the same colours as in the app, and draws with them', () => {
    add('yellow', 'blue');
    expect(mixed()).toBe(colorOf({ yellow: 1, blue: 1 }));
    // A canvas may round it.
    fishColor().forEach((value, i) => expect(Math.abs(value - Number.parseInt(mixed().slice(1 + i * 2, 3 + i * 2), 16))).toBeLessThan(3));
    expect($('#amounts').value).toBe('1 yellow, 1 blue');
    // Its eye stays black.
    expect(pixel($('#sample'), 112, 233, 400).slice(0, 3)).toEqual([17, 18, 22]);
  });

  test('is kept for the desk', () => {
    add('red', 'red', 'black');
    expect(saved()).toEqual({ red: 2, black: 1 });
  });

  test('leaves nothing on paper without any ink', () => {
    expect($('#amounts').value).toBe('Empty');
    expect($('#rinse').disabled).toBe(true);
    expect(inked($('#sample'))).toBe(0);
    add('water');
    expect(inked($('#sample'))).toBe(0);
    expect($('#rinse').disabled).toBe(false);
  });

  test('ends when the inkwell is full', () => {
    add(...Array(30).fill('blue'));
    expect(saved()).toEqual({ blue: 24 });
    expect($('#amounts').value).toContain('full');
    expect($('[data-ink="red"]').disabled).toBe(true);
    $('#rinse').click();
    expect($('[data-ink="red"]').disabled).toBe(false);
  });

  test('shows what was mixed in the app when someone comes back', () => {
    localStorage.setItem('mixture', JSON.stringify({ drops: { red: 1 }, recent: [] }));
    window.dispatchEvent(new Event('pageshow'));
    expect(mixed()).toBe(colorOf({ red: 1 }));
  });
});
