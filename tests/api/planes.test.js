import { get, put } from '@vercel/blob';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { GET, POST } from '../../api/planes.js';

vi.mock('@vercel/blob', () => ({ get: vi.fn(), put: vi.fn() }));

const URL_OF_STORE = 'https://example.com/api/planes';
let files;
beforeEach(() => {
  files = new Map();
  vi.mocked(put).mockImplementation(async (path, body, options) => {
    if (files.has(path) && !options.allowOverwrite) throw new Error('This blob already exists');
    files.set(path, { body, options });
  });
  vi.mocked(get).mockImplementation(async (path) => files.has(path) ? { stream: new Blob([files.get(path).body]).stream() } : null);
});

const send = (body, headers = {}, query = '') =>
  POST(new Request(URL_OF_STORE + query, { method: 'POST', body, headers: { 'sec-fetch-site': 'same-origin', ...headers } }));
const receive = (id) => GET(new Request(`${URL_OF_STORE}?id=${id}`));

describe('storing a drawing', () => {
  test('gives it an id that returns exactly the same', async () => {
    const drawing = new Uint8Array([1, 0, 255, 7]);
    const response = await send(drawing);
    expect(response.status).toBe(201);
    const { id } = await response.json();
    expect(id).toMatch(/^[\w-]{12}$/);
    const answer = await receive(id);
    expect(answer.status).toBe(200);
    expect(new Uint8Array(await answer.arrayBuffer())).toEqual(drawing);
  });

  test('gives every drawing an id of its own', async () => {
    const ids = await Promise.all(Array.from({ length: 50 }, async () => (await (await send('x')).json()).id));
    expect(new Set(ids).size).toBe(50);
  });

  test('keeps it where only the server can read it', async () => {
    await send('x');
    expect([...files.values()][0].options.access).toBe('private');
  });

  test.each([
    ['comes from another website', 403, () => send('x', { 'sec-fetch-site': 'cross-site' })],
    ['is empty', 400, () => send('')],
    ['is too large', 413, () => send(new Uint8Array(1_000_001))],
    ['says that it is too large', 413, () => send('x', { 'content-length': '1000001' })],
  ])('is refused if it %s', async (_, status, attempt) => {
    expect((await attempt()).status).toBe(status);
    expect(files.size).toBe(0);
  });
});

describe('a reply', () => {
  const reply = (body, id) => send(body, {}, `?id=${id}`);

  test('is stored where it is expected, and never replaced', async () => {
    const response = await reply('first', 'AAAAAAAAAAAA');
    expect(await response.json()).toEqual({ id: 'AAAAAAAAAAAA' });
    expect((await reply('second', 'AAAAAAAAAAAA')).status).toBe(409);
    expect(await (await receive('AAAAAAAAAAAA')).text()).toBe('first');
    // It may have been asked for before it was there.
    expect(vi.mocked(get).mock.calls.every(([, { useCache }]) => useCache === false)).toBe(true);
  });

  test.each(['', '../secrets', 'short'])('is not stored at "%s"', async (id) => {
    expect((await reply('x', id)).status).toBe(400);
    expect(files.size).toBe(0);
  });

  test('fails like others if the store has a problem', async () => {
    vi.mocked(put).mockRejectedValue(new Error('Out of order'));
    await expect(reply('x', 'AAAAAAAAAAAA')).rejects.toThrow('Out of order');
    await expect(send('x')).rejects.toThrow('Out of order');
  });
});

describe('fetching a drawing', () => {
  test('is kept by caches, but never shown as a page', async () => {
    const { id } = await (await send('<script>alert(1)</script>')).json();
    const { headers } = await receive(id);
    expect(headers.get('cache-control')).toContain('immutable');
    expect(headers.get('content-type')).toBe('application/octet-stream');
    expect(headers.get('content-disposition')).toBe('attachment');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
  });

  test('fails for ids that do not exist, and is tried again later', async () => {
    const response = await receive('AAAAAAAAAAAA');
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  test.each(['', '../secrets', 'short', 'AAAAAAAAAAAAA'])('never looks for "%s"', async (id) => {
    expect((await receive(id)).status).toBe(400);
    expect(get).not.toHaveBeenCalled();
    expect((await GET(new Request(URL_OF_STORE))).status).toBe(400);
  });
});

describe('a letter', () => {
  const NOW = 1_800_000_000;
  const DAY = 86_400;
  let now;
  beforeEach(() => {
    now = NOW;
    vi.spyOn(Date, 'now').mockImplementation(() => now * 1000);
  });
  const post = async (opens) => (await (await send('for you', {}, `?opens=${opens}`)).json()).id;
  const open = (id, opens) => GET(new Request(`${URL_OF_STORE}?id=${id}&opens=${opens}`));

  test('stays closed until its time, without asking the store', async () => {
    const opens = NOW + 10 * DAY;
    const id = await post(opens);
    now = opens - 1;
    const refused = await open(id, opens);
    expect(refused.status).toBe(403);
    expect(await refused.text()).not.toContain('for you');
    // Otherwise it would stay closed in someone's cache.
    expect(refused.headers.get('cache-control')).toBe('no-store');
    expect(get).not.toHaveBeenCalled();

    now = opens;
    const opened = await open(id, opens);
    expect(opened.status).toBe(200);
    expect(await opened.text()).toBe('for you');
    expect(opened.headers.get('cache-control')).toContain('immutable');
  });

  test('cannot be had by asking in another way', async () => {
    const opens = NOW + 10 * DAY;
    const id = await post(opens);
    expect((await receive(id)).status).toBe(404);
    expect((await open(id, NOW - 1)).status).toBe(404);
    expect((await open(id, `0${opens}`)).status).toBe(400);
    expect((await open(id, '-1')).status).toBe(400);
    expect((await open(id, '')).status).toBe(400);
    expect((await open(`${opens}/${id}`.slice(0, 12), opens)).status).toBe(400);
  });

  test.each([
    ['later than in ten years', NOW + 3655 * DAY],
    ['at no time', 'soon'],
    ['at an empty time', ''],
    ['with a path in its time', '../planes'],
    ['at an id of its own', `${NOW + DAY}&id=AAAAAAAAAAAA`],
  ])('cannot be stored %s', async (_, opens) => {
    expect((await send('x', {}, `?opens=${opens}`)).status).toBe(400);
    expect(files.size).toBe(0);
  });
});
