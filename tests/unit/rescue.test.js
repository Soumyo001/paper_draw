import { beforeEach, expect, test, vi } from 'vitest';
import rescue from '../../src/rescue.html?raw';
import { waitFor } from './helpers.js';

const [, script] = rescue.match(/<script>([^]*)<\/script>/);
let page;
let reload;
let onError;
let onLoad;

/** Runs the script as a page that is being opened would. */
function open(readyState = 'complete') {
  const listeners = {};
  reload = vi.fn();
  const { origin } = window.location;
  const document = {
    documentElement: page,
    body: page,
    readyState,
    createElement: (name) => window.document.createElement(name),
  };
  new Function('addEventListener', 'location', 'document', script)(
    (type, listener) => (listeners[type] = listener),
    { origin, reload },
    document,
  );
  onError = (target) => listeners.error({ target });
  onLoad = () => listeners.load();
  return listeners;
}

/** One of the page's files, without really loading it. */
function add(tag, address) {
  const element = document.createElement(tag);
  if (tag === 'link') element.rel = 'preload';
  else element.type = 'text/plain';
  element[tag === 'link' ? 'href' : 'src'] = address;
  page.append(element);
  if (tag === 'link') Object.defineProperty(element, 'rel', { value: 'stylesheet' });
  return element;
}

beforeEach(() => {
  sessionStorage.clear();
  page = document.createElement('div');
  document.body.replaceChildren(page);
});

test('styles that fail are loaded again, and the page stays hidden until then', async () => {
  open();
  const styles = add('link', '/assets/gone.css');
  onError(styles);
  expect(page.style.visibility).toBe('hidden');
  await waitFor(() => expect(page.querySelector('[data-again]')).not.toBeNull());
  const copy = page.querySelector('link');
  expect(copy.getAttribute('href')).toContain('/assets/gone.css?again');
  copy.dispatchEvent(new Event('load'));
  expect(page.style.visibility).toBe('');
  onLoad();
  expect(reload).not.toHaveBeenCalled();
});

test('after a second failure the page is loaded again, but only once', () => {
  const again = () => Object.assign(add('script', '/assets/gone.js?again'), {}).dataset;
  open();
  again().again = '';
  onError(page.querySelector('script'));
  expect(reload).toHaveBeenCalledOnce();
  onLoad();

  open();
  onError(page.querySelector('script'));
  expect(reload).not.toHaveBeenCalled();
  expect(page.textContent).toContain('could not be loaded');

  // While the page is still being read, there may be nothing to write on yet.
  const listeners = open('loading');
  page.replaceChildren();
  const script = add('script', '/assets/gone.js?again');
  script.dataset.again = '';
  onError(script);
  expect(page.textContent).toBe('');
  listeners.DOMContentLoaded();
  expect(page.textContent).toContain('could not be loaded');
});

test('a page that was loaded completely may be loaded again next time', () => {
  sessionStorage.setItem('reloaded', 'true');
  open();
  onLoad();
  expect(sessionStorage.getItem('reloaded')).toBeNull();
});

test('nothing else is its business', () => {
  open();
  onError(add('script', 'https://example.com/extension.js'));
  onError(window);
  onError(document.createElement('img'));
  expect(page.style.visibility).toBe('');
  expect(page.querySelectorAll('script')).toHaveLength(1);
});
