import { beforeAll, describe, expect, test, vi } from 'vitest';
import { sendPlane } from '../../src/post.js';
import { pack } from '../../src/share.js';
import { countEvents, fakeStore, lineMarks, speedUp, waitFor } from '../unit/helpers.js';
import { $, app, startApp } from './start.js';

const link = (name, tool = 'red') => pack({ name, strokes: [{ tool, marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] });
const intro = () => $('#menu > p').textContent;
const names = () => app.LayerStack.layers.map(({ name }) => name);

function openLink(hash) {
  window.location.hash = hash;
}

beforeAll(async () => {
  await startApp({ hash: await link('For you'), reducedMotion: false, inMenu: true });
  speedUp(5);
});

describe('a link with a paper plane', () => {
  test('waits in the menu, and then lands on top of the layers', async () => {
    await waitFor(() => expect(intro()).toContain('Someone sent you a drawing'));
    expect($('#start').textContent).toBe('Let it land');
    expect(names()).not.toContain('For you');

    // It may land between two frames on a slow machine, so nobody can count on seeing it.
    const flown = countEvents(app.PaperPlane, 'change');
    $('#start').click();
    await waitFor(() => expect(names()[0]).toBe('For you'));
    expect(flown).toHaveBeenCalled();
    expect(app.LayerStack.active.hasInk).toBe(true);
    expect(window.location.hash).toBe('');
    expect($('#message').textContent).toBe('Press Replay to watch it being drawn.');
  });

  test('lands at once when the desk is open, and hints at secret ink', async () => {
    await waitFor(() => expect(app.PaperPlane.busy).toBe(false));
    // The storage would set it back to 'saved' the next time it saves.
    Object.defineProperty(app.Storage, 'state', { get: () => 'elsewhere', set: () => {} });
    openLink(await link('Secret', 'secret'));
    await waitFor(() => expect(names()[0]).toBe('Secret'));
    expect(app.LayerStack.active.secret).not.toBeNull();
    expect($('#message').textContent).toContain('more than meets the eye');
    // Nothing waits in the menu any more.
    expect($('#start').textContent).toBe('Continue drawing');
    // It isn't saved here, so the link has to stay.
    expect(window.location.hash).toContain('plane');
  });

  test('says so if it is damaged', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { length } = names();
    openLink('plane=1.broken');
    await waitFor(() => expect(intro()).toContain('damaged'));
    $('#start').click();
    expect(names()).toHaveLength(length);
  });

  test('is fetched from the store, however long that takes', async () => {
    const trouble = {};
    fakeStore(trouble);
    const layer = { name: 'Stored', strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] };
    const [first, second] = [await sendPlane(layer), await sendPlane({ ...layer, name: 'Newer' })];

    vi.spyOn(console, 'error').mockImplementation(() => {});
    trouble.status = 'offline';
    openLink(first.link);
    await waitFor(() => expect($('#message').textContent).toContain("can't be reached"));
    expect(names()).not.toContain('Stored');

    delete trouble.status;
    // Of several at once, only the last one lands, whether or not the others can be opened.
    let arrive;
    trouble.wait = new Promise((resolve) => (arrive = resolve));
    for (const hash of ['plane=2.unknown00000.AAAAAAAAAAAAAAAAAAAAAA', first.link, second.link]) {
      const opened = new Promise((resolve) => window.addEventListener('hashchange', resolve, { once: true }));
      openLink(hash);
      await opened;
    }
    expect($('#message').textContent).toContain('on its way');
    arrive();
    await waitFor(() => expect(names()).toContain('Newer'));
    expect(names()).not.toContain('Stored');
    expect(intro()).not.toContain('damaged');
  });

  test('can also arrive while the menu is open', async () => {
    $('#open-menu').click();
    openLink('nothing-special');
    openLink(await link('Later'));
    await waitFor(() => expect($('#start').textContent).toBe('Let it land'));
    expect(names()).not.toContain('Later');
  });

  test('leaves a message that disappears after a while', async () => {
    await waitFor(() => expect($('#message').hidden).toBe(true));
  });
});

test('a plane can be sent', async () => {
  fakeStore();
  app.LayerStack.select(app.LayerStack.layers[1]);
  const flown = countEvents(app.PaperPlane, 'change');
  $('#send-plane').click();
  expect($('#send-plane').disabled).toBe(true);
  await waitFor(() => expect($('#share').open).toBe(true));
  expect(flown).toHaveBeenCalled();
});
