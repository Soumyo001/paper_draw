import { beforeAll, expect, test } from 'vitest';
import { wait, waitFor } from '../unit/helpers.js';
import { $, openPage } from './start.js';

const sheet = () => $('#cutting .sheet');

beforeAll(() => openPage());

test('whoever was faster than the scissors keeps the photo in one piece', async () => {
  await waitFor(() => {
    // Near enough for the photo to load, but the scissors wait until half of it can be seen.
    const { top, height } = sheet().getBoundingClientRect();
    window.scrollBy(0, top - window.innerHeight + height * 0.2);
    expect($('#new-print').disabled).toBe(false);
  });
  $('#new-print').click();
  sheet().scrollIntoView({ block: 'center' });
  await wait(600);
  expect($('#cutting .scissors').style.left).toBe('');
  expect($('#cutting canvas').getContext('2d').getImageData(320, 440, 1, 1).data[3]).toBe(255);
});
