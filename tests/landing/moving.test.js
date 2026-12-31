import { beforeAll, expect, test } from 'vitest';
import { nextFrame, wait, waitFor } from '../unit/helpers.js';
import { $, inked, onSheet, openPage, pixel, point, setMotion } from './start.js';

let atFirst;
beforeAll(async () => {
  await openPage({ animate: true });
  atFirst = inked($('#ink'));
});

const beam = () => $('#dark .sheet').style.getPropertyValue('--x');

test('the pens go on with the drawing, and change colours', async () => {
  // The pens wait for no one, but the tool of the visitor stays out of their way.
  point('move', onSheet(100, 100));
  await waitFor(() => expect($('#held .active').dataset.tool).toBe('marker'));
  await waitFor(() => expect(inked($('#ink'))).toBeGreaterThan(atFirst));
  point('leave', {});
  window.dispatchEvent(new Event('resize'));
  await waitFor(() => expect($('#held .active').dataset.tool).toBe('black'));
  expect($('#touch').classList).not.toContain('ready');
});

test('the drawing is finished at once when someone starts to draw', () => {
  const before = inked($('#ink'));
  point('down', onSheet(500, 20));
  expect(inked($('#ink'))).toBeGreaterThan(before);
  // The waves come last.
  expect($('#touch').classList).toContain('ready');
  expect(pixel($('#ink'), 500, 20)[3]).toBe(255);
  point('up', onSheet(500, 20));
});

test('the flipbook plays while it can be seen', async () => {
  const top = () => [...document.querySelectorAll('#book .page')].findIndex(({ style }) => style.transform.includes('34px'));
  expect($('#play').textContent).toBe('Pause');
  await wait(300);
  expect(top()).toBe(0);
  $('#book').scrollIntoView();
  await waitFor(() => expect(top()).toBeGreaterThan(0));
  $('#play').click();
  expect($('#play').textContent).toBe('Play');
  const page = top();
  await wait(300);
  expect(top()).toBe(page);
  $('#play').click();
});

test('the lamp wanders over the dark sheet, unless someone holds it', async () => {
  $('#dark').scrollIntoView();
  const before = beam();
  await waitFor(() => expect(beam()).not.toBe(before));
  point('move', { clientX: 0, clientY: 0 }, { target: $('#dark') });
  for (let i = 0; i < 4; i++) await nextFrame();
  expect(beam()).toBe('0%');
  point('leave', {}, { target: $('#dark') });
  await waitFor(() => expect(beam()).not.toBe('0%'));
});

test('everything stops when less motion is wanted', async () => {
  setMotion(false);
  expect($('#play').textContent).toBe('Play');
  await nextFrame();
  await nextFrame();
  const before = beam();
  for (let i = 0; i < 4; i++) await nextFrame();
  expect(beam()).toBe(before);
});
