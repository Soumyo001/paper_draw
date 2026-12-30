import { beforeEach, describe, expect, test, vi } from 'vitest';
import { isPlane, openPlane, sendPlane, Unreachable } from '../../src/post.js';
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
    const { link, stored } = await sendPlane(drawing(3));
    expect(stored).toBe(true);
    const { name, strokes } = await openPlane(`#${link}`);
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

describe('without the store', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));

  test.each(['offline', 404, 500])('the drawing travels in the link (%s)', async (status) => {
    trouble.status = status;
    const { link, stored } = await sendPlane(drawing(2));
    expect(stored).toBe(false);
    expect((await openPlane(`#${link}`)).strokes).toHaveLength(2);
  });

  test('a large drawing has to wait', async () => {
    trouble.status = 'offline';
    await expect(sendPlane(scribble(40_000))).rejects.toThrow('Check your connection');
  });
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
