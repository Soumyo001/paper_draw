import { isPlane, openPlane, Unreachable } from './post.js';
import { repaintGently } from './repaint.js';

const MESSAGE_SECONDS = 7;

/** Lands the paper plane in the page's address, if there is one: now, or whenever one is opened. */
export function receivePlane({ menu, layers, plane, sound, storage }) {
  const intro = document.querySelector('#menu > p');
  const message = document.querySelector('#message');
  const usual = { start: menu.start.textContent, intro: intro.textContent };
  let waiting = null;
  let hiding;

  function say(text) {
    message.textContent = text;
    message.hidden = false;
    clearTimeout(hiding);
    hiding = setTimeout(() => (message.hidden = true), MESSAGE_SECONDS * 1000);
  }

  const deskIsOpen = () => !document.body.classList.contains('in-menu');

  function announce(text) {
    intro.textContent = text;
    if (deskIsOpen()) say(text);
  }

  async function open() {
    const { hash } = window.location;
    // Another one may be opened while this one is still on its way.
    const isLatest = () => hash === window.location.hash;
    if (!isPlane(hash)) return;
    waiting = null;
    menu.start.textContent = usual.start;
    announce('A paper plane is on its way…');
    try {
      const { name, strokes } = await openPlane(hash);
      const layer = layers.create(name);
      layer.strokes = strokes;
      if (strokes.some(({ tool }) => tool === 'secret')) layers.addSecret(layer);
      if (!isLatest()) return;
      waiting = { layer, painted: repaintGently(layer) };
      menu.start.textContent = 'Let it land';
      intro.textContent = 'Someone sent you a drawing. It came as a paper plane.';
    } catch (error) {
      console.error(error);
      if (!isLatest()) return;
      announce(
        error instanceof Unreachable
          ? "This paper plane can't be reached. Check your connection, then reload the page."
          : 'This paper plane is damaged. Its link was probably cut off, so ask for it again.',
      );
    }
    // With the desk already open, there is no button to wait for.
    if (deskIsOpen()) land();
  }

  async function land() {
    if (!waiting) return;
    const { layer, painted } = waiting;
    waiting = null;
    intro.textContent = usual.intro;
    await painted;
    await plane.arrive(layer, () => sound.rustle({ bursts: 14, seconds: 2 }));
    layers.restore(layer, 0);
    // The drawing is saved with the others now, so reloading shouldn't land it once more.
    if (storage.state === 'saved') window.history.replaceState(null, '', window.location.pathname + window.location.search);
    say(
      layer.secret
        ? 'Press Replay to watch it being drawn. There may be more than meets the eye.'
        : 'Press Replay to watch it being drawn.',
    );
  }

  menu.start.addEventListener('click', land);
  window.addEventListener('hashchange', open);
  open();
}
