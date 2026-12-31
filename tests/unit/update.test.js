import { beforeEach, describe, expect, test, vi } from 'vitest';
import { browser, catchUp, findNewer, stayCurrent, takeResumed } from '../../src/update.js';

const MINUTE = 60_000;
let online;
let reload;
let now;

beforeEach(() => {
  sessionStorage.clear();
  // Scripts that are added like this don't run.
  document.body.className = '';
  document.body.innerHTML = '<script type="module" src="/assets/old.js?again"></script><p id="message"></p>';
  online = '<script type="module" src="/assets/new.js"></script>';
  vi.spyOn(window, 'fetch').mockImplementation(async () => (online ? new Response(online) : new Response('', { status: 500 })));
  reload = vi.spyOn(browser, 'reload').mockImplementation(() => {});
  now = 1_800_000_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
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

describe('a tab that someone comes back to', () => {
  let visibility;
  let desk;
  beforeEach(() => {
    visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    desk = { storage: { state: 'saved' }, history: { canUndo: false, canRedo: false }, bin: { newest: undefined } };
    // Listeners of earlier tests must not answer too.
    const listen = document.addEventListener.bind(document);
    const controller = new AbortController();
    vi.spyOn(document, 'addEventListener').mockImplementation((type, listener) => listen(type, listener, { signal: controller.signal }));
    stayCurrent(desk);
    return () => controller.abort();
  });
  async function goAway(minutes) {
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    now += minutes * MINUTE;
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 30));
  }

  test('catches up, without asking all the time', async () => {
    document.dispatchEvent(new Event('visibilitychange'));
    await goAway(1);
    expect(window.fetch).not.toHaveBeenCalled();
    await goAway(12);
    expect(reload).toHaveBeenCalledOnce();
  });

  test('keeps what could be undone, but not for hours', async () => {
    desk.history.canUndo = true;
    await goAway(12);
    expect(reload).not.toHaveBeenCalled();
    await goAway(40);
    expect(reload).toHaveBeenCalledOnce();
  });

  test('keeps what is in the bin, and what is not saved', async () => {
    desk.bin.newest = {};
    await goAway(40);
    desk.bin.newest = undefined;
    desk.storage.state = 'failed';
    await goAway(40);
    expect(window.fetch).not.toHaveBeenCalled();
  });

  test('catches up when a part of it is no longer online', async () => {
    window.dispatchEvent(new Event('vite:preloadError'));
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
  });
});
