/*
 * People's own pictures, as plates that can lie under the paper. A plate is small, as it's saved
 * with every drawing that needs it and travels in its paper planes: `{ width, height, levels }`,
 * with a height from 0 to 15 for each of its dots.
 */

export const MAX_SIDE = 192;
export const MAX_LEVEL = 15;
/** How many can be in the drawer, and how many a drawing from a stranger may use. */
export const MAX_PLATES = 12;
/** Pictures that vary less than this, from 0 to 1, are empty. */
const MIN_CONTRAST = 0.08;

/** All plates that were seen since the page was opened, by name. */
const known = new Map();

export const isPlate = (name) => name.startsWith('own-');
export const plateNamed = (name) => known.get(name);

/** Makes a plate known by a name that it already has. */
export const rememberPlate = ({ name, ...plate }) => known.set(name, plate);

/** Makes a plate known, and returns its name. That follows from what is on it, so it can't replace another one. */
export async function addPlate(plate) {
  const bytes = new Uint8Array([plate.width, plate.height, ...plate.levels]);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const name = `own-${Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  rememberPlate({ name, ...plate });
  return name;
}

async function load(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return image;
  } catch (cause) {
    throw new Error("This picture can't be opened. Try a PNG or JPG.", { cause });
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

/** Spreads values over the whole range from 0 to 1. Returns null if they are all about the same. */
function stretch(values) {
  const sorted = Float32Array.from(values).sort();
  const at = (share) => sorted[Math.round((sorted.length - 1) * share)];
  // A few odd dots don't count, unless there is nothing else.
  let [low, high] = [at(0.01), at(0.99)];
  if (high - low < MIN_CONTRAST) [low, high] = [at(0), at(1)];
  if (high - low < MIN_CONTRAST) return null;
  return values.map((value) => Math.min(Math.max((value - low) / (high - low), 0), 1));
}

/** Makes a plate of a picture. What stands out from its background is raised, so it gets dark in a rubbing. */
export async function carve(file) {
  const image = await load(file);
  // Some drawings have no size of their own.
  const [w, h] = [image.naturalWidth || MAX_SIDE, image.naturalHeight || MAX_SIDE];
  const scale = Math.min(MAX_SIDE / Math.max(w, h), 1);
  const [width, height] = [w, h].map((side) => Math.max(Math.round(side * scale), 1));
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);

  const dots = Array.from({ length: width * height }, (_, i) => data.subarray(i * 4, i * 4 + 4));
  const darkness = dots.map(([r, g, b, a]) => (1 - (r * 0.299 + g * 0.587 + b * 0.114) / 255) * (a / 255));
  // White on nothing only shows in its transparency.
  let heights = stretch(darkness) ?? stretch(dots.map(([, , , a]) => a / 255));
  if (!heights) throw new Error('There is nothing to feel in this picture. Try one with more contrast.');

  const border = heights.filter((_, i) => {
    const [x, y] = [i % width, Math.floor(i / width)];
    return x === 0 || y === 0 || x === width - 1 || y === height - 1;
  });
  const background = border.reduce((sum, value) => sum + value, 0) / border.length;
  if (background > 0.5) heights = heights.map((value) => 1 - value);
  return { width, height, levels: Uint8Array.from(heights, (value) => Math.round(value * MAX_LEVEL)) };
}

/** The pictures that people have put into the drawer, by name. Dispatches `change`. */
export class Collection extends EventTarget {
  /** Replaced by a new list whenever it changes. */
  names = [];

  get isFull() {
    return this.names.length >= MAX_PLATES;
  }

  add(name) {
    this.set([...this.names.filter((other) => other !== name), name]);
  }

  remove(name) {
    this.set(this.names.filter((other) => other !== name));
  }

  set(names) {
    this.names = names;
    this.dispatchEvent(new Event('change'));
  }
}
