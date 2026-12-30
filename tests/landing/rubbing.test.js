import { beforeAll, describe, expect, test } from 'vitest';
import { wait, waitFor } from '../unit/helpers.js';
import { $, inked, openPage, setMotion } from './start.js';

const sheet = () => $('#rubbing .sheet');
const paper = () => $('#rubbing canvas');
const pencil = () => $('#rubbing .pencil').style;
const choose = (name) => $(`[data-thing="${name}"]`).click();
const shaded = () => inked(paper());

/** A pointer event at a place on the sheet, from 0 to 1. */
function point(type, x = 0, y = 0, options = {}) {
  const event = new PointerEvent(`pointer${type}`, { bubbles: type !== 'leave', isPrimary: true, ...options });
  Object.defineProperties(event, {
    offsetX: { value: x * sheet().offsetWidth },
    offsetY: { value: y * sheet().offsetHeight },
  });
  sheet().dispatchEvent(event);
}

beforeAll(() => openPage({ animate: true }));

describe('the sheet with something underneath', () => {
  test('is only shaded once someone can see it, and leaves some to do', async () => {
    await wait(200);
    expect(shaded()).toBe(0);
    sheet().scrollIntoView({ block: 'center' });
    await waitFor(() => expect(shaded()).toBeGreaterThan(0));
    // Another thing starts on a clean sheet, while the pencil goes on.
    const before = shaded();
    await waitFor(() => expect(shaded()).toBeGreaterThan(before * 3));
    const much = shaded();
    choose('coin');
    expect(shaded()).toBeLessThan(much);
    expect($('[data-thing="coin"]').ariaPressed).toBe('true');
    expect($('[data-thing="butterfly"]').ariaPressed).toBe('false');
    await waitFor(() => expect(Number.parseFloat(pencil().top)).toBeGreaterThan(52));
    // The lower part is up to the visitor.
    await wait(300);
    const { data } = paper().getContext('2d').getImageData(0, 700, 1400, 280);
    expect(data.every((value) => value === 0)).toBe(true);
  });

  test('is shaded by the visitor, where the pencil is held down', () => {
    choose('shell');
    point('down', 0.3, 0.8);
    const before = shaded();
    point('move', 0.7, 0.8);
    expect(shaded()).toBeGreaterThan(before);
    expect(pencil().left).toBe('70%');
    const after = shaded();
    window.dispatchEvent(new PointerEvent('pointerup'));
    point('move', 0.4, 0.4);
    expect(pencil().left).toBe('40%');
    expect(shaded()).toBe(after);
    point('down', 0.2, 0.2);
    point('leave');
    point('move', 0.6, 0.2);
    expect(shaded()).toBe(after);
  });

  test('ignores other buttons and other fingers', () => {
    const before = shaded();
    point('down', 0.2, 0.9, { button: 2 });
    point('move', 0.8, 0.9);
    point('down', 0.2, 0.95, { isPrimary: false });
    point('move', 0.8, 0.95, { isPrimary: false });
    expect(shaded()).toBe(before);
  });

  test('shows the pattern of what lies there', () => {
    // The rim of the coin is darker than the paper beside it.
    choose('coin');
    point('down', 0.2, 0.5);
    for (let x = 0.21; x < 0.8; x += 0.01) point('move', x, 0.5);
    window.dispatchEvent(new PointerEvent('pointerup'));
    const darkness = (from) => {
      const { data } = paper().getContext('2d').getImageData(from, 484, 8, 12);
      return data.reduce((sum, value, i) => (i % 4 === 3 ? sum + value : sum), 0);
    };
    const rim = Math.round(700 - ((1.9 * 204.8) / 2) * 0.93);
    expect(darkness(rim - 4)).toBeGreaterThan(darkness(rim - 24) * 1.4);
  });

  test('is shaded at once when less motion is wanted', () => {
    setMotion(false);
    choose('leaf');
    expect(Number.parseFloat(pencil().top)).toBeGreaterThan(50);
    expect(shaded()).toBeGreaterThan(10_000);
  });
});
