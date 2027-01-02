import { Box3, Vector3 } from 'three';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { readLetters } from '../../src/mailbox.js';
import { sendLetter } from '../../src/post.js';
import { browser } from '../../src/update.js';
import { fakeStore, lineMarks, wait, waitFor } from '../unit/helpers.js';
import { $, app, click, onScreen, point, startApp } from './start.js';

const HOUR = 3600;
const inHours = (hours) => Math.round(Date.now() / 1000) + hours * HOUR;
const names = () => app.LayerStack.layers.map(({ name }) => name);
const message = () => $('#message').textContent;
const intro = () => $('#menu > p').textContent;
const button = () => $('#open-letter');
const waiting = () => app.Rack.letters.map(({ hash }) => hash);
const drawings = new Map();

async function write(name, hours) {
  const layer = { name, strokes: [{ tool: 'red', marks: lineMarks([0.2, 0.5], [0.8, 0.5]) }] };
  return `#${(await sendLetter(layer, { opens: inHours(hours), wax: 'green', stamp: 'leaf' })).link}`;
}
/** Opens a link while the desk is open. */
const follow = (hash) => (window.location.hash = hash);
/** As if this much time had gone by, for the app and the store. */
function later(hours) {
  const now = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => now + hours * HOUR * 1000);
}
/** As if another tab had changed the list of letters. */
function inAnotherTab(links) {
  localStorage.setItem('letters', JSON.stringify(links));
  window.dispatchEvent(new StorageEvent('storage', { key: 'letters' }));
}
/** Where the letter in front is on the screen. */
function frontLetter() {
  const { object } = app.Rack.group.children.slice(1).map((child) => ({ object: child, z: child.position.z })).sort((a, b) => b.z - a.z)[0];
  return onScreen(new Box3().setFromObject(object).getCenter(new Vector3()).toArray());
}

let trouble;
beforeAll(async () => {
  let hash;
  await startApp({
    inMenu: true,
    prepare: async () => {
      const store = fakeStore();
      hash = await write('First', 48);
      window.history.replaceState(null, '', hash);
      for (const entry of store) drawings.set(...entry);
    },
  });
  window.dispatchEvent(new Event('hashchange'));
  window.history.replaceState(null, '', hash);
  window.dispatchEvent(new Event('hashchange'));
});

// Mocks end with every test, but what is stored stays.
beforeEach(() => {
  trouble = {};
  const store = fakeStore(trouble);
  for (const entry of drawings) store.set(...entry);
  return () => store.forEach((drawing, id) => drawings.set(id, drawing));
});

describe('a letter', () => {
  test('is announced in the menu, and lies on the desk until its day', async () => {
    await waitFor(() => expect($('#start').textContent).toBe('Take the letter'));
    expect(intro()).toContain('It opens on');
    expect(button().hidden).toBe(true);
    $('#start').click();
    await waitFor(() => expect(message()).toContain('stays sealed until'));
    expect(waiting()).toHaveLength(1);
    expect(readLetters()).toEqual(waiting());
    // It's kept here now, so reloading shouldn't bring it once more.
    expect(window.location.hash).toBe('');
    expect(button().textContent).toBe('Your sealed letter');
    expect(window.fetch).not.toHaveBeenCalled();
    expect(names()).not.toContain('First');
  });

  test('says when it opens if someone tries before', async () => {
    $('#message').textContent = '';
    button().click();
    expect(message()).toContain('stays sealed until');
    $('#message').textContent = '';
    click(frontLetter());
    expect(message()).toContain('stays sealed until');
    point('move', frontLetter(), { buttons: 0 });
    expect($('#hint').textContent).toContain('sealed until');
    expect(window.fetch).not.toHaveBeenCalled();
  });

  test('is opened with a click when its time has come', async () => {
    later(49);
    point('move', frontLetter(), { buttons: 0 });
    expect($('#hint').textContent).toContain('break its seal');
    // Coming from the menu is a moment to mention it.
    $('#start').click();
    expect(message()).toContain('may be opened now');
    expect(button().textContent).toBe('Open your letter');
    click(frontLetter());
    // A double click doesn't open it twice.
    click(frontLetter());
    expect(button().disabled).toBe(true);
    await waitFor(() => expect(names()[0]).toBe('First'));
    await waitFor(() => expect(button().hidden).toBe(true));
    expect(message()).toContain('sealed for you until now');
    expect(readLetters()).toEqual([]);
    expect(names().filter((name) => name === 'First')).toHaveLength(1);
    // It can be answered like a plane.
    expect($('#send-reply').hidden).toBe(false);
  });

  test('opens right away if its time is over already', async () => {
    follow(await write('Late', -1));
    await waitFor(() => expect(names()[0]).toBe('Late'));
    await waitFor(() => expect(readLetters()).toEqual([]));
  });

  test('says so in the menu, too', async () => {
    document.body.classList.add('in-menu');
    follow(await write('From the menu', -1));
    await waitFor(() => expect($('#start').textContent).toBe('Break the seal'));
    expect(intro()).toContain('may be opened now');
    $('#start').click();
    await waitFor(() => expect(names()[0]).toBe('From the menu'));
  });

  test('does not hold up what comes after it if something goes wrong', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const opening = vi.spyOn(app.Rack, 'open').mockRejectedValueOnce(new Error('Something is wrong'));
    follow(await write('Broken', -1));
    await waitFor(() => expect(message()).toContain('damaged'));
    expect(opening).toHaveBeenCalled();
    follow(await write('Fine', -1));
    await waitFor(() => expect(names()[0]).toBe('Fine'));
  });

  test('is called damaged at once if its link was cut off', async () => {
    follow((await write('Cut off', 5)).slice(0, -3));
    await waitFor(() => expect(message()).toContain('This letter is damaged'));
    expect(waiting()).toEqual([]);
  });
});

describe('letters that cannot be opened', () => {
  const error = () => vi.spyOn(console, 'error').mockImplementation(() => {});

  test('stay closed if only the clock of this computer says that it is time', async () => {
    trouble.status = 403;
    const hash = '#plane=4.AAAAAAAAAAAA.1.red-heart.AAAAAAAAAAAAAAAAAAAAAA';
    follow(hash);
    await waitFor(() => expect(message()).toContain('stays sealed until'));
    await waitFor(() => expect(button().disabled).toBe(false));
    expect(waiting()).toEqual([hash]);
  });

  test('wait for a connection', async () => {
    error();
    trouble.status = 'offline';
    button().click();
    await waitFor(() => expect(message()).toContain('without a connection'));
    expect(waiting()).toHaveLength(1);
  });

  test('wait for a newer version of the app, if there is one', async () => {
    error();
    const reload = vi.spyOn(browser, 'reload').mockImplementation(() => {});
    const store = window.fetch.getMockImplementation();
    const script = Object.assign(document.createElement('script'), { type: 'module' });
    script.setAttribute('src', '/old.js');
    document.head.append(script);
    vi.spyOn(window, 'fetch').mockImplementation(async (url, options) =>
      String(url).includes('api/planes') ? store(url, options) : new Response('<script type="module" src="/new.js"></script>'),
    );
    await waitFor(() => expect(button().disabled).toBe(false));
    button().click();
    await waitFor(() => expect(reload).toHaveBeenCalled());
    await waitFor(() => expect(button().disabled).toBe(false));
    expect(readLetters()).toHaveLength(1);
    script.remove();
  });

  test('are taken away if they are damaged', async () => {
    error();
    button().click();
    await waitFor(() => expect(message()).toContain('This letter is damaged'));
    expect(waiting()).toEqual([]);
    expect(readLetters()).toEqual([]);
  });
});

describe('several tabs', () => {
  test('show the same letters', async () => {
    const [one, two] = [await write('One', 5), await write('Two', 6)];
    inAnotherTab([one, two, 'nonsense']);
    expect(waiting()).toEqual([one, two]);
    // A second look changes nothing.
    inAnotherTab([one, two]);
    expect(waiting()).toEqual([one, two]);
    inAnotherTab([two]);
    expect(waiting()).toEqual([two]);
    // Its link, once more.
    follow(two);
    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(waiting()).toEqual([two]);
  });

  test('leave a letter for the others if this one is not saved', async () => {
    const saved = Object.getOwnPropertyDescriptor(app.Storage, 'state');
    Object.defineProperty(app.Storage, 'state', { get: () => 'elsewhere', set: () => {}, configurable: true });
    later(7);
    button().click();
    await waitFor(() => expect(names()[0]).toBe('Two'));
    await waitFor(() => expect(button().hidden).toBe(true));
    expect(readLetters()).toHaveLength(1);
    // But it doesn't come back here.
    inAnotherTab(readLetters());
    expect(waiting()).toEqual([]);
    if (saved) Object.defineProperty(app.Storage, 'state', saved);
    else delete app.Storage.state;
    inAnotherTab([]);
  });
});

test('a browser that keeps nothing leaves the letter in the address', async () => {
  const hash = await write('Kept in the address', 5);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Not allowed');
  });
  follow(hash);
  await waitFor(() => expect(waiting()).toEqual([hash]));
  await wait(50);
  expect(window.location.hash).toBe(hash);
});
