import { replies } from './mailbox.js';
import { say } from './message.js';
import { isPlane, openPlane, Unreachable } from './post.js';
import { repaintInBackground } from './repaint.js';

const MESSAGE_SECONDS = 7;
const COMING = 'A paper plane is on its way…';
const WATCH = 'Press Replay to watch it being drawn.';

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Lands paper planes: the one in the page's address, now or whenever one is opened, and
 * replies to planes that were sent from here.
 */
export function receivePlane({ menu, layers, replay, plane, sound, storage }) {
  const intro = document.querySelector('#menu > p');
  const usual = { start: menu.start.textContent, intro: intro.textContent };
  let waiting = null;
  /** The end of the landing before the next one. */
  let landed = Promise.resolve();
  let collecting = false;
  let drawing = false;

  const deskIsOpen = () => !document.body.classList.contains('in-menu');

  function announce(text) {
    intro.textContent = text;
    if (deskIsOpen()) say(text, MESSAGE_SECONDS);
  }

  /** Makes a layer of what came with a plane. */
  function unfold({ name, strokes, key }) {
    const layer = layers.create(name);
    Object.assign(layer, { strokes, origin: key });
    if (strokes.some(({ tool }) => tool === 'secret')) layers.addSecret(layer);
    return { layer, painted: repaintInBackground(layer) };
  }

  /** Lets a plane land when the ones before it have, and says something about it. */
  function land({ layer, painted }, text) {
    landed = landed.then(async () => {
      // Large drawings take a few seconds.
      say(COMING, 60);
      await painted;
      await plane.arrive(layer, () => sound.rustle({ bursts: 14, seconds: 2 }));
      layers.restore(layer, 0);
      say(text, MESSAGE_SECONDS);
    });
    return landed;
  }

  async function open() {
    const { hash } = window.location;
    // Another one may be opened while this one is still on its way.
    const isLatest = () => hash === window.location.hash;
    if (!isPlane(hash)) return;
    waiting = null;
    menu.start.textContent = usual.start;
    announce(COMING);
    try {
      const sent = await openPlane(hash);
      if (!isLatest()) return;
      waiting = unfold(sent);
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
    if (deskIsOpen()) landWaiting();
  }

  async function landWaiting() {
    if (!waiting) return;
    const arrival = waiting;
    waiting = null;
    intro.textContent = usual.intro;
    const { secret, origin } = arrival.layer;
    const more = secret ? ' There may be more than meets the eye.' : origin ? ' Then draw on it and send it back.' : '';
    await land(arrival, WATCH + more);
    // The drawing is saved with the others now, so reloading shouldn't land it once more.
    if (storage.state === 'saved') window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  /** "Reply to Layer 1", and "Reply to Layer 1 (2)" for the next one. */
  function nameOf({ name }) {
    const title = `Reply to ${name.replace(/^Reply to | \(\d+\)$/g, '')}`;
    const taken = layers.layers.map((layer) => layer.name);
    let count = 1;
    const numbered = () => (count > 1 ? `${title} (${count})` : title);
    while (taken.includes(numbered())) count++;
    return numbered();
  }

  /** Lets replies land that have arrived since the last time. */
  async function collect() {
    if (collecting) return;
    collecting = true;
    for await (const reply of replies(storage.state === 'saved')) {
      const arrival = unfold({ ...reply, name: nameOf(reply) });
      if (!deskIsOpen()) {
        if (!waiting) {
          menu.start.textContent = 'Let it land';
          intro.textContent = 'Someone drew on your paper plane and sent it back.';
        }
        await new Promise((resolve) => menu.start.addEventListener('click', resolve, { once: true }));
        intro.textContent = usual.intro;
      }
      // It would stop a replay, and take the sheet away from under a pen.
      while (replay.mode || drawing) await pause(300);
      await landed;
      // It may have come as a link too.
      if (layers.layers.some(({ origin }) => origin === reply.key)) continue;
      await land(arrival, `Your plane came back with a reply. ${WATCH}`);
    }
    collecting = false;
  }

  window.addEventListener('pointerdown', () => (drawing = true), { capture: true });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (drawing = false), { capture: true });

  menu.start.addEventListener('click', landWaiting);
  window.addEventListener('hashchange', open);
  // Someone who comes back to this tab isn't in the middle of something.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && collect());
  open().then(collect);
}
