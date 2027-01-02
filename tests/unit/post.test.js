import { cutOut, scrapInk } from '../../src/scrap.js';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { findReply, isLetter, isPlane, openLetter, openPlane, readLetter, Sealed, sendLetter, sendPlane, Unreachable } from '../../src/post.js';
import { pack } from '../../src/share.js';
import { fakeStore, lineMarks } from './helpers.js';

const drawing = (count = 1, pieces = 20) => ({
  name: 'For you',
  strokes: Array.from({ length: count }, (_, i) => ({
    tool: 'red',
    marks: lineMarks([0.1, (i % 97) / 97], [0.9, (i % 89) / 89], { pieces }),
  })),
});
/** So wild that almost nothing of it can be left out. */
const scribble = (points) => {
  const marks = lineMarks([0.4, 0.4], [0.6, 0.6], { pieces: points });
  marks.forEach((mark, i) => mark.to.set(0.5 + Math.sin(i * i) * 0.01, 0.5 + Math.cos(i * i * 1.7) * 0.01));
  return { name: 'Scribble', strokes: [{ tool: 'black', marks }] };
};

let store;
let trouble;
beforeEach(() => {
  trouble = {};
  store = fakeStore(trouble);
});

describe('a paper plane', () => {
  test('arrives with the same drawing', async () => {
    const { link, key } = await sendPlane(drawing(3));
    const { name, strokes, key: received } = await openPlane(`#${link}`);
    expect(received).toBe(key);
    expect(name).toBe('For you');
    expect(strokes).toHaveLength(3);
    expect(strokes[0].marks.at(-1).to.x).toBeCloseTo(0.9, 2);
  });

  test('has a short link, however large the drawing is', async () => {
    const [small, large] = [await sendPlane(drawing()), await sendPlane(scribble(9000))];
    expect((await pack(scribble(9000))).length).toBeGreaterThan(15_000);
    expect(small.link.length).toBeLessThan(50);
    expect(large.link.length).toBe(small.link.length);
  });

  test('is stored so that nobody can look at it without the link', async () => {
    const layer = { ...drawing(), name: 'My secret name' };
    const { link } = await sendPlane(layer);
    const [, , key] = link.split('.');
    const [stored] = store.values();
    expect(new TextDecoder().decode(stored)).not.toContain('secret');
    await expect(new Response(new Blob([stored]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()).rejects.toThrow();
    // The key never leaves the browser.
    const sent = JSON.stringify(window.fetch.mock.calls.map(([url]) => String(url)));
    await openPlane(`#${link}`);
    expect(sent + window.fetch.mock.calls.map(([url]) => String(url))).not.toContain(key);
  });

  test('gets another key every time', async () => {
    const links = [await sendPlane(drawing()), await sendPlane(drawing())];
    expect(new Set(links.map(({ link }) => link.split('.')[2])).size).toBe(2);
  });

  test('is recognised, also if it is an old one', async () => {
    expect(isPlane(`#${(await sendPlane(drawing())).link}`)).toBe(true);
    expect(isPlane(`#${await pack(drawing())}`)).toBe(true);
    expect(isPlane('#desk')).toBe(false);
  });
});

describe('a reply', () => {
  test('can be found by whoever has the key of the plane', async () => {
    const { key } = await sendPlane(drawing());
    expect(await findReply(key, 1)).toBeNull();
    await sendPlane({ ...drawing(), name: 'Back to you' }, key);
    await sendPlane({ ...drawing(), name: 'Me too' }, key);
    expect((await findReply(key, 1)).name).toBe('Back to you');
    expect((await findReply(key, 2)).name).toBe('Me too');
    expect(await findReply(key, 3)).toBeNull();
    expect(await findReply('AAAAAAAAAAAAAAAAAAAAAA', 1)).toBeNull();
  });

  test('is a plane like any other, which can be answered again', async () => {
    const { key } = await sendPlane(drawing());
    const { link, key: replyKey } = await sendPlane({ ...drawing(), name: 'Back to you' }, key);
    expect(link).toMatch(/^plane=3\.[\w-]{12}\.[\w-]{22}$/);
    expect(isPlane(`#${link}`)).toBe(true);
    const opened = await openPlane(`#${link}`);
    expect(opened.name).toBe('Back to you');
    expect(opened.key).toBe(replyKey);
    await sendPlane({ ...drawing(), name: 'And back' }, opened.key);
    expect((await findReply(replyKey, 1)).name).toBe('And back');
  });

  test('is encrypted differently every time, even with the same key', async () => {
    const { key } = await sendPlane(drawing());
    window.fetch.mockClear();
    // Two people answer at the same moment.
    await Promise.all([sendPlane(drawing(), key), sendPlane(drawing(), key)]);
    const [one, other] = window.fetch.mock.calls;
    expect(one[0]).toBe(other[0]);
    const [first, second] = await Promise.all([one, other].map(([, { body }]) => new Response(body).bytes()));
    expect(first.length).toBe(second.length);
    const alike = first.filter((byte, i) => byte === second[i]).length;
    expect(alike).toBeLessThan(first.length / 5);
  });

  test('gives neither key away', async () => {
    const { key } = await sendPlane(drawing());
    const { key: replyKey } = await sendPlane(drawing(), key);
    await findReply(key, 1);
    const urls = window.fetch.mock.calls.map(([url]) => String(url)).join();
    expect(urls).not.toContain(key);
    expect(urls).not.toContain(replyKey);
  });

  test('that has no place left travels in its link', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { key } = await sendPlane(drawing());
    for (let i = 0; i < 20; i++) expect((await sendPlane(drawing(), key)).key).not.toBeNull();
    expect((await sendPlane(drawing(), key)).link).toContain('plane=1.');
    expect(await findReply(key, 21)).toBeNull();
  });
});

describe('without the store', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));

  test.each(['offline', 404, 500])('the drawing travels in the link (%s)', async (status) => {
    trouble.status = status;
    const { link, key } = await sendPlane(drawing(2));
    expect(key).toBeNull();
    const opened = await openPlane(`#${link}`);
    expect(opened.strokes).toHaveLength(2);
    expect(opened.key).toBeNull();
  });

  test('a large drawing has to wait', async () => {
    trouble.status = 'offline';
    await expect(sendPlane(scribble(40_000))).rejects.toThrow('Check your connection');
  });
});

test('a drawing that is too large for the store is not sent', async () => {
  const noise = (ctx) => {
    const image = ctx.createImageData(1400, 1400);
    for (let i = 0; i < image.data.length; i++) image.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
    ctx.putImageData(image, 0, 0);
  };
  const name = await cutOut([[0, 0], [1400, 0], [1400, 1400], [0, 1400]], noise, null);
  const strokes = [{ tool: scrapInk({ name, x: 900, y: 700, angle: 0 }), marks: lineMarks([0.1, 0.9], [0.9, 0.1], { pieces: 1 }) }];
  await expect(sendPlane({ name: 'Noise', strokes })).rejects.toThrow('too much detail');
});

test('a drawing that could not be opened again is not sent', async () => {
  await expect(sendPlane(drawing(3000, 1))).rejects.toThrow('too much detail');
  expect(store.size).toBe(0);
});

describe('a link', () => {
  test('that was cut off, changed or made up is refused', async () => {
    const { link } = await sendPlane(drawing());
    const other = link.at(-5) === 'A' ? 'B' : 'A';
    const wrong = [link.slice(0, -4), link.slice(0, 15), link.slice(0, -5) + other + link.slice(-4), 'plane=2.unknown00000.AAAAAAAAAAAAAAAAAAAAAA'];
    for (const hash of wrong) {
      const failure = await openPlane(`#${hash}`).catch((error) => error);
      expect(failure).toBeInstanceOf(Error);
      expect(failure).not.toBeInstanceOf(Unreachable);
    }
  });

  test.each(['offline', 429, 500])('can be opened later if the store is not there now (%s)', async (status) => {
    const { link } = await sendPlane(drawing());
    trouble.status = status;
    await expect(openPlane(`#${link}`)).rejects.toBeInstanceOf(Unreachable);
    delete trouble.status;
    expect((await openPlane(`#${link}`)).name).toBe('For you');
  });

  // Made with version 2 of the format. Drawings like this one are stored, so it must keep working.
  test('from the past still opens', async () => {
    store.set('oldfriend000', Uint8Array.from(atob(OLD_DRAWING), (character) => character.charCodeAt(0)));
    const { name, strokes } = await openPlane('#plane=2.oldfriend000.cGFwZXItcGxhbmUta2V5IQ');
    expect(name).toBe('Old friend');
    expect(strokes.map(({ tool }) => tool)).toEqual(['red', 'finger']);
    expect(strokes[0].marks.at(-1).to.x).toBeCloseTo(0.75);
  });
});

const OLD_DRAWING = '+48lOrWEQ6u0CBRBIsccWtye2ISeqdhbUG9j8kG6QEq/gxpr2IxLEG1jeVt3ddmHq1gVNcnnwpGsV9Oe4t6pU/BXwJI=';

describe('a letter', () => {
  const TIME = 1_800_000_000;
  const seal = { opens: TIME, wax: 'blue', stamp: 'É' };
  let now;
  beforeEach(() => {
    now = TIME - 1;
    vi.spyOn(Date, 'now').mockImplementation(() => now * 1000);
  });

  test('tells how it looks and when it opens, but not what is in it', async () => {
    const { link, key } = await sendLetter(drawing(), seal);
    const hash = `#${link}`;
    expect(isLetter(hash)).toBe(true);
    expect(isPlane(hash)).toBe(true);
    expect(isLetter(`#${(await sendPlane(drawing())).link}`)).toBe(false);
    const letter = readLetter(hash);
    expect(letter).toMatchObject({ ...seal, key, hash });
    await expect(openLetter(letter)).rejects.toThrow(Sealed);
    now = TIME;
    const { name, strokes, key: received } = await openLetter(letter);
    expect(name).toBe('For you');
    expect(strokes).toHaveLength(1);
    expect(received).toBe(key);
  });

  test('can be answered as a plane', async () => {
    const { key } = await sendLetter(drawing(), seal);
    await sendPlane({ ...drawing(), name: 'Thank you' }, key);
    expect((await findReply(key, 1)).name).toBe('Thank you');
  });

  test('keeps its key out of every request', async () => {
    const { link, key } = await sendLetter(drawing(), seal);
    now = TIME;
    await openLetter(readLetter(`#${link}`));
    expect(JSON.stringify(window.fetch.mock.calls.map(([url]) => String(url)))).not.toContain(key);
  });

  test('is not found if someone changes when it opens', async () => {
    const letter = readLetter(`#${(await sendLetter(drawing(), seal)).link}`);
    await expect(openLetter({ ...letter, opens: TIME - 100 })).rejects.toThrow('Not found');
  });

  test('has a link that is checked', async () => {
    const { link } = await sendLetter(drawing(), seal);
    expect(readLetter(`#${link.slice(0, -1)}`)).toBeNull();
    expect(readLetter('#plane=4.')).toBeNull();
    // Half a character.
    expect(readLetter(`#${link.replace('%C3%89', '%C3')}`)).toBeNull();
  });

  test('needs the store', async () => {
    trouble.status = 500;
    await expect(sendLetter(drawing(), seal)).rejects.toThrow("The letter couldn't be sent");
    const letter = readLetter(`#plane=4.AAAAAAAAAAAA.1.red-heart.AAAAAAAAAAAAAAAAAAAAAA`);
    await expect(openLetter(letter)).rejects.toThrow(Unreachable);
    // That means something only for letters.
    trouble.status = 403;
    await expect(openPlane('#plane=2.AAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAA')).rejects.toThrow(Unreachable);
  });
});
