import { isDue, momentOf, receiveLetters } from './letters.js';
import { LONG_PATIENCE, readLetters, replies } from './mailbox.js';
import { say } from './message.js';
import { isLetter, isPlane, openPlane, readLetter, Unreachable } from './post.js';
import { repaintInBackground } from './repaint.js';
import { usesSecret } from './scrap.js';
import { catchUp } from './update.js';

const MESSAGE_SECONDS = 7;
/** How often an open desk considers asking for replies, and how long a hand rests before one lands. */
const LOOK_OUT_MILLISECONDS = 15_000;
const REST_MILLISECONDS = 2000;
const COMING = 'A paper plane is on its way…';
const WATCH = 'Press Replay to watch it being drawn.';

const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Lands paper planes: the one in the page's address, now or whenever one is opened, and
 * replies to planes that were sent from here. Letters go to the desk; see `letters.js`.
 */
export function receivePlane({ menu, layers, replay, plane, rack, sound, storage }) {
  const intro = document.querySelector('#menu > p');
  const usual = { start: menu.start.textContent, intro: intro.textContent };
  let waiting = null;
  /** The end of the landing before the next one. */
  let landed = Promise.resolve();
  let collecting = false;
  let drawing = false;
  /** When the paper or the desk was last touched. */
  let touched = -Infinity;

  const deskIsOpen = () => !document.body.classList.contains('in-menu');

  function announce(text) {
    intro.textContent = text;
    if (deskIsOpen()) say(text, MESSAGE_SECONDS);
  }

  /** Makes a layer of what came with a plane. */
  function unfold({ name, strokes, key }) {
    const layer = layers.create(name);
    Object.assign(layer, { strokes, origin: key });
    if (strokes.some(({ tool }) => usesSecret(tool))) layers.addSecret(layer);
    return { layer, painted: repaintInBackground(layer) };
  }

  /** Does something when what came before has landed. */
  function inTurn(action) {
    const done = landed.then(action);
    landed = done.catch(() => {});
    return done;
  }
  const letters = receiveLetters({ rack, layers, replay, sound, storage, unfold, inTurn });

  /** Lets a plane land, and says something about it. */
  function land({ layer, painted }, text) {
    return inTurn(async () => {
      // Large drawings take a few seconds.
      say(COMING, 60);
      await painted;
      await plane.arrive(layer, () => sound.rustle({ bursts: 14, seconds: 2 }));
      layers.restore(layer, 0);
      say(text, MESSAGE_SECONDS);
    });
  }

  /** A letter needn't be fetched to be laid on the desk. */
  function announceLetter(letter) {
    if (!letter) return announce('This letter is damaged. Its link was probably cut off, so ask for it again.');
    waiting = { letter };
    const due = isDue(letter);
    menu.start.textContent = due ? 'Break the seal' : 'Take the letter';
    intro.textContent = due ? 'Someone sent you a sealed letter. It may be opened now.' : `Someone sent you a sealed letter. It opens on ${momentOf(letter.opens)}.`;
  }

  async function open() {
    const { hash } = window.location;
    // Another one may be opened while this one is still on its way.
    const isLatest = () => hash === window.location.hash;
    if (!isPlane(hash)) return;
    waiting = null;
    menu.start.textContent = usual.start;
    if (isLetter(hash)) {
      announceLetter(readLetter(hash));
      if (deskIsOpen()) landWaiting();
      return;
    }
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
      // It may have been drawn with something that this version doesn't know yet.
      if (!(error instanceof Unreachable) && (await catchUp(storage))) return;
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
    menu.start.textContent = 'Continue drawing';
    if (arrival.letter) {
      const taken = letters.take(arrival.letter);
      if (readLetters().includes(arrival.letter.hash)) clearAddress();
      return taken;
    }
    const { secret, origin } = arrival.layer;
    const more = secret ? ' There may be more than meets the eye.' : origin ? ' Then draw on it and send it back.' : '';
    await land(arrival, WATCH + more);
    // The drawing is saved with the others now, so reloading shouldn't land it once more.
    if (storage.state === 'saved') clearAddress();
  }

  const clearAddress = () => window.history.replaceState(null, '', window.location.pathname + window.location.search);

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
  async function collect(patience) {
    if (collecting) return;
    collecting = true;
    // It would stop a replay, and take the sheet away from under a pen, also between two strokes.
    const isBusy = () => replay.mode || plane.busy || rack.busy || drawing || performance.now() - touched < REST_MILLISECONDS;
    const rest = async () => {
      while (isBusy()) await pause(300);
    };
    for await (const reply of replies(storage.state === 'saved', patience)) {
      // It's still there for the newer version.
      if (!reply.strokes) {
        await rest();
        await catchUp(storage);
        break;
      }
      const arrival = unfold({ ...reply, name: nameOf(reply) });
      if (!deskIsOpen()) {
        if (!waiting) {
          menu.start.textContent = 'Let it land';
          intro.textContent = 'Someone drew on your paper plane and sent it back.';
        }
        await new Promise((resolve) => menu.start.addEventListener('click', resolve, { once: true }));
        intro.textContent = usual.intro;
      }
      await rest();
      await landed;
      // It may have come as a link too.
      if (layers.layers.some(({ origin }) => origin === reply.key)) continue;
      await land(arrival, `Your plane came back with a reply. ${WATCH}`);
    }
    collecting = false;
  }

  const touch = (down) => (event) => {
    drawing = down;
    if (event.target.id === 'stage') touched = performance.now();
  };
  window.addEventListener('pointerdown', touch(true), { capture: true });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, touch(false), { capture: true });

  menu.start.addEventListener('click', landWaiting);
  window.addEventListener('hashchange', open);
  const isVisible = () => document.visibilityState === 'visible';
  // Someone comes back to this tab, or to this window from another one beside it.
  document.addEventListener('visibilitychange', () => isVisible() && collect());
  window.addEventListener('focus', () => collect());
  // The reply may come from another computer, while this desk stays open all the time.
  setInterval(() => isVisible() && collect(LONG_PATIENCE), LOOK_OUT_MILLISECONDS);
  open().then(() => collect());
}
