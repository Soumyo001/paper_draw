import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { findReply, readLetter } from '../../src/post.js';
import { fakeStore, waitFor } from '../unit/helpers.js';
import { $, app, cleanUp, drag, line, startApp, take } from './start.js';

beforeAll(() => startApp());
beforeEach(() => cleanUp());

const draw = (y, tool = 'red') => {
  take(tool);
  drag(line(y));
  app.Toolbox.putAway();
};

describe('sharing', () => {
  const link = () => $('#share-link');
  const copy = () => $('#copy-link');
  const send = async () => {
    $('#send-plane').click();
    await waitFor(() => expect($('#share').open).toBe(true));
  };

  let trouble;
  beforeEach(() => {
    trouble = {};
    fakeStore(trouble);
  });

  test('makes a short link', async () => {
    expect($('#send-plane').disabled).toBe(true);
    draw(0.5);
    $('#send-plane').click();
    // One click is enough.
    expect($('#send-plane').disabled).toBe(true);
    await waitFor(() => expect($('#share').open).toBe(true));
    expect(link().value).toMatch(/#plane=2\.[\w-]{12}\.[\w-]{22}$/);
    expect($('#share-privacy').hidden).toBe(false);
    expect($('#share-return').hidden).toBe(false);
    expect($('#share-reply').hidden).toBe(true);
    expect($('#send-reply').hidden).toBe(true);
    expect($('#share-unstored').hidden).toBe(true);
    expect($('#share-secret').hidden).toBe(true);
    expect($('#send-plane').disabled).toBe(false);
    $('#close-share').click();
    expect($('#share').open).toBe(false);
  });

  test('mentions secret ink', async () => {
    draw(0.5, 'secret');
    await send();
    expect($('#share-secret').hidden).toBe(false);
    $('#close-share').click();
  });

  test('says so if the drawing had to go into the link', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    trouble.status = 500;
    draw(0.5);
    await send();
    expect(link().value).toContain('#plane=1.');
    expect($('#share-privacy').hidden).toBe(true);
    expect($('#share-unstored').hidden).toBe(false);
    expect($('#share-return').hidden).toBe(true);
    $('#close-share').click();
  });

  test('sends a layer back to where it came from', async () => {
    const key = 'AAAAAAAAAAAAAAAAAAAAAA';
    app.LayerStack.active.origin = key;
    app.LayerStack.select(app.LayerStack.active);
    expect($('#send-reply').hidden).toBe(false);
    expect($('#send-reply').disabled).toBe(true);
    draw(0.5);
    $('#send-reply').click();
    await waitFor(() => expect($('#share').open).toBe(true));
    expect(link().value).toContain('#plane=3.');
    expect($('#share-reply').hidden).toBe(false);
    expect($('#share-return').hidden).toBe(true);
    expect($('#share-privacy').hidden).toBe(true);
    expect((await findReply(key, 1)).name).toBe(app.LayerStack.active.name);
    $('#close-share').click();
  });

  test('refuses drawings that are too large', async () => {
    draw(0.5);
    const { marks } = app.LayerStack.active.strokes[0];
    const random = () => marks[0].from.clone().set(Math.random(), Math.random());
    app.LayerStack.active.strokes[0].marks = Array.from({ length: 15_000 }, () => ({ ...marks[0], from: random(), to: random() }));
    $('#send-plane').click();
    await waitFor(() => expect($('#plane-error').hidden).toBe(false));
    expect($('#plane-error').textContent).toContain('too much detail');
    expect($('#share').open).toBe(false);
    expect($('#send-plane').disabled).toBe(false);
  });

  test('copies the link, or helps to do it', async () => {
    draw(0.5);
    await send();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    copy().click();
    await waitFor(() => expect(copy().textContent).toBe('Copied'));
    expect(write).toHaveBeenCalledWith(link().value);
    write.mockRejectedValue(new Error('Not allowed'));
    copy().click();
    await waitFor(() => expect(copy().textContent).toContain('Ctrl+C'));
    $('#close-share').click();
  });

  test('can use the share sheet of the system', async () => {
    navigator.share ??= () => {};
    const share = vi.spyOn(navigator, 'share').mockRejectedValue(new Error('Closed'));
    $('#share-link-with').click();
    expect(share.mock.calls[0][0].url).toBe(link().value);
  });
});

describe('sealing a letter', () => {
  const form = () => $('#seal form').elements;
  const store = {};
  beforeEach(() => {
    store.trouble = {};
    store.drawings = fakeStore(store.trouble);
  });

  /** Fills in the form and sends the letter. */
  async function seal(changes = {}) {
    draw(0.5);
    $('#send-letter').click();
    for (const [name, value] of Object.entries(changes)) form()[name].value = value;
    form().initial.dispatchEvent(new Event('input'));
    $('#seal .primary').click();
  }
  const sent = async () => {
    await waitFor(() => expect($('#share').open).toBe(true));
    const letter = readLetter(new URL($('#share-link').value).hash);
    $('#close-share').click();
    return letter;
  };

  test('suggests tomorrow morning, and only takes times ahead', () => {
    expect($('#send-letter').disabled).toBe(true);
    draw(0.5);
    form().date.value = '';
    $('#send-letter').click();
    const chosen = new Date(form().date.value);
    expect(chosen.getHours()).toBe(9);
    expect(chosen.getDate()).toBe(new Date(Date.now() + 86_400_000).getDate());
    form().date.value = '2020-01-01T10:00';
    expect($('#seal form').checkValidity()).toBe(false);
    $('#cancel-seal').click();
    expect($('#seal').open).toBe(false);
    // A time that is over makes no sense the next time, but one ahead is kept.
    $('#send-letter').click();
    expect($('#seal form').checkValidity()).toBe(true);
    form().date.value = form().date.max;
    $('#cancel-seal').click();
    $('#send-letter').click();
    expect(form().date.value.slice(0, 10)).toBe(form().date.max.slice(0, 10));
    $('#cancel-seal').click();
    form().date.value = '';
  });

  test('sends it with the chosen time, wax and stamp', async () => {
    const date = `${new Date().getFullYear() + 1}-06-05T18:30`;
    await seal({ date, wax: 'blue', stamp: 'star' });
    await waitFor(() => expect($('#share').open).toBe(true));
    expect($('#share h2').textContent).toBe('Your letter is on its way');
    expect($('#share-sealed').hidden).toBe(false);
    expect($('#share-from-then').hidden).toBe(false);
    expect($('#share-unfolds').hidden).toBe(true);
    const letter = await sent();
    expect(letter).toMatchObject({ opens: new Date(date).getTime() / 1000, wax: 'blue' });
    // Nobody can have answered it before it's open.
    const [expected] = JSON.parse(localStorage.getItem('sent-planes'));
    expect(expected).toMatchObject({ key: letter.key, since: letter.opens * 1000 });
  });

  test('is stamped with a picture or with a letter, not with both', async () => {
    await seal({ initial: '7ñx' });
    expect((await sent()).stamp).toBe('Ñ');
    form().stamp[1].click();
    expect(form().initial.value).toBe('');
    await seal();
    expect((await sent()).stamp).toBe('heart');
  });

  test('closes the panel it was started from', async () => {
    $('#tabs [aria-controls="tools"]').click();
    expect($('#tools').classList.contains('open')).toBe(true);
    Object.defineProperty(app.Rack, 'busy', { value: true, configurable: true });
    app.Rack.dispatchEvent(new Event('change'));
    expect($('#tools').classList.contains('open')).toBe(false);
    draw(0.5);
    expect($('#send-letter').disabled).toBe(true);
    delete app.Rack.busy;
    app.Rack.dispatchEvent(new Event('change'));
    expect($('#send-letter').disabled).toBe(false);
  });

  test('says so if the store cannot be reached', async () => {
    store.trouble.status = 'offline';
    await seal();
    await waitFor(() => expect($('#plane-error').hidden).toBe(false));
    expect($('#plane-error').textContent).toContain("The letter couldn't be sent");
    expect($('#share').open).toBe(false);
  });

  test('is shared as what it is', async () => {
    navigator.share ??= () => {};
    const share = vi.spyOn(navigator, 'share').mockResolvedValue();
    await seal();
    await sent();
    $('#share-link-with').click();
    expect(share.mock.calls[0][0].title).toBe('A letter for you');
  });
});
