import { expect, test } from 'vitest';
import { expectReply } from '../../src/mailbox.js';
import { sendPlane } from '../../src/post.js';
import { fakeStore, lineMarks, wait, waitFor } from '../unit/helpers.js';
import { $, app, startApp } from './start.js';

const drawing = (name) => ({ name, strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] });
const names = () => app.LayerStack.layers.map(({ name }) => name).filter((name) => !name.startsWith('Layer'));

test('a reply that also came as a link lands only once', async () => {
  const store = fakeStore();
  const { key } = await sendPlane(drawing('Mine'));
  const { link } = await sendPlane(drawing('Mine'), key);
  await sendPlane(drawing('Another'), key);
  const drawings = [...store];
  await startApp({
    hash: link,
    inMenu: true,
    prepare: () => {
      expectReply(key, true);
    },
  });
  // Starting the app ends all mocks.
  const again = fakeStore();
  for (const entry of drawings) again.set(...entry);
  window.dispatchEvent(new Event('hashchange'));
  document.dispatchEvent(new Event('visibilitychange'));

  await waitFor(() => expect($('#menu > p').textContent).toContain('Someone sent you a drawing'));
  await wait(500);
  $('#start').click();
  await waitFor(() => expect(names()).toEqual(['Reply to Another', 'Mine']));
  await wait(500);
  expect(names()).toHaveLength(2);
});
