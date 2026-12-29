import { expect, test, vi } from 'vitest';
import { $, loadPage } from './start.js';

test('the page says so if the scene cannot be shown', async () => {
  loadPage();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  await import('../../src/main.js');
  expect($('#curtain').textContent).toContain('could not be loaded');
  expect($('#curtain').classList).not.toContain('open');
});
