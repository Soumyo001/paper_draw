import { PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { vi } from 'vitest';
import html from '../../draw/index.html?raw';
import intro from '../../src/intro.html?raw';
import '../../src/style.css';
import { uvToPoint } from '../../src/paper.js';
import { nextFrame, setReducedMotion, uv } from '../unit/helpers.js';

export const $ = (selector) => document.querySelector(selector);

/** The objects `main.js` creates, by the name of their class: `app.Toolbox`, `app.LayerStack`, ... */
export const app = {};

/** Everything the app creates announces events, so that is where it can be caught. */
function catchObjects() {
  const { addEventListener } = EventTarget.prototype;
  vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation(function (...args) {
    if (this && !(this instanceof Node)) app[this.constructor.name] ??= this;
    return addEventListener.apply(this, args);
  });
}

const deleteDrawings = () =>
  new Promise((resolve) => {
    const request = indexedDB.deleteDatabase('paper-draw');
    request.onsuccess = request.onerror = resolve;
  });

/** Puts the page of the app into the test page. */
export function loadPage() {
  const page = new DOMParser().parseFromString(html.replace('<!-- intro -->', intro), 'text/html');
  document.body.replaceChildren(...page.body.childNodes);
}

/** Starts the app with an empty desk, unless `prepare` puts something on it. This works once per test file, as in a browser tab. */
export async function startApp({ reducedMotion = true, hash = '', inMenu = false, prepare = () => {} } = {}) {
  localStorage.clear();
  sessionStorage.clear();
  await deleteDrawings();
  await prepare();
  window.history.replaceState(null, '', `#${hash}`);
  loadPage();
  setReducedMotion(reducedMotion);
  // Browsers only know pointers that really exist, unlike the ones in tests.
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  catchObjects();
  const { update } = OrbitControls.prototype;
  vi.spyOn(OrbitControls.prototype, 'update').mockImplementation(function (...args) {
    app.controls = this;
    return update.apply(this, args);
  });
  await import('../../src/main.js');
  vi.restoreAllMocks();
  if (inMenu) return;
  $('#start').click();
  // The camera looks at the desk from the next frame on.
  await nextFrame();
  await nextFrame();
}

/** Where a point of the scene is on the screen, seen from the seat at the desk. */
export function onScreen(point) {
  const camera = new PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, 5, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const { x, y } = new Vector3(...point).project(camera);
  return { clientX: ((x + 1) / 2) * window.innerWidth, clientY: ((1 - y) / 2) * window.innerHeight };
}
/** Where a place on the paper, from (0, 0) to (1, 1), is on the screen. */
export const onPaper = (x, y) => onScreen(uvToPoint(uv(x, y)).toArray());
export const BESIDE_PAPER = onScreen([6, 0, -1]);
export const BIN = onScreen([-6.35, 0, 2.2]);
/** Its front, as photos lie on top. */
export const CHEST = onScreen([-3.52, 0.2, 5.33]);
export const ERASER_TRAY = onScreen([-6, 0, -3]);

let clock = 1000;
/** Sends a pointer event to the canvas, 16 ms after the one before unless told otherwise. */
export function point(type, place, { after = 16, coalesced, ...options } = {}) {
  const event = new PointerEvent(`pointer${type}`, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    ...place,
    ...options,
  });
  clock += after;
  Object.defineProperty(event, 'timeStamp', { value: clock });
  if (coalesced !== undefined) event.getCoalescedEvents = coalesced;
  $('#stage').dispatchEvent(event);
}

/** Drags the pointer through places on the paper. */
export function drag(places, options) {
  const path = places.map(([x, y]) => onPaper(x, y));
  point('down', path[0], options);
  for (const place of path.slice(1)) point('move', place, { buttons: 1, ...options });
  point('up', path.at(-1), options);
}

export const line = (y = 0.5, steps = 8) => Array.from({ length: steps + 1 }, (_, i) => [0.2 + (0.6 * i) / steps, y]);
export const click = (place, options) => {
  point('down', place, options);
  point('up', place, options);
};
export const take = (name) => app.Toolbox.active?.name !== name && app.Toolbox.take(app.Toolbox.toolNamed(name));

/** Gives every test an empty layer, empty hands and the usual view. */
export function cleanUp() {
  app.Replay.stop();
  app.Flipbook.pause();
  app.Drawer.toggle(false);
  app.Toolbox.putAway();
  for (const { name } of app.Toolbox.under) app.Toolbox.take(app.Toolbox.toolNamed(name));
  app.Toolbox.putAway();
  app.LayerStack.add();
  while (app.LayerStack.layers.length > 1) app.LayerStack.layers.shift();
  app.LayerStack.select(app.LayerStack.active);
  app.controls.enableDamping = false;
  app.controls.update();
  app.controls.target.set(0, 0, 0);
  app.controls.object.position.set(0, 5, 10);
  app.controls.update();
  app.controls.object.updateMatrixWorld();
}
