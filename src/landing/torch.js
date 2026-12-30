import { contextOf } from './ink.js';
import { drawNight } from './pictures.js';
import { writeSecret } from './sheet.js';

const MESSAGE = { text: 'hello, night owl', place: [246, 272], size: 62 };
const percentage = (value, start, length) => Math.min(Math.max(((value - start) / length) * 100, 0), 100);

/** The dark sheet with secret ink. The lamp wanders over it by itself until the pointer takes it. */
export function setupTorch(box, { animate }) {
  const sheet = box.querySelector('.sheet');
  const spot = box.querySelector('.spot');
  const torch = box.querySelector('.torch');
  let taken = false;
  let visible = false;

  const ctx = contextOf(box.querySelector('canvas'), 760);
  drawNight(ctx);
  writeSecret(ctx, MESSAGE);

  /** Holds the lamp where its light is. The browser knows where that is on the tilted sheet. */
  function hold() {
    const { left, top } = box.getBoundingClientRect();
    const { left: x, top: y } = spot.getBoundingClientRect();
    const height = box.offsetHeight;
    torch.style.transform = `translate(${x - left + height * 0.03}px, ${y - top - height * 0.09}px) translate(-18.1%, -90.5%)`;
  }

  /** Points the light at a place on the sheet, in percent of its size. */
  function aim(x, y) {
    sheet.style.setProperty('--x', `${x}%`);
    sheet.style.setProperty('--y', `${y}%`);
    hold();
  }

  function wander(now) {
    if (!visible || !animate.matches) return;
    if (!taken) aim(50 + 32 * Math.sin(now / 1900), 54 + 20 * Math.sin(now / 1270 + 1));
    requestAnimationFrame(wander);
  }

  box.addEventListener('pointermove', ({ clientX, clientY }) => {
    taken = true;
    const { left, top, width, height } = sheet.getBoundingClientRect();
    aim(percentage(clientX, left, width), percentage(clientY, top, height));
  });
  box.addEventListener('pointerleave', () => (taken = false));

  aim(46, 52);
  new ResizeObserver(hold).observe(box);
  new IntersectionObserver(([entry]) => {
    const appeared = entry.isIntersecting && !visible;
    visible = entry.isIntersecting;
    if (appeared) requestAnimationFrame(wander);
  }).observe(box);
}
