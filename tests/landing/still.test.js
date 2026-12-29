import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { chooseLight, chosenLight } from '../../src/daylight.js';
import { nextFrame, waitFor } from '../unit/helpers.js';
import { $, drag, html, inked, onSheet, openPage, pixel, point, slide } from './start.js';

beforeAll(async () => {
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 1, 12, 30) });
  await openPage();
  vi.useRealTimers();
});

const ink = () => $('#ink');
const secret = () => $('#glow canvas');
const take = (tool) => $(`#tray-tools [data-tool="${tool}"]`).click();
const LINE = [[200, 350], [350, 350], [500, 350], [650, 350], [800, 350]];

describe('the sheet on the desk', () => {
  beforeEach(() => {
    take('black');
    $('#new-sheet').click();
  });

  test('can be drawn on, exactly where the pointer is', () => {
    take('red');
    drag(LINE);
    expect(pixel(ink(), 500, 350)).toEqual([227, 0, 27, 255]);
    expect(pixel(ink(), 500, 380)[3]).toBe(0);
    const { left, top } = $('#scene').getBoundingClientRect();
    const { x, y } = new DOMPoint().matrixTransform(new DOMMatrix($('#held').style.transform));
    const end = onSheet(800, 350);
    expect(x).toBeCloseTo(end.clientX - left, 0);
    expect(y).toBeCloseTo(end.clientY - top, 0);
  });

  test('gets thinner lines when the pen is faster', () => {
    const steps = Array.from({ length: 40 }, (_, i) => [200 + i * 15, 350]);
    drag(steps, { after: 200 });
    const slow = inked(ink());
    $('#new-sheet').click();
    drag(steps, { after: 5 });
    expect(slow).toBeGreaterThan(inked(ink()) * 1.4);
  });

  test('ignores tiny moves, other buttons and other fingers', () => {
    drag(LINE, { button: 2 });
    drag(LINE, { isPrimary: false });
    expect(inked(ink())).toBe(0);
    drag([[500, 350], [500.3, 350]]);
    expect(inked(ink())).toBeLessThan(700);
  });

  test('is cleaned by the eraser, more the slower it is', () => {
    drag(LINE);
    take('eraser');
    drag([[500, 300], [500, 350], [500, 400]], { after: 300 });
    expect(pixel(ink(), 500, 350)[3]).toBe(0);
    expect(pixel(ink(), 300, 350)[3]).toBe(255);
  });

  test('hides secret ink once it is dry, until the lamp shines on it', async () => {
    take('secret');
    point('down', onSheet(...LINE[0]));
    for (const place of LINE) point('move', onSheet(...place));
    const fresh = $('#fresh');
    expect(fresh.classList).toContain('wet');
    expect(inked(ink())).toBe(0);
    expect(pixel(secret(), 500, 350)[3]).toBe(255);
    expect(inked(fresh)).toBeGreaterThan(0);
    point('up', onSheet(800, 350));
    expect(fresh.classList).not.toContain('wet');
    await waitFor(() => expect(inked(fresh)).toBe(0));

    expect($('#glow').classList).not.toContain('on');
    take('lamp');
    expect($('#glow').classList).toContain('on');
    point('move', onSheet(500, 350));
    expect(Number.parseFloat($('#glow').style.getPropertyValue('--x'))).toBeCloseTo(500, 0);
    const before = inked(secret());
    drag(LINE);
    expect(inked(secret())).toBe(before);
    expect(inked(ink())).toBe(0);
  });

  test('has a message in secret ink', () => {
    // It is written in the lower left.
    const { data } = secret().getContext('2d').getImageData(96, 500, 500, 120);
    expect(data.some((value) => value > 0)).toBe(true);
  });

  test('gets the tool back when the pointer leaves', () => {
    const { style } = $('#held');
    const resting = style.transform;
    point('down', onSheet(300, 300), { movementX: 20 });
    point('move', onSheet(350, 300), { movementX: 20 });
    expect(style.transform).not.toBe(resting);
    point('leave', onSheet(350, 300));
    expect(style.transform).toBe(resting);
    const before = inked(ink());
    point('move', onSheet(600, 600));
    expect(inked(ink())).toBe(before);
  });

  test('says which tool is in hand', () => {
    take('eraser');
    const pressed = [...document.querySelectorAll('#tray-tools [aria-pressed="true"]')];
    expect(pressed.map(({ textContent }) => textContent)).toEqual(['Eraser']);
    expect($('#held .active').dataset.tool).toBe('eraser');
  });
});

describe('the light on the desk', () => {
  const opacity = (photo) => Number($(`[data-photo="${photo}"]`).style.opacity);
  const lamp = () => $('#lamp');
  const returnToPage = () => window.dispatchEvent(new Event('pageshow'));

  test('follows the clock at first', () => {
    expect($('#clock').value).toBe('12:30');
    expect(opacity('noon')).toBe(1);
    expect(lamp().ariaPressed).toBe('false');
    expect(chosenLight()).toEqual({ hour: null, lamp: null });
  });

  test('changes with the slider, and for the app too', () => {
    slide($('#hour'), 17);
    expect(opacity('noon')).toBe(1);
    expect(opacity('evening')).toBeCloseTo(0.5);
    expect($('#clock').value).toBe('17:00');
    expect(chosenLight()).toEqual({ hour: 17, lamp: false });
    slide($('#hour'), 21.5);
    expect(opacity('night')).toBe(1);
    expect($('header').classList).toContain('dark');
    expect(chosenLight()).toEqual({ hour: 21.5, lamp: true });
  });

  test('has a lamp', () => {
    slide($('#hour'), 13);
    lamp().click();
    expect(lamp().ariaPressed).toBe('true');
    expect(chosenLight()).toEqual({ hour: 21, lamp: true });
    lamp().click();
    expect(chosenLight()).toEqual({ hour: 13, lamp: false });
  });

  test('is what was chosen in the app, after returning from there', () => {
    chooseLight({ hour: 12, lamp: true });
    returnToPage();
    expect($('#clock').value).toBe('21:00');
    chooseLight({ hour: 22, lamp: false });
    returnToPage();
    expect($('#clock').value).toBe('13:00');
  });
});

describe('the dark sheet', () => {
  const beam = () => ['--x', '--y'].map((name) => Number.parseFloat($('#dark .sheet').style.getPropertyValue(name)));

  test('is lit where the pointer is, and the lamp follows', () => {
    const { left, top, width, height } = $('#dark .sheet').getBoundingClientRect();
    const before = $('.torch').style.transform;
    point('move', { clientX: left + width / 4, clientY: top + height / 2 }, { target: $('#dark') });
    expect(beam()[0]).toBeCloseTo(25);
    expect(beam()[1]).toBeCloseTo(50);
    expect($('.torch').style.transform).not.toBe(before);
    point('move', { clientX: left - 500, clientY: top + height * 2 }, { target: $('#dark') });
    expect(beam()).toEqual([0, 100]);
    point('leave', {}, { target: $('#dark') });
  });

  test('stays still if less motion is wanted', async () => {
    $('#dark').scrollIntoView();
    const before = beam();
    for (let i = 0; i < 5; i++) await nextFrame();
    expect(beam()).toEqual(before);
    window.scrollTo(0, 0);
  });
});

describe('the flipbook', () => {
  const depth = (i) => new DOMMatrix(document.querySelectorAll('.page')[i].style.transform).m43;

  test('waits to be played if less motion is wanted', () => {
    expect($('#play').textContent).toBe('Play');
  });

  test('can be pulled apart', () => {
    slide($('#gap'), 10);
    expect(depth(7)).toBe(70);
    slide($('#gap'), 50);
    expect(depth(7)).toBe(350);
  });

  test('shows the page before, unless onion skin is off', () => {
    const player = $('.player canvas');
    const before = inked(player);
    $('#onion').click();
    expect(inked(player)).toBeLessThan(before);
    $('#onion').click();
    expect(inked(player)).toBe(before);
  });

  test('has a speed', () => {
    slide($('#speed'), 20);
    expect($('#speed-value').value).toBe('20');
  });
});

test('every drawing on the page has been drawn', () => {
  const canvases = document.querySelectorAll('[data-mark], [data-picture], .page canvas');
  expect(canvases).toHaveLength(16);
  for (const canvas of canvases) expect(inked(canvas)).toBeGreaterThan(1000);
});

describe('links', () => {
  test('lead to the open desk', () => {
    const links = [...document.querySelectorAll('.start')].map((link) => link.getAttribute('href'));
    expect(links).toEqual(['draw/#desk', 'draw/#desk']);
  });

  test('with a paper plane, from before the desk had its own address, are passed on', () => {
    const [, script] = html.match(/<script>([^]*?)<\/script>/);
    const open = (hash) => {
      const location = { hash, replace: vi.fn() };
      const listen = vi.fn();
      new Function('location', 'addEventListener', script)(location, listen);
      return { location, listen };
    };
    expect(open('#plane=1.abc').location.replace).toHaveBeenCalledWith('draw/#plane=1.abc');

    const { location, listen } = open('#plane');
    expect(location.replace).not.toHaveBeenCalled();
    location.hash = '#plane=1.abc';
    const [type, listener] = listen.mock.calls[0];
    expect(type).toBe('hashchange');
    listener();
    expect(location.replace).toHaveBeenCalled();
  });
});
