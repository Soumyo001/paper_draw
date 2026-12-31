import { contextOf, drawStrokes, whenNear } from './ink.js';
import { colourBoat } from './pictures.js';

/** The boat from the top of the page, with everything one kind of tool drew on a sheet of its own. */
export function setupPile(section) {
  const gap = section.querySelector('#gap');
  const sheets = [...section.querySelectorAll('.page')];

  function pull() {
    sheets.forEach(({ style }, i) => (style.transform = `translateZ(${i * gap.valueAsNumber}px)`));
  }
  gap.addEventListener('input', pull);
  pull();

  whenNear(section, () => {
    const boat = colourBoat();
    for (const canvas of section.querySelectorAll('canvas')) {
      const kinds = canvas.dataset.kinds.split(' ');
      drawStrokes(contextOf(canvas, 769), boat.filter(({ kind = 'pen' }) => kinds.includes(kind)));
    }
  });
}
