import { expect, test, vi } from 'vitest';
import { loadAssets, MissingFile } from '../../src/assets.js';
import { explain } from '../../src/trouble.js';
import { $, loadPage } from './start.js';

test('the page says so if the scene cannot be shown', async () => {
  loadPage();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  await import('../../src/main.js');
  expect($('#curtain').textContent).toContain('3D graphics');
  expect($('#curtain').classList).not.toContain('open');
});

test('the page says what else may be wrong', () => {
  expect(explain(new MissingFile('pen.glb'))).toContain('connection');
  expect(explain(new Error('Something else'))).toContain('(Something else)');
});

test('a file that cannot be downloaded at first is tried again', async () => {
  const { fetch } = window;
  let failures = 1;
  vi.spyOn(window, 'fetch').mockImplementation(async (request) => {
    if (request.url?.includes('eraser.glb') && failures-- > 0) throw new TypeError('Failed to fetch');
    return fetch(request);
  });
  expect((await loadAssets()).eraser).toBeDefined();
  failures = Infinity;
  await expect(loadAssets()).rejects.toThrow('eraser.glb could not be downloaded');
});
