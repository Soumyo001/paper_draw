import { colorOf, describe, Mixture } from '../mixture.js';
import { contextOf, drawStrokes, INKS } from './ink.js';
import { penFish } from './pictures.js';

/** Clean water still has to be seen in the inkwell. */
const WATER = '#d4e6ea';
/** How long a drop is in the air. The ink in the well rises when it lands; see its transition. */
const FALL_MILLISECONDS = 420;

/** The inkwell, which is the one on the visitor's desk, and a fish drawn with what is in it. */
export function setupMixing(section, { animate }) {
  const bench = section.querySelector('.bench');
  const inside = section.querySelector('.inside');
  const bottles = [...section.querySelectorAll('[data-ink]')];
  const rinse = section.querySelector('#rinse');
  const amounts = section.querySelector('#amounts');
  const { canvas } = contextOf(section.querySelector('#sample'), 400);
  const fish = penFish();
  let mixture;

  function render() {
    const { color, drops, level } = mixture;
    section.style.setProperty('--mixed', color ?? WATER);
    section.style.setProperty('--level', level);
    amounts.value = level === 1 ? 'It is full. Empty it to start again.' : describe(drops) || 'Empty';
    rinse.disabled = level === 0;
    for (const bottle of bottles) bottle.disabled = level === 1;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 400, 480);
    // Water leaves nothing on paper.
    if (color) drawStrokes(ctx, fish.map((stroke) => ({ ...stroke, color: stroke.color === INKS.black ? INKS.black : color })));
  }

  /** Lets a drop fall from a bottle into the inkwell, wherever they are on this screen. */
  function drip(bottle) {
    const origin = bench.getBoundingClientRect();
    const from = bottle.querySelector('img').getBoundingClientRect();
    const to = inside.getBoundingClientRect();
    const [x0, y0] = [from.x + from.width / 2 - origin.x, from.bottom - origin.y];
    const [x1, y1] = [to.x + to.width / 2 - origin.x, to.y + to.height * 0.6 - origin.y];

    const drop = Object.assign(document.createElement('i'), { className: 'drop' });
    drop.style.background = colorOf({ [bottle.dataset.ink]: 1 }) ?? WATER;
    drop.style.offsetPath = `path("M${x0} ${y0} Q${x1} ${y0} ${x1} ${y1}")`;
    bench.append(drop);
    const fall = drop.animate({ offsetDistance: ['0%', '100%'] }, { duration: FALL_MILLISECONDS, easing: 'ease-in' });
    fall.onfinish = () => drop.remove();
  }

  for (const bottle of bottles) {
    bottle.addEventListener('click', () => {
      if (animate.matches) drip(bottle);
      mixture.add(bottle.dataset.ink);
      render();
    });
  }
  rinse.addEventListener('click', () => {
    mixture.pour();
    render();
  });

  // Visitors who come back from the app may have mixed something else there.
  window.addEventListener('pageshow', () => {
    mixture = new Mixture();
    render();
  });
  mixture = new Mixture();
  render();
}
