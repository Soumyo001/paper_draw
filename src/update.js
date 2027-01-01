import { say } from './message.js';

/*
 * A tab keeps the version of the app that it was opened with, for days if nobody closes it. When
 * that isn't enough for something, like a plane with a newer tool, this lets it catch up: drawings
 * are saved all the time, so loading the page again is all it takes. Otherwise, it's left alone.
 */
const UPDATED_TO = 'updated-to';
const RESUME = 'resume-desk';

/** The addresses of a page's scripts. `rescue.html` adds something to them when it tries again. */
const scriptsOf = (page) => [...page.querySelectorAll('script[type="module"][src]')].map((script) => script.getAttribute('src').split('?')[0]);

/** For tests, which must not lose their page. */
export const browser = { reload: window.location.reload.bind(window.location) };

/** The newer version that is online, by the name of its script, or null. */
export async function findNewer() {
  try {
    const response = await fetch(window.location.pathname, { cache: 'no-store' });
    if (!response.ok) return null;
    const [online] = scriptsOf(new DOMParser().parseFromString(await response.text(), 'text/html'));
    // Extensions may have added scripts of their own to this one.
    return online && !scriptsOf(document).includes(online) ? online : null;
  } catch {
    // Without a connection, this one will do.
    return null;
  }
}

/**
 * Loads the newer version, if there is one. Returns whether that's what was missing. A desk that
 * isn't saved here is left alone, as its drawings would be gone.
 */
export async function catchUp(storage) {
  const newer = await findNewer();
  // Once has to be enough, or it could go on forever.
  if (!newer || sessionStorage.getItem(UPDATED_TO) === newer) return false;
  if (storage.state !== 'saved') {
    say('This needs a newer version of the desk. Export what you want to keep, then reload the page.', 12);
    return true;
  }
  sessionStorage.setItem(UPDATED_TO, newer);
  if (!document.body.classList.contains('in-menu')) sessionStorage.setItem(RESUME, 'true');
  browser.reload();
  return true;
}

/** Whether the page was just loaded again by `catchUp` while the desk was open. */
export function takeResumed() {
  const resumed = sessionStorage.getItem(RESUME) !== null;
  sessionStorage.removeItem(RESUME);
  return resumed;
}

/** Catches up when a part of the app is missing that is only loaded when it's needed: it went away with its version. */
export function watchParts(storage) {
  window.addEventListener('vite:preloadError', () => catchUp(storage));
}
