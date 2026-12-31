import { expect, test } from 'vitest';
import { setupMenu } from '../../src/menu.js';
import { $, loadPage } from './start.js';

const stage = { showMenu() {}, showDesk() {} };
/** Loads the page as far as the menu goes. Returns whether the desk is open. */
function load(hash = '') {
  window.history.replaceState(null, '', `#${hash}`);
  loadPage();
  setupMenu(stage);
  return $('#menu').hidden;
}

test('a desk that was open still is after reloading the page', () => {
  sessionStorage.clear();
  expect(load()).toBe(false);
  $('#start').click();
  expect(load()).toBe(true);
  // A plane is announced first.
  expect(load('plane=1.abc')).toBe(false);
  // The desk was open when it came, and only had to catch up with a newer version for it.
  sessionStorage.setItem('resume-desk', 'true');
  expect(load('plane=1.abc')).toBe(true);
  expect(load('plane=1.abc')).toBe(false);
  $('#start').click();
  $('#open-menu').click();
  expect(load()).toBe(false);
});
