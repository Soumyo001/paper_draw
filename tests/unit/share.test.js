import { describe, expect, test } from 'vitest';
import { RADIUS } from '../../src/paint.js';
import { pencilRadius } from '../../src/pencil.js';
import { addPlate, plateNamed } from '../../src/plates.js';
import { inkRadius } from '../../src/pressure.js';
import { isPacked, pack, unpack } from '../../src/share.js';
import { repaint } from '../../src/repaint.js';
import { createLayers, drawStroke, lineMarks, pixel } from './helpers.js';

const stroke = (tool, from, to, options) => ({ tool, marks: lineMarks(from, to, options) });
// Made with version 1 of the format. People have links like this one, so it must keep working.
const OLD_LINK = '#plane=1.eJzj8s9JUUgrykzNS2FjYGRiY2ThbOBoEGgQYGBg4JjFzfCAS01DjY2HwYiBgQEA04sH1g';

const roundTrip = async (layer) => unpack(`#${await pack(layer)}`);

describe('a packed drawing', () => {
  test('looks the same after unpacking', async () => {
    const stack = createLayers(2);
    const [original, copy] = stack.layers;
    drawStroke(original, 'red', [0.1, 0.5], [0.9, 0.5], { speed: 0.5 });
    drawStroke(original, 'blue', [0.1, 0.2], [0.9, 0.8], { speed: 3 });
    drawStroke(original, 'eraser', [0.3, 0.6], [0.3, 0.4], { speed: 5 });
    drawStroke(original, 'finger', [0.7, 0.52], [0.7, 0.45], { strength: 0.9 });
    copy.strokes = (await roundTrip(original)).strokes;
    repaint(copy);

    for (const [x, y] of [[0.2, 0.5], [0.3, 0.5], [0.6, 0.575], [0.7, 0.49], [0.5, 0.9]]) {
      expect(Math.abs(pixel(copy, x, y)[3] - pixel(original, x, y)[3])).toBeLessThan(60);
    }
  });

  test('keeps the name, tools and order', async () => {
    const strokes = ['red', 'secret', 'eraser', 'finger', 'black'].map((tool) =>
      stroke(tool, [0.1, 0.1], [0.2, 0.2], { strength: 0.5 }),
    );
    const { name, strokes: unpacked } = await roundTrip({ name: 'Für dich 🎈', strokes });
    expect(name).toBe('Für dich 🎈');
    expect(unpacked.map(({ tool }) => tool)).toEqual(['red', 'secret', 'eraser', 'finger', 'black']);
    expect(unpacked[3].marks[0].strength).toBeCloseTo(0.5, 1);
  });

  test('keeps the exact colour of mixed ink', async () => {
    const inks = ['#59ab4f', '#000000', '#0a00ff', 'red'];
    const strokes = inks.map((ink) => stroke(ink, [0.1, 0.1], [0.2, 0.2]));
    const unpacked = (await roundTrip({ name: 'x', strokes })).strokes;
    expect(unpacked.map(({ tool }) => tool)).toEqual(inks);
  });

  test('keeps what lay under the paper', async () => {
    const inks = ['pencil', 'pencil:coin,612,500', 'pencil:leaf,0,1434;lace,2048,0', 'pencil:button,1,2', 'graphite', 'graphite:leaf,3,4', 'pencil#ff7db8:leaf,3,4', 'crayon#ff8a1e:coin,5,6;sun,7,8', 'marker#010203', 'brush#2f6bff'];
    const strokes = inks.map((ink) => stroke(ink, [0.1, 0.1], [0.2, 0.2], { speed: 5 }));
    const unpacked = (await roundTrip({ name: 'x', strokes })).strokes;
    expect(unpacked.map(({ tool }) => tool)).toEqual(inks);
    expect(pencilRadius(unpacked[0].marks[0].speed)).toBeCloseTo(pencilRadius(5), 0);
  });

  test('keeps the width of a brush', async () => {
    const strokes = [2, 9, 30].map((speed) => stroke('brush#2f6bff', [0.1, 0.1], [0.2, 0.2], { speed }));
    const { strokes: unpacked } = await roundTrip({ name: 'x', strokes });
    unpacked.forEach(({ marks }, i) => expect(RADIUS.brush(marks[0].speed)).toBeCloseTo(RADIUS.brush([2, 9, 30][i]), 0));
  });

  test("brings people's own pictures along", async () => {
    const first = await addPlate({ photo: true, width: 3, height: 2, levels: new Uint8Array([0, 15, 7, 1, 2, 3]) });
    const second = await addPlate({ photo: false, width: 1, height: 1, levels: new Uint8Array([4]) });
    const inks = [`pencil:${first},5,6;coin,7,8`, `pencil:${second},9,10`, `pencil:${first},1,1`];
    const strokes = inks.map((ink) => stroke(ink, [0.1, 0.1], [0.2, 0.2]));
    const { strokes: unpacked } = await roundTrip({ name: 'x', strokes });
    expect(unpacked.map(({ tool }) => tool)).toEqual(inks);
    expect(plateNamed(first)).toEqual({ photo: true, width: 3, height: 2, levels: new Uint8Array([0, 15, 7, 1, 2, 3]) });
    // They only go where they are needed.
    const link = await pack({ name: 'x', strokes: [stroke('pencil', [0.1, 0.1], [0.2, 0.2])] });
    expect(link.length).toBeLessThan((await pack({ name: 'x', strokes })).length);
  });

  test('keeps changes in thickness', async () => {
    const marks = lineMarks([0.1, 0.5], [0.9, 0.5]);
    marks.forEach((mark, i) => (mark.speed = i < 10 ? 0.5 : 4));
    const { strokes } = await roundTrip({ name: 'x', strokes: [{ tool: 'red', marks }] });
    expect(inkRadius(strokes[0].marks[2].speed)).toBeCloseTo(4, 0);
    expect(inkRadius(strokes[0].marks.at(-2).speed)).toBeCloseTo(1.5, 0);
  });

  test('is small, because points on a straight line are left out', async () => {
    const strokes = [stroke('red', [0.1, 0.1], [0.9, 0.9], { pieces: 2000 })];
    expect((await pack({ name: 'x', strokes })).length).toBeLessThan(300);
  });

  test('keeps shapes that end where they began', async () => {
    const corners = [[0.2, 0.2], [0.8, 0.2], [0.5, 0.8], [0.2, 0.2]];
    const marks = corners.slice(1).flatMap((corner, i) => lineMarks(corners[i], corner));
    const { strokes } = await roundTrip({ name: 'x', strokes: [{ tool: 'red', marks }] });
    const highest = Math.max(...strokes[0].marks.map(({ to }) => to.y));
    expect(highest).toBeCloseTo(0.8);
    expect(strokes[0].marks.at(-1).to.distanceTo(strokes[0].marks[0].from)).toBeLessThan(0.001);
  });

  test('keeps gaps in a stroke, and skips strokes without marks', async () => {
    const marks = [...lineMarks([0.1, 0.5], [0.2, 0.5]), ...lineMarks([0.6, 0.5], [0.7, 0.5])];
    const { strokes } = await roundTrip({ name: 'x', strokes: [{ tool: 'red', marks: [] }, { tool: 'red', marks }] });
    expect(strokes).toHaveLength(1);
    const covers = (x) => strokes[0].marks.some(({ from, to }) => from.x <= x && to.x >= x);
    expect(covers(0.15)).toBe(true);
    expect(covers(0.4)).toBe(false);
    expect(covers(0.65)).toBe(true);
  });

  test('is recognised by the start of the address', async () => {
    const packed = await pack({ name: 'x', strokes: [stroke('red', [0, 0], [1, 1])] });
    expect(isPacked(`#${packed}`)).toBe(true);
    expect(isPacked('#something')).toBe(false);
    expect(isPacked('')).toBe(false);
  });

  test('has names of a reasonable length only', async () => {
    const { name } = await roundTrip({ name: 'a'.repeat(500), strokes: [stroke('red', [0, 0], [1, 1])] });
    expect(name).toHaveLength(60);
  });

  test('from an old link can still be read', async () => {
    const { strokes, name } = await unpack(OLD_LINK);
    expect(name).toBe('Old friend');
    expect(strokes.map(({ tool }) => tool)).toEqual(['red', 'finger']);
    expect(strokes[0].marks[0].from.x).toBeCloseTo(0.25);
    expect(strokes[0].marks.at(-1).to.x).toBeCloseTo(0.75);
  });
});

/** Packs blocks of bytes the way a link does, to make links that `pack` would never make. */
async function forge(...blocks) {
  const bytes = blocks.flatMap((block) => [block.length, ...block]);
  return compress(new Uint8Array(bytes));
}
async function compress(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  const packed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  return `#plane=1.${btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}
const NAME = [120];
/** One red line with two points. */
const LINE = [0, 1, 2];

/** A pencil's line over the first picture of its own, which has the number 1000. */
const OWN = [8, 1, 232, 7, 5, 5, 1, 2];

/** A cut around three corners, and a piece with the number 0, turned by 1 degree. */
const CUT = [10, 3, 1, 1, 90, 1, 90, 90, 1, 2];
const GLUE = [11, 0, 5, 5, 10, 1, 2];
const number = (value) => (value > 127 ? [(value & 127) | 128, value >> 7] : [value]);
/** A block with one piece of 60 by 60 pixels. */
async function piece({ width = 60, corners = [0, 0, 60, 0, 60, 60], secret = [] } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 60 });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
  const image = [...new Uint8Array(await blob.arrayBuffer())];
  return [1, ...number(width), 60, corners.length / 2, ...corners, ...number(image.length), ...image, secret.length, ...secret];
}
/** As `forge`, for a block that is longer than 127 bytes. */
async function forgeScrap(shape, block) {
  const blocks = [NAME, shape, [2, 20], [2, 20], [0, 0], [0], block];
  return compress(new Uint8Array(blocks.flatMap((each) => [...number(each.length), ...each])));
}

describe('a link from a stranger', () => {
  test('may have pieces that were cut out', async () => {
    const { strokes } = await unpack(await forgeScrap(GLUE, await piece()));
    expect(strokes[0].tool).toMatch(/^scrap:[0-9a-f]{16},5,5,10$/);
    expect(strokes[0].marks).toHaveLength(1);
    const cut = await unpack(await forge(NAME, CUT, [2, 20], [2, 20], [0, 0]));
    expect(cut.strokes[0].tool).toBe('cut:1,1;90,1;90,90');
  });

  test.each([
    ['is missing', async () => forge(NAME, GLUE, [2, 20], [2, 20], [0, 0])],
    ['lies beside the paper', async () => forgeScrap([11, 0, 255, 127, 5, 10, 1, 2], await piece())],
    ['is turned too far', async () => forgeScrap([11, 0, 5, 5, 144, 28, 1, 2], await piece())],
    ['says a wrong size', async () => forgeScrap(GLUE, await piece({ width: 50, corners: [0, 0, 50, 0, 50, 50] }))],
    ['is larger than the paper', async () => forgeScrap(GLUE, await piece({ width: 3000 }))],
    ['has an outline beyond its size', async () => forgeScrap(GLUE, await piece({ corners: [0, 0, 61, 0, 60, 60] }))],
    ['has no outline', async () => forgeScrap(GLUE, await piece({ corners: [0, 0, 1, 1] }))],
    ['has no real picture of secret ink', async () => forgeScrap(GLUE, await piece({ secret: [1, 2, 3] }))],
    ['is one of too many', async () => forgeScrap(GLUE, [61])],
    ['is glued down endlessly', async () => {
      const [lines, zeros] = [Array(1001).fill([1, 2]).flat(), Array(2002).fill(0)];
      const blocks = [NAME, [11, 0, 5, 5, 10, ...number(1001), ...lines], Array(1001).fill([2, 20]).flat(), Array(1001).fill([2, 20]).flat(), zeros, [0], await piece()];
      return compress(new Uint8Array(blocks.flatMap((each) => [...number(each.length), ...each])));
    }],
  ])('is refused if a piece %s', async (_, link) => {
    await expect(unpack(await link())).rejects.toThrow();
  });

  test('may have a picture of its own', async () => {
    const { strokes } = await unpack(await forge(NAME, OWN, [2, 20], [2, 20], [0, 0], [1, 0, 1, 1, 1, 9]));
    expect(strokes[0].tool).toMatch(/^pencil:own-[0-9a-f]{16},5,5$/);
  });

  test('is read if it is fine', async () => {
    const { strokes } = await unpack(await forge(NAME, LINE, [2, 20], [2, 20], [0, 0]));
    expect(strokes[0].marks.length).toBeGreaterThan(0);
  });

  test.each([
    ['is cut off', async () => (await forge(NAME, LINE, [2, 20], [2, 20], [0, 0])).slice(0, -6)],
    ['is not a drawing at all', async () => '#plane=1.%%%'],
    ['contains nothing', async () => forge(NAME, [], [], [], [])],
    ['uses an unknown tool', async () => forge(NAME, [99, 1, 2], [2, 20], [2, 20], [0, 0])],
    ['has too many things', async () => forge(NAME, [8, 29, 1, 2], [2, 20], [2, 20], [0, 0])],
    ['has a thing that does not exist', async () => forge(NAME, [8, 1, 16, 5, 5, 1, 2], [2, 20], [2, 20], [0, 0])],
    ['has a thing beside the paper', async () => forge(NAME, [8, 1, 0, 5, 255, 127, 1, 2], [2, 20], [2, 20], [0, 0])],
    ['uses unknown art supplies', async () => forge(NAME, [9, 4, 1, 2, 3, 0, 1, 2], [2, 20], [2, 20], [0, 0])],
    ['has paint of no colour', async () => forge(NAME, [9, 3, 128, 2, 2, 3, 0, 1, 2], [2, 20], [2, 20], [0, 0])],
    ['has a picture that is missing', async () => forge(NAME, OWN, [2, 20], [2, 20], [0, 0])],
    ['has too many pictures', async () => forge(NAME, OWN, [2, 20], [2, 20], [0, 0], [13])],
    ['has a picture without a size', async () => forge(NAME, OWN, [2, 20], [2, 20], [0, 0], [1, 0, 0, 1, 0])],
    ['has a picture that is too large', async () => forge(NAME, OWN, [2, 20], [2, 20], [0, 0], [1, 0, 161, 2, 1, 1, 0])],
    ['has half a picture', async () => forge(NAME, OWN, [2, 20], [2, 20], [0, 0], [1, 0, 2, 1, 1, 0])],
    ['has an impossibly high picture', async () => forge(NAME, OWN, [2, 20], [2, 20], [0, 0], [1, 0, 1, 1, 1, 16])],
    ['has a colour that does not exist', async () => forge(NAME, [7, 1, 2, 128, 2, 0, 1, 2], [2, 20], [2, 20], [0, 0])],
    ['has too few numbers', async () => forge(NAME, LINE, [2], [2, 20], [0, 0])],
    ['promises more than it has', async () => compress(new Uint8Array([100, 1, 2]))],
    ['contains endless numbers', async () => forge(NAME, [128, 128, 128, 128, 128], [2], [2], [0])],
    ['draws beside the paper', async () => forge(NAME, LINE, [1, 20], [2, 20], [0, 0])],
    ['draws impossibly thick lines', async () => forge(NAME, LINE, [2, 20], [2, 20], [120, 0])],
    ['unpacks to something huge', async () => compress(new Uint8Array(3_000_000))],
    [
      'would take forever to draw',
      async () => {
        // Two points at opposite ends of the sheet, over and over again.
        const count = 1200;
        const [there, back] = [[128, 32], [255, 31]];
        const xs = [0, ...Array.from({ length: count - 1 }, (_, i) => (i % 2 ? back : there)).flat()];
        const long = (block) => [(block.length & 127) | 128, block.length >> 7, ...block];
        const shape = [0, 1, (count & 127) | 128, count >> 7];
        const zeros = new Array(count).fill(0);
        return compress(
          new Uint8Array([1, 120, shape.length, ...shape, ...long(xs), ...long(zeros), ...long(zeros)]),
        );
      },
    ],
  ])('is refused if it %s', async (_, link) => {
    await expect(unpack(await link())).rejects.toThrow();
  });
});
