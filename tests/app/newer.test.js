import { expect, test, vi } from 'vitest';
import { expectReply } from '../../src/mailbox.js';
import { sendPlane } from '../../src/post.js';
import { browser } from '../../src/update.js';
import { fakeStore, lineMarks, wait, waitFor } from '../unit/helpers.js';
import { $, app, startApp } from './start.js';

const drawing = { name: 'New', strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] };

test('planes from a newer version make an old tab catch up instead of calling them damaged', async () => {
  await startApp();
  const reload = vi.spyOn(browser, 'reload').mockImplementation(() => {});
  let newer = 'newer';
  // Scripts that are added like this don't run.
  document.querySelector('#message').insertAdjacentHTML('afterend', '<script type="module" src="/assets/old.js"></script>');
  vi.spyOn(console, 'error').mockImplementation(() => {});

  const store = fakeStore();
  const answer = window.fetch.getMockImplementation();
  window.fetch.mockImplementation((url, options) =>
    url === window.location.pathname ? Promise.resolve(new Response(`<script type="module" src="/assets/${newer}.js"></script>`)) : answer(url, options),
  );

  // Coming back to the tab is no reason to, however long that took.
  const later = Date.now() + 3_600_000;
  vi.spyOn(Date, 'now').mockReturnValue(later);
  document.dispatchEvent(new Event('visibilitychange'));
  await wait(300);
  expect(reload).not.toHaveBeenCalled();
  Date.now.mockRestore();

  window.location.hash = 'plane=1.unknown';
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect($('#message').textContent).not.toContain('damaged');

  // A reply it can't read stays where it is.
  newer = 'newest';
  const { key } = await sendPlane(drawing);
  expectReply(key, true);
  await sendPlane(drawing, key);
  const [id, reply] = [...store].at(-1);
  store.set(id, new Uint8Array(80));
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
  store.set(id, reply);
  newer = 'old';
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(app.LayerStack.layers[0].name).toBe('Reply to New'));

  // What nobody can read is damaged.
  window.location.hash = 'plane=1.broken';
  await waitFor(() => expect($('#message').textContent).toContain('damaged'));
  await wait(100);
  expect(reload).toHaveBeenCalledTimes(2);
});
