import { beforeAll, expect, test } from 'vitest';
import { wait, waitFor } from '../unit/helpers.js';
import { $, openPage } from './start.js';

const sheet = () => $('#cutting .sheet');
const scissors = () => $('#cutting .scissors').style;

beforeAll(() => openPage({ animate: true }));

test('whoever takes the scissors while they cut by themselves has them from then on', async () => {
  await waitFor(() => {
    sheet().scrollIntoView({ block: 'center' });
    expect(Number.parseFloat(scissors().left)).toBeGreaterThan(10);
  });
  const event = new PointerEvent('pointerdown', { bubbles: true, isPrimary: true });
  Object.defineProperties(event, { offsetX: { value: 0 }, offsetY: { value: 0 } });
  sheet().dispatchEvent(event);
  await wait(500);
  expect(scissors().left).toBe('0%');
  expect($('#cutting canvas').getContext('2d').getImageData(320, 440, 1, 1).data[3]).toBe(255);
});
