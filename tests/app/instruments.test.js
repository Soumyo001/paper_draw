import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { countEvents, nextFrame, waitFor } from '../unit/helpers.js';
import { $, app, cleanUp, click, onScreen, point, startApp, take } from './start.js';

beforeAll(() => startApp());
beforeEach(async () => {
  cleanUp();
  app.Instruments.putAway();
  // What can be clicked is known from the next frame on.
  await nextFrame();
  await nextFrame();
});

test('they explain themselves the first time', () => {
  button('ruler').click();
  expect($('#message').textContent).toContain('arrows at its ends');
  button('compass').click();
  expect($('#message').textContent).toContain('draw along the circle');
});

const strokes = () => app.LayerStack.active.strokes;
const spot = (x, z) => onScreen([x, 0, z]);
const button = (name) => $(`[data-instrument="${name}"]`);
const lay = async (name) => {
  button(name).click();
  expect(button(name).ariaPressed).toBe('true');
  await nextFrame();
  await nextFrame();
};
const drag = (places, options) => {
  point('down', places[0], options);
  for (const place of places.slice(1)) point('move', place, { buttons: 1, ...options });
  point('up', places.at(-1), options);
};
/** Everything the marks of a stroke touch, in units of the scene. */
const path = ({ marks }) => marks.flatMap(({ from, to }) => [from, to]).map(({ x, y }) => ({ x: (x - 0.5) * 10, z: (0.5 - y) * 7 }));
const spread = (values) => Math.max(...values) - Math.min(...values);
const touch = { pointerType: 'touch' };

describe('the ruler', () => {
  /** Beside its lower edge, with a hand that isn't steady. */
  const wobbly = [spot(-2, 2.2), spot(-1, 2.5), spot(0, 2), spot(1.5, 2.4)];

  test('makes strokes straight, whatever draws, and only if they start beside it', async () => {
    await lay('ruler');
    for (const name of ['red', 'brush', 'eraser']) {
      take(name);
      drag(wobbly);
      const places = path(strokes().at(-1));
      expect(spread(places.map(({ z }) => z))).toBeLessThan(0.001);
      expect(spread(places.map(({ x }) => x))).toBeCloseTo(3.5, 1);
    }
    // The broader the tool, the further away it stays.
    const [pen, brush] = strokes().map((stroke) => path(stroke)[0].z);
    expect(brush).toBeGreaterThan(pen + 0.1);

    take('red');
    drag([spot(-2, -1), spot(-1, -0.5), spot(0, -1)]);
    expect(spread(path(strokes().at(-1)).map(({ z }) => z))).toBeGreaterThan(0.2);
    app.Instruments.putAway();
    drag(wobbly);
    expect(spread(path(strokes().at(-1)).map(({ z }) => z))).toBeGreaterThan(0.2);
  });

  test('leaves no dots where a hand wobbles sideways', async () => {
    await lay('ruler');
    take('red');
    const places = [];
    for (let i = 0; i <= 20; i++) places.push(spot(-2 + i * 0.15, 2.2), spot(-2 + i * 0.15, 2.45), spot(-2 + i * 0.15 + 0.005, 2.2));
    drag(places);
    const { marks } = strokes()[0];
    const lengths = marks.map(({ from, to }) => (to.x - from.x) * 10);
    expect(Math.min(...lengths)).toBeGreaterThan(0.01);
    // It's as thick all the way, apart from its beginning.
    expect(spread(marks.slice(marks.length / 3).map(({ speed }) => speed))).toBeLessThan(1.5);
  });

  test('shows its length while something is drawn along it, and its angle when it is turned', async () => {
    await lay('ruler');
    take('red');
    const label = $('#hint');
    point('down', spot(-2, 2.2));
    point('move', spot(0, 2.2), { buttons: 1 });
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe('5.9 cm');
    point('up', spot(0, 2.2));
    expect(label.hidden).toBe(true);

    app.Toolbox.putAway();
    point('down', spot(3, 1.6));
    point('move', spot(2.6, 0.1), { buttons: 1 });
    expect(label.textContent).toBe('30°');
    // Another finger has nothing to do with it.
    point('move', spot(3, 3), { buttons: 1, pointerId: 7 });
    expect(label.textContent).toBe('30°');
    point('up', spot(2.6, 0.1));
    expect(strokes()).toHaveLength(1);
  });

  test('can be moved with a pen in hand, and put away with a click', async () => {
    await lay('ruler');
    take('red');
    const hover = vi.spyOn(app.Toolbox.active, 'hover');
    point('move', spot(0, 1.6));
    expect(hover).not.toHaveBeenCalled();
    expect($('#hint').textContent).toContain('Ruler');
    // Beside it, the pen shows where it would draw.
    point('move', spot(0, 2.3));
    expect(hover.mock.lastCall[0].z).toBeLessThan(2.2);
    const before = app.Instruments.group.children[0].position.z;
    drag([spot(0, 1.6), spot(0, 1), spot(0, 0.5)]);
    expect(app.Instruments.group.children[0].position.z).toBeCloseTo(before - 1.1, 1);
    expect(strokes()).toHaveLength(0);
    await nextFrame();
    await nextFrame();
    // The sky is no place for it, and a hand that trembles still clicks.
    drag([spot(0, 0.5), { clientX: 400, clientY: 0 }]);
    expect(app.Instruments.group.children[0].position.z).toBeCloseTo(before - 1.1, 1);
    const { clientX, clientY } = spot(0, 0.5);
    drag([{ clientX, clientY }, { clientX: clientX + 2, clientY }]);
    expect(button('ruler').ariaPressed).toBe('false');
  });

  test('follows a finger, until a second one comes', async () => {
    await lay('ruler');
    const { position } = app.Instruments.group.children[0];
    point('down', spot(0, 1.6), touch);
    point('move', spot(1, 1.6), touch);
    expect(position.x).toBeCloseTo(1, 1);
    point('down', spot(2, 1), { ...touch, isPrimary: false, pointerId: 2 });
    point('move', spot(3, 1.6), touch);
    expect(position.x).toBeCloseTo(1, 1);
    expect(app.controls.touches.ONE).toBeNull();
    point('up', spot(3, 1.6), touch);
    point('down', spot(1, 1.6), touch);
    point('cancel', spot(1, 1.6), touch);
    expect(button('ruler').ariaPressed).toBe('true');
  });

  test('is not for the lamp, which leaves nothing', async () => {
    await lay('ruler');
    take('lamp');
    drag(wobbly);
    expect(strokes()).toHaveLength(0);
  });
});

describe('the compass', () => {
  const RADIUS = 50 / 29.7;
  const ring = (angle, radius = RADIUS, z = -0.8) => spot(Math.cos(angle) * radius, z + Math.sin(angle) * radius);

  test('draws a circle, which can be undone in one step', async () => {
    await lay('compass');
    take('blue');
    drag(Array.from({ length: 20 }, (_, i) => ring(1.2 + i * 0.35, RADIUS + Math.sin(i) * 0.3)));
    const places = path(strokes()[0]);
    const distances = places.map(({ x, z }) => Math.hypot(x, z + 0.8));
    expect(spread([...distances, RADIUS])).toBeLessThan(0.001);
    expect(spread(places.map(({ x }) => x))).toBeCloseTo(RADIUS * 2, 1);
    app.History.undo();
    expect(strokes()).toHaveLength(0);
  });

  test('goes on beside the paper, but leaves nothing there', async () => {
    await lay('compass');
    // To the upper edge of the sheet.
    drag([spot(0, -1), spot(0, -2), spot(0, -3.2)]);
    expect(app.Instruments.group.children[1].position.z).toBeCloseTo(-3, 1);
    await nextFrame();
    take('blue');
    drag(Array.from({ length: 12 }, (_, i) => ring(1.2 + i * 0.5, RADIUS, -3)));
    const places = path(strokes()[0]);
    const top = Math.min(...places.map(({ z }) => z));
    expect(top).toBeGreaterThanOrEqual(-3.5);
    expect(top).toBeLessThan(-3.4);
    // It comes back on the other side.
    expect(Math.min(...places.map(({ x }) => x))).toBeLessThan(-1);
    expect(Math.max(...places.map(({ x }) => x))).toBeGreaterThan(1);
  });

  test('is out of the way for a replay', async () => {
    await lay('compass');
    take('blue');
    drag([ring(1.2), ring(1.5), ring(2)]);
    const stopped = countEvents(app.Instruments, 'change');
    app.Replay.start();
    expect(stopped).toHaveBeenCalledOnce();
    expect(button('compass').ariaPressed).toBe('false');
    button('compass').click();
    expect(app.Replay.mode).toBeNull();
  });

  test('is laid down with a click on the desk, also with a finger', async () => {
    const { x, z } = { x: 0.8, z: 5.2 };
    click(onScreen([x, 0.1, z]), touch);
    await waitFor(() => expect(button('compass').ariaPressed).toBe('true'));
  });
});
