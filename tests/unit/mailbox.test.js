import { beforeEach, describe, expect, test, vi } from 'vitest';
import { expectReply, replies } from '../../src/mailbox.js';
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
  expectReply(key);
  return key;
}
const answer = (key, name) => sendPlane(drawing(name), key);

async function collect() {
  const names = [];
  for await (const { name } of replies()) names.push(name);
  return names;
}
const requests = () => window.fetch.mock.calls.length;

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
    for await (const { name } of replies()) {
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
