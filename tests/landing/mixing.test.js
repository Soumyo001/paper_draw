import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { colorOf } from '../../src/mixture.js';
import { waitFor } from '../unit/helpers.js';
import { $, inked, openPage, pixel, setMotion } from './start.js';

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

describe('drops', () => {
  const drops = () => [...document.querySelectorAll('.drop')];
  beforeAll(async () => {
    // The pictures are only loaded, and have a height, once they are on the screen.
    $('.bench').scrollIntoView();
    await waitFor(() => expect($('.inside').offsetHeight).toBeGreaterThan(50));
  });
  beforeEach(() => {
    for (const drop of drops()) drop.remove();
    $('#rinse').click();
    setMotion(true);
  });

  test.each(['red', 'yellow', 'blue', 'black', 'water'])('of %s fall into the inkwell', async (name) => {
    add(name);
    const [drop] = drops();
    const [fall] = drop.getAnimations();
    fall.pause();
    const middle = () => {
      const { x, y, width, height } = drop.getBoundingClientRect();
      return [x + width / 2, y + height / 2];
    };
    const bottle = $(`[data-ink="${name}"]`).getBoundingClientRect();
    fall.currentTime = 0;
    expect(middle()[0]).toBeCloseTo(bottle.x + bottle.width / 2, 0);
    fall.currentTime = fall.effect.getTiming().duration - 1;
    const [x, y] = middle();
    const { left, right, top, bottom } = $('.inside').getBoundingClientRect();
    expect(Math.abs(x - (left + right) / 2)).toBeLessThan(5);
    expect(y).toBeGreaterThan(top);
    expect(y).toBeLessThan(bottom);
    fall.play();
    await waitFor(() => expect(drops()).toHaveLength(0));
  });

  test('stop when the inkwell is full', () => {
    add(...Array(30).fill('blue'));
    expect(drops()).toHaveLength(24);
  });

  test('are not shown if less motion is wanted', () => {
    setMotion(false);
    add('red');
    expect(drops()).toHaveLength(0);
    expect(saved()).toEqual({ red: 1 });
  });
});
