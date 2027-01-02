import { beforeEach, describe, expect, test, vi } from 'vitest';
import { expectReply, forgetLetter, keepLetter, LONG_PATIENCE, readLetters, replies, watchLetters } from '../../src/mailbox.js';
import { sendPlane } from '../../src/post.js';
import { fakeStore, lineMarks } from './helpers.js';

const drawing = (name) => ({ name, strokes: [{ tool: 'red', marks: lineMarks([0.1, 0.5], [0.9, 0.5]) }] });
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let store;
let trouble;
let now;
beforeEach(() => {
  localStorage.clear();
  trouble = {};
  store = fakeStore(trouble);
  now = 1_800_000_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
});

/** Sends a plane that expects replies, and returns its key. */
async function send(name = 'Mine') {
  const { key } = await sendPlane(drawing(name));
  expectReply(key, true);
  return key;
}
const answer = (key, name) => sendPlane(drawing(name), key);

async function collect(saved = true) {
  const names = [];
  for await (const { name } of replies(saved)) names.push(name);
  return names;
}
const requests = () => window.fetch.mock.calls.length;

describe('several tabs of one browser', () => {
  const list = () => JSON.parse(localStorage.getItem('sent-planes'));
  const change = (key, changes) =>
    localStorage.setItem('sent-planes', JSON.stringify(list().map((plane) => (plane.key === key ? { ...plane, ...changes } : plane))));

  /** Opens another tab, as far as this one can tell. Returns its name, and how to close it. */
  async function openTab(name) {
    let close;
    const closed = new Promise((resolve) => (close = resolve));
    await new Promise((resolve) => {
      navigator.locks.request(name, () => {
        resolve();
        return closed;
      });
    });
    return { desk: name, close };
  }

  /** This tab sent a plane, the other one answered, and this one answered that. */
  async function exchange() {
    const other = await openTab(`desk ${Math.random()}`);
    const first = await send();
    const { key: second } = await answer(first, 'From the other tab');
    expectReply(second, false);
    change(second, { desk: other.desk });
    const { key: third } = await answer(second, 'From this tab');
    expectReply(third, true);
    return other;
  }

  test('each get the replies to their own planes, never what they sent', async () => {
    const { close } = await exchange();
    expect(await collect()).toEqual(['From the other tab']);
    now += MINUTE;
    expect(await collect()).toEqual([]);
    close();
  });

  test('leave nothing to a tab that is not saved, but its own', async () => {
    const { desk, close } = await exchange();
    // From the point of view of the other tab.
    const mine = list()[0].desk;
    localStorage.setItem('sent-planes', JSON.stringify(list().map((plane) => ({ ...plane, desk: plane.desk === mine ? desk : mine }))));
    expect(await collect(false)).toEqual(['From this tab']);
    close();
  });

  test('leave what is on its way to a closed one to the saved desk, unless that sent it', async () => {
    const { close } = await exchange();
    const [third, second] = list();
    await answer(third.key, 'Much later');
    close();
    // As after a restart: all of them were sent by tabs that are gone.
    for (const { key } of list()) change(key, { desk: `desk ${Math.random()}` });
    await vi.waitFor(async () => expect((await navigator.locks.query()).held.map(({ name }) => name)).not.toContain(second.desk));
    expect(await collect(false)).toEqual([]);
    expect(await collect()).toEqual(['Much later', 'From the other tab']);
  });
});

describe('replies', () => {
  test('are found once, from everyone who was sent the plane', async () => {
    const key = await send();
    expect(await collect()).toEqual([]);
    await answer(key, 'From Ana');
    await answer(key, 'From Ben');
    expect(await collect()).toEqual(['From Ana', 'From Ben']);
    now += MINUTE;
    expect(await collect()).toEqual([]);
    await answer(key, 'From Cem');
    now += MINUTE;
    expect(await collect()).toEqual(['From Cem']);
  });

  test('come again if they had no time to land', async () => {
    const key = await send();
    await answer(key, 'Reply');
    for await (const { name } of replies(true)) {
      expect(name).toBe('Reply');
      break;
    }
    expect(await collect()).toEqual(['Reply']);
  });

  test('are looked for less and less often', async () => {
    await send();
    now += DAY;
    await collect();
    const before = requests();
    now += 20 * MINUTE;
    await collect();
    expect(requests()).toBe(before);
    now += 10 * MINUTE;
    await collect();
    expect(requests()).toBe(before + 1);
    // An old plane is still asked for once an hour.
    now += 25 * DAY;
    await collect();
    now += 61 * MINUTE;
    await collect();
    expect(requests()).toBe(before + 3);
  });

  test('are looked for by an open desk soon, but not so often that the store has had enough', async () => {
    const key = await send();
    const look = async () => {
      const names = [];
      for await (const { name } of replies(true, LONG_PATIENCE)) names.push(name);
      return names;
    };
    const before = requests();
    for (let seconds = 0; seconds < 3600; seconds += 15) {
      now += 15_000;
      await look();
      // Shortly after the plane was sent, every time.
      if (seconds === 60) expect(requests()).toBe(before + 5);
    }
    expect(requests() - before).toBeLessThan(50);
    await answer(key, 'After an hour');
    now += 6 * MINUTE;
    expect(await look()).toEqual(['After an hour']);
  });

  test('are not looked for all the time while the store has trouble', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await send();
    now += 60 * MINUTE;
    trouble.status = 500;
    await collect();
    const before = requests();
    now += 15_000;
    await collect();
    expect(requests()).toBe(before);
  });

  test('are expected for the last planes, and not forever', async () => {
    const [oldest] = [await send(), await send()];
    for (let i = 0; i < 9; i++) await send();
    const before = requests();
    await collect();
    expect(requests()).toBe(before + 10);
    await answer(oldest, 'Too late');
    now += 31 * DAY;
    expect(await collect()).toEqual([]);
    expect(requests()).toBe(before + 11);
  });

  test('that cannot be opened are skipped', async () => {
    const key = await send();
    await answer(key, 'Broken');
    const id = [...store.keys()].at(-1);
    store.set(id, new Uint8Array(100));
    await answer(key, 'Fine');
    expect(await collect()).toEqual(['Fine']);
  });

  test('that only a newer version can read wait for it', async () => {
    const key = await send();
    await answer(key, 'From the future');
    const [id, drawing] = [...store].at(-1);
    store.set(id, new Uint8Array(100));
    // Scripts that are added like this don't run.
    document.body.innerHTML = '<script type="module" src="/assets/old.js"></script>';
    const { fetch } = window;
    const look = fetch.getMockImplementation();
    let script = 'newer';
    fetch.mockImplementation((url, options) =>
      url === window.location.pathname ? Promise.resolve(new Response(`<script type="module" src="/assets/${script}.js"></script>`)) : look(url, options),
    );
    expect(await collect()).toEqual([undefined]);
    // The newer version finds it where it was.
    store.set(id, drawing);
    script = 'old';
    expect(await collect()).toEqual(['From the future']);
  });

  test('wait while the store cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const key = await send();
    await answer(key, 'Reply');
    trouble.status = 'offline';
    expect(await collect()).toEqual([]);
    delete trouble.status;
    expect(await collect()).toEqual(['Reply']);
  });

  test('are not expected if the browser remembers nothing', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Not allowed');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Not allowed');
    });
    await send();
    expect(await collect()).toEqual([]);
  });
});

describe('a letter that was sent', () => {
  test('is only looked after once it is open, and for as long as a plane', async () => {
    const { key } = await sendPlane(drawing('Mine'));
    const opens = now + 200 * DAY;
    expectReply(key, true, opens);
    await answer(key, 'Thanks');
    window.fetch.mockClear();
    now = opens - MINUTE;
    expect(await collect()).toEqual([]);
    expect(requests()).toBe(0);
    now = opens + 20 * DAY;
    expect(await collect()).toEqual(['Thanks']);
  });

  test('is not forgotten for the planes sent meanwhile', async () => {
    const { key } = await sendPlane(drawing('Mine'));
    expectReply(key, true, now + 200 * DAY);
    for (let i = 0; i < 12; i++) expectReply(`plane ${i}`, true);
    const list = JSON.parse(localStorage.getItem('sent-planes'));
    expect(list).toHaveLength(11);
    expect(list.some((plane) => plane.key === key)).toBe(true);
  });
});

describe('letters that came', () => {
  test('are kept once each, until they are opened', () => {
    expect(readLetters()).toEqual([]);
    for (const link of ['a', 'b', 'a']) keepLetter(link);
    expect(readLetters()).toEqual(['b', 'a']);
    forgetLetter('b');
    expect(readLetters()).toEqual(['a']);
  });

  test('are noticed by other tabs', () => {
    const noticed = vi.fn();
    watchLetters(noticed);
    window.dispatchEvent(new StorageEvent('storage', { key: 'sound' }));
    expect(noticed).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent('storage', { key: 'letters' }));
    expect(noticed).toHaveBeenCalledOnce();
  });

  test('need a browser that lets pages keep something', () => {
    for (const method of ['getItem', 'setItem']) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('Not allowed');
      });
    }
    keepLetter('a');
    expect(readLetters()).toEqual([]);
  });
});
