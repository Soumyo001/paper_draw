import { expect, test } from 'vitest';
import { loadAssets } from '../../src/assets.js';
import { FloatingTitle } from '../../src/title.js';

const title = new FloatingTitle((await loadAssets()).font);

/** How far the top of the letters is shifted, which shows the lean. */
function lean() {
  title.mesh.geometry.computeBoundingBox();
  return title.mesh.geometry.boundingBox.max.y;
}
const press = (key, target = window) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

test('the arrow keys tilt the title', () => {
  const before = lean();
  press('ArrowRight');
  const after = lean();
  expect(after).toBeGreaterThan(before);
  press('ArrowLeft');
  expect(lean()).toBeCloseTo(before);
  press('a');
  expect(lean()).toBeCloseTo(before);
});

test('the arrow keys do something else in fields', () => {
  const input = document.body.appendChild(document.createElement('input'));
  const before = lean();
  press('ArrowRight', input);
  expect(lean()).toBe(before);
  press('ArrowRight', document.body);
  expect(lean()).toBeGreaterThan(before);
  input.remove();
});

test('the title floats', () => {
  title.update(0);
  const before = title.mesh.position.clone();
  title.update(2);
  expect(title.mesh.position.distanceTo(before)).toBeGreaterThan(0.1);
});
