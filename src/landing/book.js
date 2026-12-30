import { contextOf, drawStrokes } from './ink.js';
import { boat } from './pictures.js';

const SIZE = { width: 1000, height: 700 };
const GHOST_OPACITY = 0.2;

/** The flipbook: a stack of pages that can be pulled apart, and the film they make. */
export function setupBook(section, { animate }) {
  const play = section.querySelector('#play');
  const onion = section.querySelector('#onion');
  const speed = section.querySelector('#speed');
  const gap = section.querySelector('#gap');
  const pages = [...section.querySelectorAll('.page')];
  const player = section.querySelector('.player canvas').getContext('2d');
  let page = 0;
  let playing = false;
  let visible = false;
  let frame = null;
  let turnedAt = 0;

  const film = pages.map((element, i) => {
    const canvas = Object.assign(document.createElement('canvas'), SIZE);
    // Slightly wider than the boat, which leaves a margin.
    drawStrokes(contextOf(canvas, 769), boat(i / pages.length));
    const own = element.querySelector('canvas');
    own.getContext('2d').drawImage(canvas, 0, 0, own.width, own.height);
    return canvas;
  });

  function show() {
    player.clearRect(0, 0, SIZE.width, SIZE.height);
    if (onion.checked) {
      player.globalAlpha = GHOST_OPACITY;
      player.drawImage(film.at(page - 1), 0, 0);
      player.globalAlpha = 1;
    }
    player.drawImage(film[page], 0, 0);

    // The page on show sticks out of the stack.
    pages.forEach(({ style }, i) => {
      const shift = i === page ? 34 : 0;
      style.transform = `translate3d(${-shift}px, ${shift}px, ${i * gap.valueAsNumber}px)`;
    });
  }

  function turn(now) {
    if (now - turnedAt >= 1000 / speed.valueAsNumber) {
      turnedAt = now;
      page = (page + 1) % film.length;
      show();
    }
    frame = requestAnimationFrame(turn);
  }

  /** It only runs while someone can see it. */
  function update() {
    play.textContent = playing ? 'Pause' : 'Play';
    play.classList.toggle('playing', playing);
    cancelAnimationFrame(frame);
    if (playing && visible) frame = requestAnimationFrame(turn);
  }

  function setPlaying(wanted) {
    playing = wanted;
    update();
  }

  play.addEventListener('click', () => setPlaying(!playing));
  onion.addEventListener('change', show);
  gap.addEventListener('input', show);
  speed.addEventListener('input', () => (section.querySelector('#speed-value').value = speed.value));
  animate.addEventListener('change', () => setPlaying(playing && animate.matches));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(section.querySelector('#book'));

  show();
  setPlaying(animate.matches);
}
