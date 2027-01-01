import { beforeEach, describe, expect, test, vi } from 'vitest';
import { browser, catchUp, findNewer, takeResumed, watchParts } from '../../src/update.js';

let online;
let reload;

beforeEach(() => {
  sessionStorage.clear();
  // Scripts that are added like this don't run.
  document.body.className = '';
  document.body.innerHTML = '<script type="module" src="/assets/old.js?again"></script><p id="message"></p>';
  online = '<script type="module" src="/assets/new.js"></script>';
  vi.spyOn(window, 'fetch').mockImplementation(async () => (online ? new Response(online) : new Response('', { status: 500 })));
  reload = vi.spyOn(browser, 'reload').mockImplementation(() => {});
});

const saved = { state: 'saved' };

test('a newer version is found by the name of its script', async () => {
  expect(await findNewer()).toBe('/assets/new.js');
  online = '<script type="module" src="/assets/old.js"></script>';
  expect(await findNewer()).toBeNull();
  online = '<p>Something else</p>';
  expect(await findNewer()).toBeNull();
  online = null;
  expect(await findNewer()).toBeNull();
  window.fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  expect(await findNewer()).toBeNull();
});

describe('catching up', () => {
  test('loads the page again, once for each version, and opens the desk if it was', async () => {
    expect(await catchUp(saved)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
    expect(takeResumed()).toBe(true);
    expect(takeResumed()).toBe(false);
    expect(await catchUp(saved)).toBe(false);
    online = '<script type="module" src="/assets/newest.js"></script>';
    document.body.className = 'in-menu';
    expect(await catchUp(saved)).toBe(true);
    expect(takeResumed()).toBe(false);
  });

  test('never costs anyone their drawings', async () => {
    expect(await catchUp({ state: 'elsewhere' })).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    expect(document.querySelector('#message').textContent).toContain('Export what you want to keep');
  });
});

test('a part that is no longer online makes it catch up', async () => {
  watchParts(saved);
  window.dispatchEvent(new Event('vite:preloadError'));
  await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
});
