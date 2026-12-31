/*
 * People's own pictures, as plates that can lie under the paper. A plate is small, as it's saved
 * with every drawing that needs it and travels in its paper planes: `{ photo, width, height, levels }`,
 * with a height from 0 to 15 for each of its dots. The plate of a drawing is flat but for its lines
 * and shapes. The plate of a photo has details everywhere, so it is larger, and flat halfway up.
 */

export const MAX_SIDE = 288;
export const MAX_LEVEL = 15;
/** How many can be in the drawer, and how many a drawing from a stranger may use. */
export const MAX_PLATES = 12;
/** Pictures that vary less than this, from 0 to 1, are empty. */
const MIN_CONTRAST = 0.08;
/** Smaller drawings are still sharp, unlike photos. */
const DRAWING_SIDE = 192;
/** How much of a picture's border must look alike to be the background of a drawing. */
const PLAIN_BORDER = 0.8;

/** All plates that were seen since the page was opened, by name. */
const known = new Map();

export const isPlate = (name) => name.startsWith('own-');
export const plateNamed = (name) => known.get(name);

/** Makes a plate known by a name that it already has. */
export const rememberPlate = ({ name, ...plate }) => known.set(name, plate);

/** Makes a plate known, and returns its name. That follows from what is on it, so it can't replace another one. */
export async function addPlate(plate) {
  const bytes = new Uint8Array([Number(plate.photo), plate.width >> 8, plate.width, plate.height >> 8, plate.height, ...plate.levels]);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const name = `own-${Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  rememberPlate({ name, ...plate });
  return name;
}

/** Opens a picture that someone has chosen. */
export async function loadPicture(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return image;
  } catch (cause) {
    throw new Error("This picture can't be opened. Try a PNG, JPG, WebP or SVG.", { cause });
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

/** The heights of a picture, from 0 for light to 1 for dark, in a size of at most `side`. */
function measure(image, side) {
  // Some drawings have no size of their own.
  const [w, h] = [image.naturalWidth || side, image.naturalHeight || side];
  const scale = Math.min(side / Math.max(w, h), 1);
  const [width, height] = [w, h].map((length) => Math.max(Math.round(length * scale), 1));
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);

  const dots = Array.from({ length: width * height }, (_, i) => data.subarray(i * 4, i * 4 + 4));
  const darkness = dots.map(([r, g, b, a]) => (1 - (r * 0.299 + g * 0.587 + b * 0.114) / 255) * (a / 255));
  // White on nothing only shows in its transparency.
  const heights = stretch(darkness) ?? stretch(dots.map(([, , , a]) => a / 255));
  if (!heights) throw new Error('There is nothing to feel in this picture. Try one with more contrast.');
  return { width, height, heights };
}

/** The height of the background if the border of a picture is plain, or null. */
function findBackground({ width, height, heights }) {
  const border = heights
    .filter((_, i) => i < width || i >= width * (height - 1) || i % width === 0 || i % width === width - 1)
    .sort((a, b) => a - b);
  const middle = border[Math.floor(border.length / 2)];
  const alike = border.filter((value) => Math.abs(value - middle) < 0.1).length;
  return alike / border.length > PLAIN_BORDER ? middle : null;
}

/** Averages each value with those around it. Repeated, that is as good as a real blur. */
function blur(values, width, height, reach) {
  let result = values;
  for (let pass = 0; pass < 6; pass++) {
    const [step, across, length, count] = pass % 2 ? [width, 1, height, width] : [1, width, width, height];
    const before = result;
    result = new Array(before.length);
    for (let line = 0; line < count; line++) {
      const at = (k) => line * across + k * step;
      let [sum, amount] = [0, 0];
      for (let k = -reach; k < length; k++) {
        if (k + reach < length) [sum, amount] = [sum + before[at(k + reach)], amount + 1];
        if (k - reach > 0) [sum, amount] = [sum - before[at(k - reach - 1)], amount - 1];
        if (k >= 0) result[at(k)] = sum / amount;
      }
    }
  }
  return result;
}

/**
 * Brings out the details of a photo in its darkest and lightest areas alike. Otherwise a forest
 * would only be a dark patch, as graphite has far fewer shades than a photo.
 */
function bringOut({ width, height, heights }) {
  const reach = Math.round(Math.max(width, height) / 16);
  const mean = blur(heights, width, height, reach);
  const spread = blur(heights.map((value, i) => (value - mean[i]) ** 2), width, height, reach);
  const even = heights.map((value, i) => {
    const local = 0.5 + ((value - mean[i]) / (Math.sqrt(Math.max(spread[i], 0)) + 0.05)) * 0.24;
    return Math.min(Math.max(value * 0.3 + local * 0.7, 0), 1);
  });
  const soft = blur(even, width, height, 1);
  return even.map((value, i) => Math.min(Math.max(value + (value - soft[i]) * 0.8, 0), 1));
}

/** Makes a plate of a picture. What is dark in a photo, or stands out in a drawing, gets dark in a rubbing. */
export async function carve(file) {
  const image = await loadPicture(file);
  const drawing = measure(image, DRAWING_SIDE);
  const background = findBackground(drawing);
  const photo = background === null;
  const { width, height, heights } = photo ? measure(image, MAX_SIDE) : drawing;
  const raised = photo ? bringOut({ width, height, heights }) : heights.map((value) => (background > 0.5 ? 1 - value : value));
  return { photo, width, height, levels: Uint8Array.from(raised, (value) => Math.round(value * MAX_LEVEL)) };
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
