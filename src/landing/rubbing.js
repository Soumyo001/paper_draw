import { pencilInk, pencilLine } from '../pencil.js';
import { createSurface } from '../surface.js';

const SIZE = { width: 1400, height: 980 };
/** How broad the pencil lies on the paper. It's a speed, as in the app. */
const SHADING = 11;
/** The pencil shades this area by itself, from top to bottom, and leaves the rest to the visitor. */
const AREA = { left: 0.2, right: 0.8, top: 0.1, bottom: 0.9 };
const SHARE = 0.55;
const LINES = 34;
const LINES_PER_SECOND = 5;

/** Where the pencil is after a number of lines, as it goes back and forth. */
function placeAfter(lines) {
  const line = Math.floor(lines);
  const across = line % 2 ? 1 - (lines - line) : lines - line;
  // A hand never goes exactly as far as the last time.
  const wobble = Math.sin(line * 2.3) * 0.03;
  return {
    x: AREA.left + (AREA.right - AREA.left) * across + wobble * (across - 0.5) * 2,
    y: AREA.top + ((AREA.bottom - AREA.top) * lines) / LINES + 0.03 * (0.5 - across),
  };
}

/** A sheet with something underneath, which appears where a pencil shades over it. */
export function setupRubbing(section, { animate }) {
  const sheet = section.querySelector('.sheet');
  const pencil = section.querySelector('.pencil');
  const choices = [...section.querySelectorAll('[data-thing]')];
  const surface = createSurface(SIZE);
  surface.canvas.setAttribute('aria-hidden', 'true');
  sheet.prepend(surface.canvas);

  let ink;
  /** How many lines the pencil has drawn by itself. */
  let lines = 0;
  let taken = false;
  let visible = false;
  let before = null;
  /** Where the visitor's pencil is, while it's on the paper. */
  let last = null;

  function hold({ x, y }) {
    pencil.style.left = `${x * 100}%`;
    pencil.style.top = `${y * 100}%`;
  }

  /** The app counts y from the bottom. */
  const shade = (from, to) => pencilLine(surface, { x: from.x, y: 1 - from.y }, { x: to.x, y: 1 - to.y }, SHADING, ink);

  /** Draws on by itself, up to a number of lines. */
  function goOn(until) {
    const end = Math.min(until, LINES * SHARE);
    while (lines < end) {
      const next = Math.min(lines + 0.1, end);
      shade(placeAfter(lines), placeAfter(next));
      lines = next;
    }
    hold(placeAfter(lines));
  }

  function step(now) {
    if (!visible || taken || lines >= LINES * SHARE) return;
    // After a pause, for example in another tab, it goes on where it was.
    goOn(lines + (Math.min(now - (before ?? now), 40) / 1000) * LINES_PER_SECOND);
    before = now;
    requestAnimationFrame(step);
  }

  function start() {
    before = null;
    if (!animate.matches) goOn(LINES);
    else requestAnimationFrame(step);
  }

  function choose(name) {
    for (const choice of choices) choice.ariaPressed = String(choice.dataset.thing === name);
    ink = pencilInk([{ name, x: SIZE.width / 2, y: SIZE.height / 2 }]);
    surface.ctx.clearRect(0, 0, SIZE.width, SIZE.height);
    const idle = taken || lines >= LINES * SHARE;
    taken = false;
    lines = 0;
    // Otherwise it's still drawing, and goes on with the new thing.
    if (visible && idle) start();
  }

  for (const choice of choices) choice.addEventListener('click', () => choose(choice.dataset.thing));

  /** The place on the sheet, whichever way it's turned. */
  const placeOf = ({ offsetX, offsetY }) => ({ x: offsetX / sheet.offsetWidth, y: offsetY / sheet.offsetHeight });

  sheet.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    taken = true;
    last = placeOf(event);
    hold(last);
  });
  sheet.addEventListener('pointermove', (event) => {
    if (!event.isPrimary || !taken) return;
    const place = placeOf(event);
    if (last) {
      shade(last, place);
      last = place;
    }
    hold(place);
  });
  sheet.addEventListener('pointerleave', () => (last = null));
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (last = null));

  // What lies there is only measured when someone gets here, as that takes a moment.
  new IntersectionObserver(([entry]) => {
    const appeared = entry.isIntersecting && !visible;
    visible = entry.isIntersecting;
    if (appeared && !taken) start();
  }).observe(sheet);
  choose(choices[0].dataset.thing);
}
