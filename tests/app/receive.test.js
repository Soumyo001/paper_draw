import { beforeAll, describe, expect, test, vi } from 'vitest';
import { pack } from '../../src/share.js';
import { lineMarks, speedUp, waitFor } from '../unit/helpers.js';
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

    $('#start').click();
    await waitFor(() => expect(app.PaperPlane.busy).toBe(true));
    await waitFor(() => expect(names()[0]).toBe('For you'));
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
  app.LayerStack.select(app.LayerStack.layers[1]);
  $('#send-plane').click();
  await waitFor(() => expect(app.PaperPlane.busy).toBe(true));
  expect($('#send-plane').disabled).toBe(true);
  await waitFor(() => expect($('#share').open).toBe(true));
});
