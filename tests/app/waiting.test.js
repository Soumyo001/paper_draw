import { expect, test, vi } from 'vitest';
import { expectReply } from '../../src/mailbox.js';
import { sendPlane } from '../../src/post.js';
import { fakeStore, lineMarks, wait, waitFor } from '../unit/helpers.js';
import { $, app, click, onPaper, startApp, take } from './start.js';

const drawing = (name) => ({ name, strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] });
const names = () => app.LayerStack.layers.map(({ name }) => name);

test('a reply from another computer lands on a desk that stays open', async () => {
  let lookOut;
  await startApp({
    prepare: () => {
      const { setInterval } = window;
      vi.spyOn(window, 'setInterval').mockImplementation((callback, milliseconds) => {
        if (milliseconds === 15_000) lookOut = callback;
        else return setInterval(callback, milliseconds);
      });
    },
  });
  fakeStore();
  const { key } = await sendPlane(drawing('Mine'));
  expectReply(key, true);
  lookOut();
  await wait(300);
  expect(names()).toHaveLength(5);

  // Nobody touches this window, nor comes back to it.
  await sendPlane(drawing('Mine'), key);
  lookOut();
  await waitFor(() => expect(names()[0]).toBe('Reply to Mine'));

  // A hidden tab doesn't ask.
  await sendPlane(drawing('Mine'), key);
  const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const before = window.fetch.mock.calls.length;
  lookOut();
  document.dispatchEvent(new Event('visibilitychange'));
  await wait(300);
  expect(window.fetch.mock.calls.length).toBe(before);
  hidden.mockRestore();

  // Someone who is drawing is not interrupted between two strokes.
  take('red');
  click(onPaper(0.2, 0.2));
  const touched = performance.now();
  window.dispatchEvent(new Event('focus'));
  await waitFor(() => expect(names()[0]).toBe('Reply to Mine (2)'));
  expect(performance.now() - touched).toBeGreaterThan(1900);
  expect($('#message').textContent).toContain('came back with a reply');
});
