import { forgetLetter, keepLetter, readLetters, watchLetters } from './mailbox.js';
import { say } from './message.js';
import { openLetter, readLetter, Sealed, Unreachable } from './post.js';
import { catchUp } from './update.js';

const MESSAGE_SECONDS = 8;
/** How often an open desk looks at the clock. This asks nobody. */
const CLOCK_MILLISECONDS = 15_000;

/** When a letter opens, as people read it. */
export const momentOf = (opens) => new Date(opens * 1000).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
/** Whether a letter may be opened, by this computer's clock. The store decides in the end. */
export const isDue = ({ opens }) => opens * 1000 <= Date.now();

/**
 * Keeps the letters that came to this browser on the desk, and opens them when it's time. `unfold` makes a
 * layer of what was in one, and `inTurn` waits until whatever else arrives has landed.
 */
export function receiveLetters({ rack, layers, replay, sound, storage, unfold, inTurn }) {
  const button = document.querySelector('#open-letter');
  /** Those this tab has opened. They're still there for others if the drawings of this one aren't saved. */
  const opened = new Set();
  const announced = new Set();
  let opening = false;

  function render() {
    const [next] = rack.letters;
    button.hidden = !next;
    button.disabled = opening;
    if (next) button.textContent = isDue(next) ? 'Open your letter' : 'Your sealed letter';
  }

  /** Shows the letters that all tabs share, and only those. */
  function sync() {
    const kept = readLetters();
    for (const letter of rack.letters) if (!kept.includes(letter.hash)) rack.remove(letter);
    const shown = rack.letters.map(({ hash }) => hash);
    for (const hash of kept) {
      const letter = !shown.includes(hash) && !opened.has(hash) && readLetter(hash);
      if (letter) rack.add(letter);
    }
    checkClock();
  }

  /** Says so when a letter may be opened. */
  function checkClock() {
    render();
    if (document.body.classList.contains('in-menu')) return;
    const due = rack.letters.filter((letter) => isDue(letter) && !announced.has(letter.hash)).map(({ hash }) => hash);
    if (due.length === 0 || opening) return;
    for (const hash of due) announced.add(hash);
    rack.nudge(due);
    say('The letter behind the ink may be opened now. Click it to break the seal.', MESSAGE_SECONDS);
  }

  const sayWhen = ({ opens }) => say(`This letter stays sealed until ${momentOf(opens)}.`, MESSAGE_SECONDS);

  async function open(letter) {
    if (opening) return;
    opening = true;
    replay.stop();
    render();
    try {
      const { layer, painted } = unfold(await openLetter(letter));
      await inTurn(async () => {
        await painted;
        await rack.open(letter, layer, {
          onBreak: () => sound.crack(),
          onUnfold: () => sound.rustle({ bursts: 12, seconds: 1.8 }),
        });
        layers.restore(layer, 0);
      });
      opened.add(letter.hash);
      if (storage.state === 'saved') forgetLetter(letter.hash);
      say('It was sealed for you until now. Press Replay to watch it being drawn.', MESSAGE_SECONDS);
    } catch (error) {
      if (error instanceof Sealed) return sayWhen(letter);
      console.error(error);
      if (error instanceof Unreachable) return say("This letter can't be opened without a connection. Try again in a moment.", MESSAGE_SECONDS);
      // It may have been drawn with something that this version doesn't know yet.
      if (await catchUp(storage)) return;
      forgetLetter(letter.hash);
      rack.remove(letter);
      say('This letter is damaged. Open its link again, or ask for another one.', MESSAGE_SECONDS);
    } finally {
      opening = false;
      render();
    }
  }

  /** A letter that was clicked. Before its time, the store needn't be asked. */
  const touch = (letter) => (isDue(letter) ? open(letter) : sayWhen(letter));

  /** Lays the letter from the page's address on the desk, and opens it if it's time. */
  async function take(letter) {
    keepLetter(letter.hash);
    opened.delete(letter.hash);
    announced.add(letter.hash);
    const due = isDue(letter);
    if (!rack.letters.some(({ hash }) => hash === letter.hash)) {
      sound.rustle({ bursts: 5, seconds: 0.6 });
      await inTurn(() => rack.add(letter, { comes: true, stays: due }));
    }
    render();
    if (due) return open(letter);
    say(`This letter stays sealed until ${momentOf(letter.opens)}. It waits for you here, behind the ink.`, 12);
    // Later, it can be announced.
    announced.delete(letter.hash);
  }

  rack.onClick = touch;
  button.addEventListener('click', () => touch(rack.letters[0]));
  watchLetters(sync);
  document.querySelector('#start').addEventListener('click', checkClock);
  setInterval(checkClock, CLOCK_MILLISECONDS);
  sync();
  return { take };
}

/** What the label of a letter says. */
export const describeLetter = (letter) =>
  isDue(letter) ? 'Letter: click to break its seal' : `Letter: sealed until ${momentOf(letter.opens)}`;
