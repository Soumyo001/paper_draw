import { beforeAll, expect, test } from 'vitest';
import { waitFor } from '../unit/helpers.js';
import { $, openPage } from './start.js';

const sheet = () => $('#cutting .sheet');
const opacity = (x, y) => $('#cutting canvas').getContext('2d').getImageData(x, y, 1, 1).data[3];

beforeAll(() => openPage());

test('the mountain is cut out at once when less motion is wanted', async () => {
  await waitFor(() => {
    // The page still moves while it loads.
    sheet().scrollIntoView({ block: 'center' });
    expect(opacity(1180, 270)).toBe(255);
  });
  expect(opacity(320, 440)).toBe(0);
  expect($('#cutting .scissors').style.top).toMatch(/^65\.3/);
});
