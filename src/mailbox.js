import { findReply } from './post.js';
import { findNewer } from './update.js';

/*
 * Remembers the planes that were sent from this browser, and looks for replies to them. Nobody
 * has an account, so this is all that connects the two: whoever has the key of a plane can work
 * out where its replies are.
 *
 * Every open tab is a desk of its own, but they share this list. So each only takes the replies to
 * planes it has sent itself. Those of closed tabs go to the desk that is saved.
 */
const STORAGE_KEY = 'sent-planes';
const MAX_PLANES = 10;
const HOUR = 3_600_000;
const MAX_AGE = 30 * 24 * HOUR;
/**
 * The older a plane is, the less often is it worth asking: after a share of its age. When someone
 * opens the desk or comes back to it, that is soon. A desk that is just open asks by itself, and
 * has to be more patient, as the store only answers so many questions a month.
 */
const PATIENCE = 1 / 50;
export const LONG_PATIENCE = 1 / 10;
/** But it's worth asking at least this often. */
const MAX_PAUSE = HOUR;

/** This tab, among those that are open. Each holds a lock with its name until it's closed. */
const DESK = `desk ${crypto.randomUUID()}`;
navigator.locks?.request(DESK, () => new Promise(() => {}));
const openDesks = async () => new Set((await navigator.locks?.query())?.held.map(({ name }) => name));

/**
 * Planes as `{ key, since, checked, seen, desk, saved }`: two times, how many replies have
 * landed, which tab sent it, and whether that was the one that saves its drawings.
 */
function read() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]').filter(({ since }) => Date.now() - since < MAX_AGE);
  } catch {
    // Not every browser allows this. Then replies only come as links.
    return [];
  }
}

function write(planes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(planes.slice(0, MAX_PLANES)));
  } catch {
    // See above.
  }
}

/** Other tabs send planes too, so the list is read again for every change. */
const update = (key, changes) => write(read().map((plane) => (plane.key === key ? { ...plane, ...changes } : plane)));

/** Looks out for replies to a plane from now on. `saved` tells whether this desk saves its drawings. */
export function expectReply(key, saved) {
  write([{ key, since: Date.now(), checked: Date.now(), seen: 0, desk: DESK, saved }, ...read()]);
}

/**
 * Fetches the replies that haven't landed yet, one by one. Each counts as landed when the next one is
 * asked for. One without `strokes` can only be read by a newer version of the app, and is the last.
 */
export async function* replies(saved, patience = PATIENCE) {
  const isDue = ({ since, checked }) => Date.now() - checked >= Math.min((checked - since) * patience, MAX_PAUSE);
  const due = read().filter(isDue);
  if (due.length === 0) return;
  const others = await openDesks();
  const isMine = ({ desk }) => desk === DESK || (saved && !others.has(desk));
  /** Whether a reply was sent from here. It's meant for another tab, and here already. */
  const isOwn = ({ key }) => read().some((plane) => plane.key === key && (plane.desk === DESK || (saved && plane.saved)));

  for (const { key, seen } of due.filter(isMine)) {
    for (let number = seen + 1; ; number++) {
      let reply;
      try {
        reply = await findReply(key, number);
      } catch (error) {
        // The store can't be reached, so all of them have to wait.
        console.error(error);
        update(key, { checked: Date.now() });
        return;
      }
      if (!reply) break;
      if (!reply.strokes && (await findNewer())) {
        yield reply;
        return;
      }
      if (reply.strokes && !isOwn(reply)) yield reply;
      update(key, { seen: number });
    }
    update(key, { checked: Date.now() });
  }
}
