import { expect, test, vi } from 'vitest';
import html from '../../draw/index.html?raw';
import { $, loadPage } from './start.js';

test('the page says so if the scene cannot be shown', async () => {
  loadPage();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  await import('../../src/main.js');
  expect($('#curtain').textContent).toContain('could not be loaded');
  expect($('#curtain').classList).not.toContain('open');
});

test('the page says so if the app itself cannot be loaded', () => {
  const [, script] = html.match(/<script>([\s\S]*?)<\/script>/);
  new Function(script)();
  const fail = (src) => {
    loadPage();
    const element = Object.assign(document.createElement('script'), { type: 'text/plain', src });
    document.body.append(element);
    element.dispatchEvent(new Event('error'));
    return $('#curtain').textContent;
  };
  expect(fail('https://example.com/extension.js')).toBe('Loading…');
  expect(fail('/assets/gone.js')).toContain('could not be loaded');
});
