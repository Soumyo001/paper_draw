import { setupBook } from './book.js';
import { setupCutting } from './cutting.js';
import { setupHours } from './hours.js';
import { contextOf, drawStrokes, whenNear } from './ink.js';
import { setupMixing } from './mixing.js';
import { MARKS, PICTURES } from './pictures.js';
import { setupRubbing } from './rubbing.js';
import { setupPile } from './pile.js';
import { LiveSheet } from './sheet.js';
import { setupTorch } from './torch.js';
import { setupTray } from './tray.js';

const $ = (selector) => document.querySelector(selector);
/** Whether things may move by themselves. People can change this in their system at any time. */
const animate = window.matchMedia('(prefers-reduced-motion: no-preference)');

setupHours($('header'));

const sheet = new LiveSheet($('#scene'), { animate: animate.matches });
animate.addEventListener('change', () => sheet.finish());
$('#new-sheet').addEventListener('click', () => sheet.clear());

setupTray($('.tray'), sheet);

for (const canvas of document.querySelectorAll('[data-mark]')) {
  whenNear(canvas, () => MARKS[canvas.dataset.mark](contextOf(canvas, canvas.dataset.units ?? 300)));
}
for (const canvas of document.querySelectorAll('[data-picture]')) {
  whenNear(canvas, () => drawStrokes(contextOf(canvas, 400), PICTURES[canvas.dataset.picture]()));
}
setupMixing($('#mixing'), { animate });
setupRubbing($('#rubbing'), { animate });
setupCutting($('#cutting'), { animate });
setupTorch($('#dark'), { animate });
setupPile($('#layers'));
setupBook($('#flipbook'), { animate });
