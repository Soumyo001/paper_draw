import { colorOf, describe, Mixture } from '../mixture.js';
import { contextOf, drawStrokes, INKS } from './ink.js';
import { PICTURES } from './pictures.js';

/** Clean water still has to be seen in the inkwell. */
const WATER = '#d4e6ea';

/** The inkwell, which is the one on the visitor's desk, and a fish drawn with what is in it. */
export function setupMixing(section) {
  const bottles = [...section.querySelectorAll('[data-ink]')];
  const rinse = section.querySelector('#rinse');
  const amounts = section.querySelector('#amounts');
  const { canvas } = contextOf(section.querySelector('#sample'), 400);
  const fish = PICTURES.fish();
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

  for (const bottle of bottles) {
    bottle.style.setProperty('--ink', colorOf({ [bottle.dataset.ink]: 1 }) ?? WATER);
    bottle.addEventListener('click', () => {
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
