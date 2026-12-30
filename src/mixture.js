/*
 * The landing page mixes inks too, so nothing here may need Three.js.
 */

/**
 * How much of red, green and blue light each ink lets through. These are the inks of printers
 * more than those of paint boxes, as they give the brightest mixtures.
 */
const INKS = {
  red: [0.75, 0.012, 0.1],
  yellow: [0.98, 0.75, 0.01],
  blue: [0.02, 0.22, 0.65],
  black: [0.012, 0.012, 0.016],
  water: [1, 1, 1],
};
export const INK_NAMES = Object.keys(INKS);

/** Drops that fit into the inkwell. */
const CAPACITY = 24;
const RECENT = 6;
const STORAGE_KEY = 'mixture';

/** Turns an amount of light into two digits of a colour on the screen (sRGB). No ink is so dark that it needs the formula for that. */
const toHex = (light) => Math.round(Math.min(1.055 * light ** 0.41666 - 0.055, 1) * 255).toString(16).padStart(2, '0');

const countDrops = (drops) => Object.values(drops).reduce((sum, count) => sum + count, 0);

/**
 * The colour of a mixture, like `#59ab4f`, or null if there is nothing but water in it.
 *
 * Every ink swallows some of the light that the others let through. That's why yellow and
 * blue give green, which mixing the colours of a screen never would.
 */
export function colorOf(drops) {
  const total = countDrops(drops);
  if (total === (drops.water ?? 0)) return null;
  const light = [0, 1, 2].map((channel) =>
    Object.entries(drops).reduce((left, [name, count]) => left * INKS[name][channel] ** (count / total), 1),
  );
  return `#${light.map(toHex).join('')}`;
}

/** What is in a mixture, in words: "2 yellow, 1 red". */
export const describe = (drops) =>
  Object.entries(drops)
    .sort(([, a], [, b]) => b - a)
    .map(([name, count]) => `${count} ${name}`)
    .join(', ');

/**
 * What is in the inkwell. It's kept for the next visit.
 *
 * Events:
 *  - `change`: there is something else in it, or `recent` has changed
 *  - `full`: another drop didn't fit
 */
export class Mixture extends EventTarget {
  /** Drops by the name of their ink. It is replaced, never changed. */
  drops = { yellow: 2, red: 1 };
  /** The mixtures that were drawn with last, newest first. */
  recent = [];

  constructor() {
    super();
    Object.assign(this, JSON.parse(localStorage.getItem(STORAGE_KEY)));
  }

  get color() {
    return colorOf(this.drops);
  }

  /** How full the inkwell is, from 0 to 1. */
  get level() {
    return countDrops(this.drops) / CAPACITY;
  }

  /** Adds a drop of an ink. */
  add(name) {
    if (this.level === 1) return this.dispatchEvent(new Event('full'));
    this.pour({ ...this.drops, [name]: (this.drops[name] ?? 0) + 1 });
  }

  /** Replaces everything in the inkwell; with nothing, unless told otherwise. */
  pour(drops = {}) {
    this.drops = drops;
    this.#changed();
  }

  /** Call this when someone draws with it, to remember it. */
  use() {
    const { color, drops, recent } = this;
    if (recent[0] && colorOf(recent[0]) === color) return;
    this.recent = [drops, ...recent.filter((other) => colorOf(other) !== color)].slice(0, RECENT);
    this.#changed();
  }

  #changed() {
    const { drops, recent } = this;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ drops, recent }));
    this.dispatchEvent(new Event('change'));
  }
}
