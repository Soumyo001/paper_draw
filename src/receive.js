import { paintMark } from './brush.js';
import { isPacked, unpack } from './share.js';

const MESSAGE_SECONDS = 7;
/** Painting is spread out, so that large drawings don't freeze the page. */
const MARKS_PER_TURN = 1500;

const nextTurn = () => new Promise((resolve) => setTimeout(resolve));

async function paintLayer(layer) {
  let count = 0;
  for (const { tool, marks } of layer.strokes) {
    for (const mark of marks) {
      paintMark(layer, tool, mark);
      if (++count % MARKS_PER_TURN === 0) await nextTurn();
    }
  }
}

/** Lands the paper plane in the page's address, if there is one: now, or whenever one is opened. */
export function receivePlane({ menu, layers, plane, sound }) {
  const intro = document.querySelector('#menu > p');
  const message = document.querySelector('#message');
  const usual = { start: menu.start.textContent, intro: intro.textContent };
  let waiting = null;

  function say(text) {
    message.textContent = text;
    message.hidden = false;
    setTimeout(() => (message.hidden = true), MESSAGE_SECONDS * 1000);
  }

  async function open() {
    if (!isPacked(window.location.hash)) return;
    try {
      const { name, strokes } = await unpack(window.location.hash);
      const layer = layers.create(name);
      layer.strokes = strokes;
      if (strokes.some(({ tool }) => tool === 'secret')) layers.addSecret(layer);
      waiting = { layer, painted: paintLayer(layer) };
      menu.start.textContent = 'Let it land';
      intro.textContent = 'Someone sent you a drawing. It came as a paper plane.';
    } catch (error) {
      console.error(error);
      waiting = null;
      menu.start.textContent = usual.start;
      intro.textContent = 'This paper plane is damaged. Its link was probably cut off, so ask for it again.';
    }
  }

  async function land() {
    if (!waiting) return;
    const { layer, painted } = waiting;
    waiting = null;
    intro.textContent = usual.intro;
    await painted;
    await plane.arrive(layer, () => sound.rustle({ bursts: 14, seconds: 2 }));
    layers.restore(layer, 0);
    say(
      layer.secret
        ? 'Press Replay to watch it being drawn. There may be more than meets the eye.'
        : 'Press Replay to watch it being drawn.',
    );
  }

  menu.start.addEventListener('click', land);
  window.addEventListener('hashchange', async () => {
    await open();
    // With the desk already open, there is no button to wait for.
    if (waiting && !document.body.classList.contains('in-menu')) land();
  });
  open();
}
