import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { Sound } from '../../src/sound.js';
import { fakeStore, speedUp, waitFor } from '../unit/helpers.js';
import { $, app, drag, line, startApp, take } from './start.js';

const names = () => app.LayerStack.layers.map(({ name }) => name);
const drawings = new Map();
let everyMoment;

beforeAll(async () => {
  const repeat = window.setInterval;
  window.setInterval = (action, milliseconds) => {
    // Nobody wants to wait for the clock.
    if (action.name === 'checkClock') everyMoment = action;
    return repeat(action, milliseconds);
  };
  await startApp({ reducedMotion: false });
  window.setInterval = repeat;
  speedUp(6);
  // The camera flies to the desk first.
  await waitFor(() => expect(app.controls.enabled).toBe(true));
});
beforeEach(() => {
  const store = fakeStore();
  for (const entry of drawings) store.set(...entry);
  return () => store.forEach((drawing, id) => drawings.set(id, drawing));
});

test('a letter is sealed with wax and a stamp, which can be heard', async () => {
  const [drop, press] = ['drop', 'press'].map((name) => vi.spyOn(Sound.prototype, name));
  app.LayerStack.rename(app.LayerStack.active, 'Happy birthday');
  take('red');
  drag(line(0.5));
  app.Toolbox.putAway();
  $('#send-letter').click();
  $('#seal .primary').click();
  await waitFor(() => expect(app.Rack.busy).toBe(true));
  expect($('#send-plane').disabled).toBe(true);
  await waitFor(() => expect($('#share').open).toBe(true));
  expect(drop).toHaveBeenCalledTimes(4);
  expect(press).toHaveBeenCalledOnce();
  app.LayerStack.rename(app.LayerStack.active, 'Mine');
  $('#close-share').click();
});

test('it arrives, and the open desk says when it may be opened', async () => {
  window.location.hash = new URL($('#share-link').value).hash;
  await waitFor(() => expect($('#message').textContent).toContain('It waits for you here'));
  expect(app.Rack.letters).toHaveLength(1);
  everyMoment();
  expect($('#message').textContent).not.toContain('may be opened now');
  const { opens } = app.Rack.letters[0];
  vi.spyOn(Date, 'now').mockReturnValue(opens * 1000);
  everyMoment();
  expect($('#message').textContent).toContain('may be opened now');
  // Once is enough.
  $('#message').textContent = '';
  everyMoment();
  expect($('#message').textContent).toBe('');
});

test('its seal breaks, and the drawing unfolds', async () => {
  const crack = vi.spyOn(Sound.prototype, 'crack');
  const { opens } = app.Rack.letters[0];
  vi.spyOn(Date, 'now').mockReturnValue(opens * 1000);
  $('#open-letter').click();
  await waitFor(() => expect(names()[0]).toBe('Happy birthday'));
  expect(crack).toHaveBeenCalledOnce();
  expect(app.LayerStack.active.hasInk).toBe(true);
  expect(app.Rack.letters).toHaveLength(0);
});
