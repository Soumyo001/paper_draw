import { setupBook } from './book.js';
import { setupHours } from './hours.js';
import { contextOf, drawStrokes } from './ink.js';
import { setupMixing } from './mixing.js';
import { MARKS, PICTURES } from './pictures.js';
import { setupRubbing } from './rubbing.js';
import { LiveSheet } from './sheet.js';
import { setupTorch } from './torch.js';

const $ = (selector) => document.querySelector(selector);
/** Whether things may move by themselves. People can change this in their system at any time. */
const animate = window.matchMedia('(prefers-reduced-motion: no-preference)');

setupHours($('header'));

const sheet = new LiveSheet($('#scene'), { animate: animate.matches });
animate.addEventListener('change', () => sheet.finish());
$('#new-sheet').addEventListener('click', () => sheet.clear());

const tools = [...document.querySelectorAll('#tray-tools button')];
for (const button of tools) {
  button.addEventListener('click', () => {
    for (const other of tools) other.ariaPressed = String(other === button);
    sheet.take(button.dataset.tool);
  });
}

for (const canvas of document.querySelectorAll('[data-mark]')) MARKS[canvas.dataset.mark](contextOf(canvas, 300));
for (const canvas of document.querySelectorAll('[data-picture]')) {
  drawStrokes(contextOf(canvas, 400), PICTURES[canvas.dataset.picture]());
}
setupMixing($('#mixing'));
setupRubbing($('#rubbing'), { animate });
setupTorch($('#dark'), { animate });
setupBook($('#flipbook'), { animate });
