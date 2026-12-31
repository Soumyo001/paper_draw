import { Vector2 } from 'three';
import { BRUSH, brushSpeed, isPaint, KINDS, paintInk, partsOf, RADIUS } from './paint.js';
import { isGraphite, isPencil, pencilInk, pencilRadius, pencilSpeed, platesIn, POINT, SIDE, thingsIn } from './pencil.js';
import { eraserPressure, eraserSpeed, inkRadius, inkSpeed } from './pressure.js';
import { RESOLUTION } from './paper.js';
import { addPlate, isPlate, MAX_LEVEL, MAX_PLATES, MAX_SIDE, plateNamed } from './plates.js';
import { THINGS } from './relief.js';
import { addScrap, cornersOf, cutInk, isCut, isScrap, MAX_CORNERS, MAX_SCRAPS, placeOf, scrapInk, scrapNamed, scrapsIn } from './scrap.js';

/** Links start with this. The number is the version of the format. */
const PREFIX = 'plane=1.';
/** The position in this list is what links contain, so only ever add to its end. */
const TOOLS = ['red', 'green', 'blue', 'black', 'secret', 'eraser', 'finger', 'mixed', 'pencil', 'paint', 'cut', 'scrap', 'graphite'];
/** Mixed ink is followed by its red, green and blue, each from 0 to 255. */
const MIXED = TOOLS.indexOf('mixed');
/** The pencil is followed by the number of things under the paper, and the index, x and y of each. */
const PENCIL = TOOLS.indexOf('pencil');
const GRAPHITE = TOOLS.indexOf('graphite');
/** The art supplies are followed by their index, their colour as with mixed ink, and what follows a pencil. */
const PAINT = TOOLS.indexOf('paint');
/** A cut is followed by the number of its corners, and the x and y of each. */
const CUT = TOOLS.indexOf('cut');
/** A piece that was glued down is followed by its number, its middle and its angle. Its picture is in a block of its own. */
const SCRAP = TOOLS.indexOf('scrap');
/** Painting these takes much longer than other marks. */
const MAX_SINGLE_MARKS = 1000;
const THING_NAMES = Object.keys(THINGS);
/** Things from here on are people's own pictures, which follow in a block of their own. */
const FIRST_PLATE = 1000;
/** Thickness, pressure and strength are stored in this many steps. */
const LEVELS = 31;

/** How far a line may stray from the original, in pixels of the drawing. */
const TOLERANCE = 0.8;
/** Shared lines are cut into pieces about this long again, in pixels. */
const PIECE_LENGTH = 12;
/** Seconds a replay takes per pixel, as the real timing isn't shared. */
const PACE = 1 / 1600;

/** Links come from strangers, so nothing in them may take up endless memory or time. */
const MAX_BYTES = 2_000_000;
const MAX_MARKS = 150_000;
const MAX_NAME_LENGTH = 60;

/** Tools whose strokes are a single mark. */
const isSingle = (tool) => isCut(tool) || isScrap(tool);
const isInk = (tool) => tool !== 'eraser' && tool !== 'finger' && !isSingle(tool);

/** The thickness, pressure or strength of a mark, as a level. */
function toLevel(tool, { speed, strength }) {
  if (tool === 'finger') return Math.round(strength * LEVELS);
  if (tool === 'eraser') return Math.round(eraserPressure(speed) * LEVELS);
  if (tool.startsWith('brush')) return Math.round(((RADIUS.brush(speed) - BRUSH.least) / (BRUSH.most - BRUSH.least)) * LEVELS);
  // The others are always as wide.
  if (isSingle(tool) || (isPaint(tool) && !isPencil(tool))) return 0;
  if (isPencil(tool)) return Math.round(((pencilRadius(speed) - POINT) / (SIDE - POINT)) * LEVELS);
  return Math.round(((inkRadius(speed) - 1.5) / 2.5) * LEVELS);
}

function fromLevel(tool, level) {
  const amount = level / LEVELS;
  if (tool === 'finger') return { strength: amount };
  if (tool === 'eraser') return { speed: eraserSpeed(amount) };
  if (tool.startsWith('brush')) return { speed: brushSpeed(BRUSH.least + amount * (BRUSH.most - BRUSH.least)) };
  if (isSingle(tool) || (isPaint(tool) && !isPencil(tool))) return { speed: 1 };
  if (isPencil(tool)) return { speed: pencilSpeed(POINT + amount * (SIDE - POINT)) };
  return { speed: inkSpeed(1.5 + amount * 2.5) };
}

/** Joins marks into lines of `[x, y, level]`, in whole pixels. */
function toLines(tool, marks) {
  const lines = [];
  let end = null;
  for (const mark of marks) {
    const point = ({ x, y }) => [Math.round(x * RESOLUTION.width), Math.round((1 - y) * RESOLUTION.height)];
    const level = toLevel(tool, mark);
    if (!end || !end.equals(mark.from)) lines.push([[...point(mark.from), level]]);
    lines.at(-1).push([...point(mark.to), level]);
    end = mark.to;
  }
  return lines;
}

/** Leaves out points that hardly change a line's course or thickness (Douglas-Peucker). */
function simplify(points) {
  const keep = new Set([0, points.length - 1]);
  const spans = [[0, points.length - 1]];
  while (spans.length > 0) {
    const [first, last] = spans.pop();
    const [x0, y0, l0] = points[first];
    const [x1, y1, l1] = points[last];
    const length = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
    let farthest = 0;
    let distance = TOLERANCE;
    for (let i = first + 1; i < last; i++) {
      const [x, y, l] = points[i];
      const t = Math.min(Math.max(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / length, 0), 1);
      const away = Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0), (l - l0 - t * (l1 - l0)) * 0.15);
      if (away > distance) [farthest, distance] = [i, away];
    }
    if (farthest === 0) continue;
    keep.add(farthest);
    spans.push([first, farthest], [farthest, last]);
  }
  return points.filter((_, i) => keep.has(i));
}

/** Writes whole numbers as few bytes as possible. */
class Writer {
  bytes = [];

  number(value) {
    while (value > 127) {
      this.bytes.push((value & 127) | 128);
      value >>>= 7;
    }
    this.bytes.push(value);
  }

  /** A number that can be negative. */
  signed(value) {
    this.number(value < 0 ? -value * 2 - 1 : value * 2);
  }

  block(bytes) {
    this.number(bytes.length);
    for (const byte of bytes) this.bytes.push(byte);
  }
}

class Reader {
  #bytes;
  #position = 0;

  constructor(bytes) {
    this.#bytes = bytes;
  }

  get done() {
    return this.#position >= this.#bytes.length;
  }

  number() {
    let value = 0;
    for (let shift = 0; shift < 28; shift += 7) {
      if (this.#position >= this.#bytes.length) throw new Error('Unexpected end');
      const byte = this.#bytes[this.#position++];
      value |= (byte & 127) << shift;
      if (byte < 128) return value;
    }
    throw new Error('Number too large');
  }

  signed() {
    const value = this.number();
    return value & 1 ? -(value + 1) / 2 : value / 2;
  }

  block() {
    const length = this.number();
    const end = this.#position + length;
    if (end > this.#bytes.length) throw new Error('Unexpected end');
    const bytes = this.#bytes.subarray(this.#position, end);
    this.#position = end;
    return bytes;
  }
}

async function pump(bytes, transform, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      reader.cancel();
      throw new Error('Too large');
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** Bytes as characters that may be part of a link. */
export function toText(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export const fromText = (text) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (character) => character.charCodeAt(0));

/** Plates as their number, and for each whether it's a photo, its width, height and levels. */
function packPlates(names) {
  const block = new Writer();
  block.number(names.length);
  for (const { photo, width, height, levels } of names.map(plateNamed)) {
    block.number(Number(photo));
    block.number(width);
    block.number(height);
    block.block(levels);
  }
  return block.bytes;
}

/** Makes the plates of a link known, and returns their names. */
async function unpackPlates(block) {
  const count = block.number();
  if (count > MAX_PLATES) throw new Error('Too many plates');
  const plates = Array.from({ length: count }, () => {
    const [photo, width, height, levels] = [block.number() === 1, block.number(), block.number(), block.block().slice()];
    const fits = width > 0 && height > 0 && width <= MAX_SIDE && height <= MAX_SIDE;
    if (!fits || levels.length !== width * height || levels.some((level) => level > MAX_LEVEL)) throw new Error('Unknown plate');
    return { photo, width, height, levels };
  });
  return Promise.all(plates.map(addPlate));
}

/** Pieces as their number, and for each its size, its outline and its pictures. Without secret ink, the last one is empty. */
function packScraps(names) {
  const block = new Writer();
  block.number(names.length);
  for (const { width, height, outline, image, secret } of names.map(scrapNamed)) {
    for (const value of [width, height, outline.length, ...outline.flat()]) block.number(value);
    block.block(image);
    block.block(secret ?? []);
  }
  return block.bytes;
}

/** Reads the corners of an outline that is no larger than `width` and `height`. */
function readCorners(reader, width, height) {
  const count = reader.number();
  if (count < 3 || count > MAX_CORNERS) throw new Error('Unknown outline');
  return Array.from({ length: count }, () => {
    const [x, y] = [reader.number(), reader.number()];
    if (x > width || y > height) throw new Error('Unknown outline');
    return [x, y];
  });
}

/** Makes the pieces of a link known, and returns their names. */
async function unpackScraps(block) {
  const count = block.number();
  if (count > MAX_SCRAPS) throw new Error('Too many pieces');
  const names = [];
  for (let i = 0; i < count; i++) {
    const [width, height] = [block.number(), block.number()];
    if (width > RESOLUTION.width + 2 || height > RESOLUTION.height + 2) throw new Error('Too large');
    const outline = readCorners(block, width, height);
    const [image, secret] = [block.block().slice(), block.block().slice()];
    names.push(await addScrap({ width, height, outline, image, secret: secret.length > 0 ? secret : null }));
  }
  return names;
}

/** Packs a layer into a few bytes. */
export async function packBytes({ name, strokes }) {
  // Similar numbers are kept together, which compresses much better.
  const shape = new Writer();
  const [xs, ys, levels] = [new Writer(), new Writer(), new Writer()];
  const drawn = strokes.filter(({ marks }) => marks.length > 0);
  const plates = platesIn(drawn);
  const scraps = scrapsIn(drawn);
  const numberOf = (thing) => (isPlate(thing) ? FIRST_PLATE + plates.indexOf(thing) : THING_NAMES.indexOf(thing));

  for (const { tool, marks } of drawn) {
    const writeColor = (color) => {
      for (const i of [1, 3, 5]) shape.number(Number.parseInt(color.slice(i, i + 2), 16));
    };
    if (tool.startsWith('#')) {
      shape.number(MIXED);
      writeColor(tool);
    } else if (isCut(tool)) {
      const corners = cornersOf(tool);
      for (const value of [CUT, corners.length, ...corners.flat()]) shape.number(value);
    } else if (isScrap(tool)) {
      const { name: piece, x, y, angle } = placeOf(tool);
      for (const value of [SCRAP, scraps.indexOf(piece), x, y, angle]) shape.number(value);
    } else if (isPaint(tool) || isPencil(tool)) {
      const things = thingsIn(tool);
      if (isPaint(tool)) {
        const { kind, color } = partsOf(tool);
        shape.number(PAINT);
        shape.number(KINDS.indexOf(kind));
        writeColor(color);
      } else {
        shape.number(isGraphite(tool) ? GRAPHITE : PENCIL);
      }
      shape.number(things.length);
      for (const thing of things) for (const value of [numberOf(thing.name), thing.x, thing.y]) shape.number(value);
    } else {
      shape.number(TOOLS.indexOf(tool));
    }
    const lines = toLines(tool, marks);
    shape.number(lines.length);
    for (const line of lines) {
      // Every mark of an eraser or finger adds to its effect, so none can be left out.
      const points = isInk(tool) ? simplify(line) : line;
      shape.number(points.length);
      let previous = [0, 0, 0];
      for (const point of points) {
        xs.signed(point[0] - previous[0]);
        ys.signed(point[1] - previous[1]);
        levels.signed(point[2] - previous[2]);
        previous = point;
      }
    }
  }

  const all = new Writer();
  all.block(new TextEncoder().encode([...name].slice(0, MAX_NAME_LENGTH).join('')));
  for (const { bytes } of [shape, xs, ys, levels]) all.block(bytes);
  if (plates.length + scraps.length > 0) all.block(packPlates(plates));
  if (scraps.length > 0) all.block(packScraps(scraps));
  // This format ends with a checksum, which tells when a link was cut off.
  return pump(new Uint8Array(all.bytes), new CompressionStream('deflate'));
}

/** Packs a layer into the part of a link after the `#`. Browsers don't send it to the server. */
export const pack = async (layer) => PREFIX + toText(await packBytes(layer));

function readThings(shape, plates) {
  const count = shape.number();
  if (count > THING_NAMES.length + MAX_PLATES) throw new Error('Too many things');
  return Array.from({ length: count }, () => {
    const [number, x, y] = [shape.number(), shape.number(), shape.number()];
    const name = THING_NAMES[number] ?? plates[number - FIRST_PLATE];
    if (!name || x > RESOLUTION.width || y > RESOLUTION.height) throw new Error('Unknown thing');
    return { name, x, y };
  });
}

function readColor(shape) {
  const channels = [shape.number(), shape.number(), shape.number()];
  if (channels.some((channel) => channel > 255)) throw new Error('Unknown colour');
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function readScrap(shape, scraps) {
  const [name, x, y, angle] = [scraps[shape.number()], shape.number(), shape.number(), shape.number()];
  if (!name || x > RESOLUTION.width || y > RESOLUTION.height || angle >= 3600) throw new Error('Unknown piece');
  return scrapInk({ name, x, y, angle });
}

function readTool(shape, plates, scraps) {
  const index = shape.number();
  if (index >= TOOLS.length) throw new Error('Unknown tool');
  if (index === MIXED) return readColor(shape);
  if (index === PENCIL || index === GRAPHITE) return pencilInk(readThings(shape, plates), TOOLS[index]);
  if (index === CUT) return cutInk(readCorners(shape, RESOLUTION.width, RESOLUTION.height));
  if (index === SCRAP) return readScrap(shape, scraps);
  if (index !== PAINT) return TOOLS[index];
  const kind = KINDS[shape.number()];
  if (!kind) throw new Error('Unknown tool');
  return paintInk(kind, readColor(shape), readThings(shape, plates));
}

export const isPacked = (hash) => hash.startsWith(`#${PREFIX}`);

/** Unpacks what `pack` made. Throws if anything about it is wrong. */
export const unpack = async (hash) => unpackBytes(fromText(hash.slice(1 + PREFIX.length)));

/** Unpacks what `packBytes` made. Throws if anything about it is wrong. */
export async function unpackBytes(bytes) {
  const all = new Reader(await pump(bytes, new DecompressionStream('deflate'), MAX_BYTES));
  const name = [...new TextDecoder().decode(all.block())].slice(0, MAX_NAME_LENGTH).join('');
  const [shape, xs, ys, levels] = Array.from({ length: 4 }, () => new Reader(all.block()));
  const plates = all.done ? [] : await unpackPlates(new Reader(all.block()));
  const scraps = all.done ? [] : await unpackScraps(new Reader(all.block()));

  const toUv = (x, y) => new Vector2(x / RESOLUTION.width, 1 - y / RESOLUTION.height);
  const strokes = [];
  let count = 0;
  let singles = 0;
  while (!shape.done) {
    const tool = readTool(shape, plates, scraps);
    const marks = [];
    for (let lines = shape.number(); lines > 0; lines--) {
      let [x, y, level] = [0, 0, 0];
      let from = null;
      for (let points = shape.number(); points > 0; points--) {
        const [x1, y1, level1] = [x + xs.signed(), y + ys.signed(), level + levels.signed()];
        if (x1 < 0 || y1 < 0 || x1 > RESOLUTION.width || y1 > RESOLUTION.height) throw new Error('Off the paper');
        if (level1 < 0 || level1 > LEVELS) throw new Error('Unknown level');
        if (from) {
          const length = Math.hypot(x1 - x, y1 - y);
          const pieces = isInk(tool) ? Math.max(Math.ceil(length / PIECE_LENGTH), 1) : 1;
          count += pieces;
          if (isSingle(tool)) singles++;
          if (count > MAX_MARKS || singles > MAX_SINGLE_MARKS) throw new Error('Too many marks');
          for (let i = 1; i <= pieces; i++) {
            const t = i / pieces;
            const to = toUv(x + (x1 - x) * t, y + (y1 - y) * t);
            const seconds = Math.max((length / pieces) * PACE, 0.001);
            marks.push({ from, to, seconds, ...fromLevel(tool, level + (level1 - level) * t) });
            from = to;
          }
        } else {
          from = toUv(x1, y1);
        }
        [x, y, level] = [x1, y1, level1];
      }
    }
    strokes.push({ tool, marks });
  }
  if (count === 0) throw new Error('Empty');
  return { name, strokes };
}
