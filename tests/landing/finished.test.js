import { expect, test } from 'vitest';
import { waitFor } from '../unit/helpers.js';
import { $, openPage } from './start.js';

test('the pens put themselves away when the drawing is done', async () => {
  await openPage({ animate: true });
  await waitFor(() => expect($('#touch').classList).toContain('ready'));
  expect($('#held .active').dataset.tool).toBe('black');
});
