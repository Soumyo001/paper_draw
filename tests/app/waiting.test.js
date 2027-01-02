import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { expectReply } from '../../src/mailbox.js';
import { sendPlane } from '../../src/post.js';
import { fakeStore, lineMarks, wait, waitFor } from '../unit/helpers.js';
import { $, app, click, onPaper, startApp, take } from './start.js';

const drawing = { name: 'Mine', strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] };
const names = () => app.LayerStack.layers.map(({ name }) => name);
/** What the desk does every 15 seconds. */
let lookOut;
let key;

beforeAll(() =>
  startApp({
    prepare: () => {
      const { setInterval } = window;
      vi.spyOn(window, 'setInterval').mockImplementation((callback, milliseconds) => {
        if (milliseconds === 15_000) lookOut = callback;
        else return setInterval(callback, milliseconds);
      });
    },
  }),
);

describe('a desk that stays open', () => {
  // Every test has a store and a plane of its own, and what landed before stays on the desk.
  beforeEach(async () => {
    localStorage.removeItem('sent-planes');
    fakeStore();
    ({ key } = await sendPlane(drawing));
    expectReply(key, true);
  });
  const answer = () => sendPlane(drawing, key);

  test('lands a reply from another computer, as soon as there is one', async () => {
    const before = names();
    lookOut();
    await wait(300);
    expect(names()).toEqual(before);
    // Nobody touches this window, nor comes back to it.
    await answer();
    // Again and again, as it may still be looking, or find that it just did.
    await waitFor(() => {
      lookOut();
      expect(names()[0]).toBe('Reply to Mine');
    });
  });

  test('does not ask while its tab is hidden', async () => {
    await answer();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const before = window.fetch.mock.calls.length;
    lookOut();
    document.dispatchEvent(new Event('visibilitychange'));
    await wait(300);
    expect(window.fetch.mock.calls.length).toBe(before);
  });

  test('does not interrupt someone between two strokes', async () => {
    await answer();
    take('red');
    click(onPaper(0.2, 0.2));
    const touched = performance.now();
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(names()[0]).toBe('Reply to Mine (2)'));
    expect(performance.now() - touched).toBeGreaterThan(1900);
    expect($('#message').textContent).toContain('came back with a reply');
  });
});
