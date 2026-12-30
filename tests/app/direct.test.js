import { expect, test } from 'vitest';
import { $, startApp } from './start.js';

test('coming from the landing page, the desk is open right away', async () => {
  await startApp({ hash: 'desk', inMenu: true });
  expect($('#menu').hidden).toBe(true);
  expect($('#layers').inert).toBe(false);
  $('#open-menu').click();
  expect($('#menu').hidden).toBe(false);
  // The title and tagline are the same as on the landing page.
  expect($('#menu h1').textContent).toBe('Pen & Paper');
});
