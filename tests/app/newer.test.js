import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { expectReply } from '../../src/mailbox.js';
import { sendPlane } from '../../src/post.js';
import { browser } from '../../src/update.js';
import { fakeStore, lineMarks, wait, waitFor } from '../unit/helpers.js';
import { $, app, startApp } from './start.js';

const drawing = { name: 'New', strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] };
const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));
/** The script of the version that is online. This one runs `old`. */
let online;
let reload;
let store;

beforeAll(async () => {
  await startApp();
  // Scripts that are added like this don't run.
  $('#message').insertAdjacentHTML('afterend', '<script type="module" src="/assets/old.js"></script>');
});

beforeEach(() => {
  // A tab only tries each version once.
  sessionStorage.removeItem('updated-to');
  online = 'newer';
  reload = vi.spyOn(browser, 'reload').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  store = fakeStore();
  const answer = window.fetch.getMockImplementation();
  window.fetch.mockImplementation((url, options) =>
    url === window.location.pathname ? Promise.resolve(new Response(`<script type="module" src="/assets/${online}.js"></script>`)) : answer(url, options),
  );
});

test('coming back to a tab is no reason to reload it, however long that took', async () => {
  const later = Date.now() + 3_600_000;
  vi.spyOn(Date, 'now').mockReturnValue(later);
  comeBack();
  await wait(300);
  expect(reload).not.toHaveBeenCalled();
});

test('a plane from a newer version makes an old tab catch up instead of calling it damaged', async () => {
  window.location.hash = 'plane=1.unknown';
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect($('#message').textContent).not.toContain('damaged');
});

test('a reply that it cannot read stays where it is until it can', async () => {
  const { key } = await sendPlane(drawing);
  await sendPlane(drawing, key);
  const [id, reply] = [...store].at(-1);
  store.set(id, new Uint8Array(80));
  // Only now, as the open desk looks for replies by itself, and would take the one that it can read.
  expectReply(key, true);
  comeBack();
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  store.set(id, reply);
  online = 'old';
  comeBack();
  await waitFor(() => expect(app.LayerStack.layers[0].name).toBe('Reply to New'));
});

test('what nobody can read is damaged', async () => {
  online = 'old';
  window.location.hash = 'plane=1.broken';
  await waitFor(() => expect($('#message').textContent).toContain('damaged'));
  expect(reload).not.toHaveBeenCalled();
});
