import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { expectReply } from '../../src/mailbox.js';
import { sendPlane } from '../../src/post.js';
import { fakeStore, lineMarks, wait, waitFor } from '../unit/helpers.js';
import { $, app, drag, line, onPaper, point, startApp, take } from './start.js';

const drawing = (name) => ({ name, strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] });
const names = () => app.LayerStack.layers.map(({ name }) => name);
const drawings = new Map();
let key;

/** As if someone came back from another tab. */
const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));

beforeAll(async () => {
  await startApp({
    inMenu: true,
    prepare: async () => {
      const store = fakeStore();
      ({ key } = await sendPlane(drawing('Mine')));
      expectReply(key, true);
      await sendPlane(drawing('Mine'), key);
      for (const entry of store) drawings.set(...entry);
    },
  });
});

// Mocks end with every test, but what is stored stays.
beforeEach(() => {
  const store = fakeStore();
  for (const entry of drawings) store.set(...entry);
  return () => store.forEach((drawing, id) => drawings.set(id, drawing));
});

describe('a reply', () => {
  test('waits in the menu, and lands when the desk is opened', async () => {
    comeBack();
    await waitFor(() => expect($('#menu > p').textContent).toContain('sent it back'));
    expect($('#start').textContent).toBe('Let it land');
    expect(names()).not.toContain('Reply to Mine');
    // As a mouse does. Pressing a button isn't drawing.
    for (const type of ['pointerdown', 'pointerup']) $('#start').dispatchEvent(new PointerEvent(type, { bubbles: true }));
    $('#start').click();
    await waitFor(() => expect(names()[0]).toBe('Reply to Mine'));
    expect($('#message').textContent).toContain('came back with a reply');
    // It can be answered as well.
    expect($('#send-reply').hidden).toBe(false);
  });

  test('lands on the open desk, but not while someone draws', async () => {
    await sendPlane(drawing('Reply to Mine (7)'), key);
    take('red');
    point('down', onPaper(0.2, 0.2));
    localStorage.setItem('sent-planes', JSON.stringify([{ key, since: Date.now(), checked: Date.now(), seen: 1 }]));
    const unfolded = vi.spyOn(app.LayerStack, 'create');
    comeBack();
    // Coming back twice doesn't bring it twice.
    comeBack();
    await waitFor(() => expect(unfolded).toHaveBeenCalled());
    await wait(700);
    expect(names().filter((name) => name.startsWith('Reply to'))).toHaveLength(1);
    point('up', onPaper(0.2, 0.2));
    await waitFor(() => expect(names()[0]).toBe('Reply to Mine (2)'));
    await wait(700);
    expect(names().filter((name) => name.startsWith('Reply to'))).toHaveLength(2);
    drag(line());
  });

  test('gets a number if there is one of that name', () => {
    expect(names().slice(0, 2)).toEqual(['Reply to Mine (2)', 'Reply to Mine']);
  });
});

test('a plane that can be answered says so', async () => {
  const { link } = await sendPlane(drawing('For you'));
  window.location.hash = link;
  await waitFor(() => expect(names()[0]).toBe('For you'));
  expect($('#message').textContent).toContain('send it back');
  expect(app.LayerStack.active.origin).toMatch(/^[\w-]{22}$/);
});
