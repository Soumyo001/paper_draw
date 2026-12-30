import { findReply } from './post.js';

/*
 * Remembers the planes that were sent from this browser, and looks for replies to them. Nobody
 * has an account, so this is all that connects the two: whoever has the key of a plane can work
 * out where its replies are.
 */
const STORAGE_KEY = 'sent-planes';
const MAX_PLANES = 10;
const HOUR = 3_600_000;
const MAX_AGE = 30 * 24 * HOUR;
/** The older a plane is, the less often is it worth asking: after a share of its age, */
const PATIENCE = 1 / 50;
/** but at least this often. */
const MAX_PAUSE = HOUR;

/** Planes as `{ key, since, checked, seen }`: two times, and how many replies have landed. */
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

/** Looks out for replies to a plane from now on. */
export function expectReply(key) {
  write([{ key, since: Date.now(), checked: Date.now(), seen: 0 }, ...read()]);
}

/** Fetches the replies that haven't landed yet, one by one. Each counts as landed when the next one is asked for. */
export async function* replies() {
  const isDue = ({ since, checked }) => Date.now() - checked >= Math.min((checked - since) * PATIENCE, MAX_PAUSE);
  for (const { key, seen } of read().filter(isDue)) {
    for (let number = seen + 1; ; number++) {
      let reply;
      try {
        reply = await findReply(key, number);
      } catch (error) {
        // The store can't be reached, so all of them have to wait.
        console.error(error);
        return;
      }
      if (!reply) break;
      if (reply.strokes) yield reply;
      update(key, { seen: number });
    }
    update(key, { checked: Date.now() });
  }
}
