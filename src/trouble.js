import { MissingFile } from './assets.js';

/** Says why the desk can't be shown, and what may help. */
export function explain(error) {
  if (error instanceof MissingFile) {
    return 'Some of the desk could not be downloaded. Check your connection, then reload the page. An ad blocker may also be in the way.';
  }
  // Browsers switch it off without a graphics driver they trust, or after it has crashed.
  if (!document.createElement('canvas').getContext('webgl2')) {
    return 'Your browser can\'t show 3D graphics right now. Close all of its windows and open it again. If that doesn\'t help, switch on graphics acceleration in its settings, under System.';
  }
  return `The desk could not be set up. Please reload the page to try again. (${error.message})`;
}
