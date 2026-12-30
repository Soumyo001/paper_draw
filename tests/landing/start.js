import { page } from 'vitest/browser';
import { vi } from 'vitest';
import html from '../../index.html?raw';
import intro from '../../src/intro.html?raw';
import '../../src/landing/landing.css';

export { html };
export const $ = (selector) => document.querySelector(selector);

/** Whether the system allows animation. Change `matches` and dispatch `change` to switch it. */
export const motion = Object.assign(new EventTarget(), { matches: false });

export function setMotion(allowed) {
  motion.matches = allowed;
  motion.dispatchEvent(new Event('change'));
}

/** Opens the landing page. This works once per test file. */
export async function openPage({ animate = false } = {}) {
  await page.viewport(1200, 800);
  motion.matches = animate;
  vi.spyOn(window, 'matchMedia').mockReturnValue(motion);
  const content = new DOMParser().parseFromString(html.replace('<!-- intro -->', intro), 'text/html');
  document.body.replaceChildren(...content.body.childNodes);
  await import('../../src/landing/main.js');
}

/** Where a point of the 1000 by 700 sheet is in the window. */
export function onSheet(x, y) {
  const { x: sx, y: sy, w } = new DOMMatrix(getComputedStyle($('#touch')).transform).transformPoint({ x, y });
  const { left, top } = $('#scene').getBoundingClientRect();
  return { clientX: left + sx / w, clientY: top + sy / w };
}

let clock = 1000;
export function point(type, place, { target = $('#touch'), after = 16, ...options } = {}) {
  const event = new PointerEvent(`pointer${type}`, { bubbles: type !== 'leave', isPrimary: true, ...place, ...options });
  Object.defineProperty(event, 'timeStamp', { value: (clock += after) });
  target.dispatchEvent(event);
}

export function drag(places, options) {
  const path = places.map(([x, y]) => onSheet(x, y));
  point('down', path[0], options);
  for (const place of path.slice(1)) point('move', place, options);
  point('up', path.at(-1), options);
}

/** The colour of a canvas, as `[red, green, blue, opacity]`, at a point given in units of its `width`. */
export function pixel(canvas, x, y, width = 1000) {
  const scale = canvas.width / width;
  return [...canvas.getContext('2d').getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data];
}

/** How many pixels of a canvas are covered. */
export const inked = (canvas) =>
  canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.filter((value, i) => i % 4 === 3 && value > 0).length;

export function slide(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}
