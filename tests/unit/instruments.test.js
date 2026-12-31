import { Vector3 } from 'three';
import { afterEach, describe, expect, test } from 'vitest';
import { Compass } from '../../src/compass.js';
import { CM, Instruments } from '../../src/instruments.js';
import { Ruler } from '../../src/ruler.js';
import { countEvents, setReducedMotion, speedUp, waitFor } from './helpers.js';
import { rayAt } from './scene.js';

afterEach(() => speedUp(1));

const at = (x, z) => new Vector3(x, 0, z);
/** Both, lying on the paper at once. */
function layOut(...names) {
  setReducedMotion(true);
  const [ruler, compass] = [new Ruler(), new Compass()];
  const instruments = new Instruments(ruler, compass);
  for (const name of names) instruments.toggle(name);
  instruments.group.updateMatrixWorld(true);
  const grab = (x, z, draws = false) => instruments.grab(rayAt(x, z), draws, at(x, z));
  return { instruments, ruler, compass, grab };
}
const spread = (values) => Math.max(...values) - Math.min(...values);

test('a click lays them on the paper, and they glide back', async () => {
  setReducedMotion(false);
  const ruler = new Ruler();
  const instruments = new Instruments(ruler, new Compass());
  speedUp(5);
  instruments.group.updateMatrixWorld(true);
  const changes = countEvents(instruments, 'change');
  expect(instruments.moved()).toBe(true);
  expect(instruments.moved()).toBe(false);
  expect(instruments.handleClick(rayAt(-4, 0))).toBe(false);
  const { home } = ruler;
  expect(instruments.handleClick(rayAt(home.x, home.z))).toBe(true);
  expect(instruments.isOut('ruler')).toBe(true);
  await waitFor(() => expect(ruler.mesh.position.z).toBeCloseTo(ruler.start.z));
  expect(instruments.moved()).toBe(true);
  // There it's dragged instead.
  instruments.group.updateMatrixWorld(true);
  expect(instruments.handleClick(rayAt(ruler.start.x, ruler.start.z))).toBe(false);
  instruments.putAway();
  expect(instruments.isOut('ruler')).toBe(false);
  await waitFor(() => expect(ruler.mesh.position.z).toBeCloseTo(home.z));
  expect(changes).toHaveBeenCalledTimes(2);
});

test('labels say what can be done', () => {
  const { instruments, ruler } = layOut();
  const [{ isHit, text }] = instruments.things;
  expect(isHit(rayAt(ruler.home.x, ruler.home.z))).toBe(true);
  expect(isHit(rayAt(-4, 0))).toBe(false);
  expect(text()).toContain('lay it on the paper');
  instruments.toggle('ruler');
  expect(text()).toContain('Draw along its edge');
});

describe('the ruler', () => {
  const { x, z } = new Ruler().start;

  test('can be moved, but not off the paper', () => {
    const { instruments, ruler, grab } = layOut('ruler');
    expect(grab(-4, -3)).toBe(false);
    expect(instruments.isHeld).toBe(false);
    expect(grab(x + 1, z)).toBe(true);
    expect(instruments.isHeld).toBe(true);
    instruments.drag(at(x + 2, z - 1));
    expect([ruler.state.x, ruler.state.z]).toEqual([x + 1, z - 1]);
    expect(instruments.reading).toBeNull();
    instruments.drag(at(50, 50));
    expect([ruler.state.x, ruler.state.z]).toEqual([5, 3.5]);
    instruments.drop(false);
    expect(instruments.isOut('ruler')).toBe(true);
    expect(instruments.reading).toBeUndefined();
  });

  test('is put away with a click', () => {
    const { instruments, grab } = layOut('ruler');
    grab(x, z);
    instruments.drop(true);
    expect(instruments.isOut('ruler')).toBe(false);
  });

  test('turns at its ends, and rests at round angles', () => {
    const { instruments, ruler, grab } = layOut('ruler');
    grab(x + 3, z);
    const turn = (degrees) => {
      const angle = (-degrees * Math.PI) / 180;
      instruments.drag(at(x + Math.cos(angle) * 3, z + Math.sin(angle) * 3));
      return instruments.reading;
    };
    expect(turn(20)).toBe('20°');
    expect(turn(44)).toBe('45°');
    expect(ruler.state.angle).toBeCloseTo(-Math.PI / 4);
    expect(turn(-10)).toBe('170°');
    expect(ruler.state.x).toBe(x);
  });

  test.each([-1, 1])('leads strokes along its edges, as far away as the tool reaches (%i)', (side) => {
    const { instruments, ruler } = layOut('ruler');
    ruler.state.angle = 0.4;
    ruler.pose();
    const edge = 1.5 * CM;
    const [cos, sin] = [Math.cos(0.4), Math.sin(0.4)];
    const place = (along, across) => at(x + along * cos - across * sin, z + along * sin + across * cos);
    const guide = instruments.guideAt(place(-2, side * (edge + 0.2)), 0.1);
    const path = [guide.project(place(-2, 1)), ...guide.follow(place(0, side * 3)), ...guide.follow(place(1, -1))];
    const across = path.map((point) => (point.z - z) * cos - (point.x - x) * sin);
    for (const value of across) expect(value).toBeCloseTo(side * (edge + 0.1));
    expect(guide.reading).toBe(`${(3 / CM).toFixed(1)} cm`);
    // It ends where the ruler ends.
    const [end] = guide.follow(place(9, 0));
    expect(end.distanceTo(at(x, z))).toBeLessThan(10.8 * CM);
  });

  test('has edges for drawing and a middle to take it at, with nothing in between', () => {
    const { instruments, grab } = layOut('ruler');
    let taken = 0;
    for (let across = -0.5; across <= 0.5; across += 0.01) {
      const grabbed = grab(x, z + across, true);
      expect(grabbed).not.toBe(instruments.guideAt(at(x, z + across), 0) !== null);
      if (grabbed) taken++;
      // With empty hands, it can be taken anywhere.
      expect(grab(x, z + across)).toBe(true);
    }
    expect(taken).toBeGreaterThan(40);
    expect(instruments.guideAt(at(x, z + 1.2), 0)).toBeNull();
    expect(instruments.guideAt(at(x + 4, z + 0.6), 0)).toBeNull();
  });
});

describe('the compass', () => {
  test('leads strokes round its needle, and its leg goes along', () => {
    const { instruments, compass } = layOut('compass');
    const { x, z, radius } = compass.state;
    const on = (angle, distance = radius) => at(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance);
    expect(instruments.guideAt(on(1, radius + 0.5))).toBeNull();
    const guide = instruments.guideAt(on(3, radius + 0.2));
    // Over the angle where numbers start again, the short way round.
    const path = [guide.project(on(3, 1)), ...guide.follow(on(-3, 4)), ...guide.follow(on(-2.5))];
    const distances = path.map((point) => point.distanceTo(at(x, z)));
    expect(spread([...distances, radius])).toBeLessThan(1e-6);
    const steps = path.slice(1).map((point, i) => point.distanceTo(path[i]));
    expect(Math.max(...steps)).toBeLessThan(0.05 * radius);
    expect(steps.reduce((sum, step) => sum + step)).toBeCloseTo((2 * Math.PI - 5.5) * radius, 1);
    expect(compass.state.angle).toBeCloseTo(-2.5);
    expect(guide.reading).toBe('Radius 5.0 cm');
  });

  /** Where its parts are, seen from above. */
  const foot = ({ state: { x, z, angle, radius } }, share) => [x + Math.cos(angle) * radius * share, z + Math.sin(angle) * radius * share];

  test('opens at its leg, in whole millimetres', () => {
    const { instruments, compass, grab } = layOut('compass');
    const { x, z } = compass.state;
    expect(grab(...foot(compass, 0.8))).toBe(true);
    instruments.drag(at(x + 0.8 * 5 * CM + 1, z));
    const { radius, angle } = compass.state;
    expect(angle).toBeCloseTo(0);
    expect(Math.round((radius / CM) * 10)).toBeCloseTo((radius / CM) * 10);
    expect(radius).toBeCloseTo(5 * CM + 1, 1);
    expect(instruments.reading).toBe(`Radius ${(radius / CM).toFixed(1)} cm`);
    instruments.drag(at(x + 20, z));
    expect(compass.state.radius).toBeCloseTo(12 * CM);
    instruments.drag(at(x + 0.01, z));
    expect(compass.state.radius).toBeCloseTo(CM);
  });

  test('moves with its needle, and keeps its radius', () => {
    const { instruments, compass, grab } = layOut('compass');
    const { x, z, radius } = compass.state;
    const place = foot(compass, 0.2);
    expect(grab(...place)).toBe(true);
    instruments.drag(at(place[0] + 1, place[1] + 0.5));
    expect([compass.state.x, compass.state.z]).toEqual([expect.closeTo(x + 1), expect.closeTo(z + 0.5)]);
    expect(compass.state.radius).toBe(radius);
    expect(instruments.reading).toBeNull();
  });

  test('leaves its foot to a pen', () => {
    const { compass, grab } = layOut('compass');
    expect(grab(...foot(compass, 0.99))).toBe(true);
    expect(grab(...foot(compass, 0.99), true)).toBe(false);
    expect(grab(...foot(compass, 0.7), true)).toBe(true);
    expect(grab(...foot(compass, 3))).toBe(false);
  });
});

test('the nearest one leads a stroke', () => {
  const { instruments, ruler, compass } = layOut('ruler', 'compass');
  // The circle ends just above the ruler.
  const { x, z, radius } = compass.state;
  const bottom = z + radius;
  ruler.state.z = bottom + 0.2 + 1.5 * CM;
  expect(instruments.guideAt(at(x, bottom + 0.02), 0).reading).toContain('Radius');
  expect(instruments.guideAt(at(x, bottom + 0.18), 0).reading).toBe('0.0 cm');
});
