import { Box3, Raycaster, Vector3 } from 'three';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { Letter, waxNamed, WAXES } from '../../src/letter.js';
import { Rack } from '../../src/rack.js';
import { countEvents, createLayers, setReducedMotion, speedUp, waitFor } from './helpers.js';

const paper = { drawPage: vi.fn() };
const layer = createLayers(1).active;
const letter = (hash, opens = 1_800_000_000) => ({ hash, opens, wax: 'red', stamp: 'heart' });
const callbacks = () => ({ onFold: vi.fn(), onDrop: vi.fn(), onPress: vi.fn(), onBreak: vi.fn(), onUnfold: vi.fn() });
afterEach(() => speedUp(1));

function createRack(reducedMotion = false) {
  setReducedMotion(reducedMotion);
  speedUp(8);
  return new Rack(paper);
}
/** The letters in the scene, without the stand. */
const models = (rack) => rack.group.children.slice(1);
const sizeOf = (object) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object, true).getSize(new Vector3());
};
/** A ray from where people sit to something in the scene. */
function rayTo(object) {
  object.updateWorldMatrix(true, true);
  const from = new Vector3(0, 5, 10);
  return new Raycaster(from, new Box3().setFromObject(object).getCenter(new Vector3()).sub(from).normalize());
}

describe('a letter', () => {
  test('is a quarter of the sheet when it is folded, and a flat sheet when it is not', () => {
    const model = new Letter(letter('a'));
    expect(model.amount).toBe(1);
    expect(sizeOf(model.object).x).toBeCloseTo(5, 1);
    expect(sizeOf(model.object).z).toBeCloseTo(7 / 3, 1);
    model.sealed = false;
    model.amount = 0;
    const sheet = model.object.children[0];
    expect(sizeOf(sheet).x).toBeCloseTo(10);
    expect(sizeOf(sheet).z).toBeCloseTo(7);
    expect(sizeOf(sheet).y).toBeCloseTo(0);
    model.dispose();
  });

  test('has its seal on top, whose halves go with the ends of the sheet', () => {
    const model = new Letter(letter('a'));
    const halves = model.object.children.slice(1).map((end) => end.children[0]);
    const places = () =>
      halves.map((half) => {
        half.updateWorldMatrix(true, false);
        return new Box3().setFromObject(half, true);
      });
    let [left, right] = places();
    expect(left.min.y).toBeCloseTo(0.07);
    expect(left.max.x - right.min.x).toBeLessThan(0.2);
    model.broken = 0.3;
    [left, right] = places();
    expect(right.min.x).toBeGreaterThan(left.max.x);
    model.amount = 0;
    [left, right] = places();
    expect(left.max.x).toBeLessThan(-4);
    expect(right.min.x).toBeGreaterThan(4);
  });

  test('looks like something, whatever its link says', () => {
    expect(waxNamed('blue')).toBe(WAXES.blue);
    expect(waxNamed('constructor')).toBe(WAXES.red);
    for (const stamp of ['star', 'M', '中', 'toString', 'nonsense']) expect(() => new Letter({ ...letter('a'), stamp }).dispose()).not.toThrow();
  });
});

describe('the rack', () => {
  test('shows up with the first letter, and keeps the next one to be opened in front', () => {
    const rack = createRack(true);
    const [stand] = rack.group.children;
    expect(stand.visible).toBe(false);
    expect(rack.moved()).toBe(false);
    rack.add(letter('later', 1_900_000_000));
    rack.add(letter('sooner', 1_850_000_000));
    expect(stand.visible).toBe(true);
    expect(rack.moved()).toBe(true);
    expect(rack.letters.map(({ hash }) => hash)).toEqual(['sooner', 'later']);
    const [later, sooner] = models(rack);
    expect(sooner.position.z).toBeGreaterThan(later.position.z);
    rack.remove(letter('sooner'));
    rack.remove(letter('unknown'));
    expect(rack.letters.map(({ hash }) => hash)).toEqual(['later']);
    rack.remove(letter('later'));
    expect(stand.visible).toBe(false);
  });

  test('tells which letter was clicked, and describes it', () => {
    const rack = createRack(true);
    const clicked = vi.fn();
    rack.onClick = clicked;
    rack.add(letter('a'));
    const ray = rayTo(models(rack)[0]);
    const [thing] = rack.thingsWith(({ hash }) => `letter ${hash}`);
    expect(thing.isHit(ray)).toBe(true);
    expect(thing.text()).toBe('letter a');
    expect(rack.handleClick(ray)).toBe(true);
    expect(clicked.mock.calls[0][0].hash).toBe('a');
    expect(rack.handleClick(new Raycaster(new Vector3(0, 5, 0), new Vector3(0, -1, 0)))).toBe(false);
  });

  test('gets new letters by way of the paper', async () => {
    const rack = createRack();
    const changed = countEvents(rack, 'change');
    const arrival = rack.add(letter('a'), { comes: true });
    expect(rack.busy).toBe(true);
    const [model] = models(rack);
    expect(model.position.y).toBeGreaterThan(5);
    expect(rack.group.children[0].visible).toBe(false);
    await arrival;
    expect(changed).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(model.position.z).toBeLessThan(-7));
    expect(rack.group.children[0].visible).toBe(true);
  });

  test('leaves one on the paper that is opened right away', async () => {
    const rack = createRack();
    await rack.add(letter('a'), { comes: true, stays: true });
    expect(models(rack)[0].position.z).toBeCloseTo(0);
    expect(rack.group.children[0].visible).toBe(false);
  });

  test('lets those hop that may be opened', async () => {
    const rack = createRack();
    rack.add(letter('a'));
    rack.add(letter('b'));
    const [a, b] = models(rack).map(({ position }) => [position, position.y]);
    rack.moved();
    rack.nudge(['a']);
    await waitFor(() => expect(rack.moved()).toBe(true));
    await waitFor(() => expect(a[0].y).toBeCloseTo(a[1]));
    expect(b[0].y).toBe(b[1]);
    setReducedMotion(true);
    const calm = new Rack(paper);
    calm.add(letter('a'));
    calm.moved();
    calm.nudge(['a']);
    expect(calm.moved()).toBe(false);
  });
});

describe('opening a letter', () => {
  test('breaks the seal and unfolds the sheet', async () => {
    const rack = createRack();
    rack.add(letter('a'));
    const { onBreak, onUnfold } = callbacks();
    const order = [];
    onBreak.mockImplementation(() => order.push('break'));
    onUnfold.mockImplementation(() => order.push('unfold'));
    const opening = rack.open(letter('a'), layer, { onBreak, onUnfold });
    expect(rack.letters).toHaveLength(0);
    expect(rack.busy).toBe(true);
    const [model] = models(rack);
    await opening;
    expect(order).toEqual(['break', 'unfold']);
    expect(model.position.length()).toBeLessThan(0.1);
    expect(models(rack)).toHaveLength(0);
    expect(rack.busy).toBe(false);
  });

  test('just takes it away if less motion is wanted', async () => {
    const rack = createRack(true);
    rack.add(letter('a'));
    const { onBreak, onUnfold } = callbacks();
    await rack.open(letter('a'), layer, { onBreak, onUnfold });
    expect(onBreak).not.toHaveBeenCalled();
    expect(models(rack)).toHaveLength(0);
  });
});

describe('sealing a letter', () => {
  test('folds it, drips wax on it and stamps it, and off it goes', async () => {
    const rack = createRack();
    const { onFold, onDrop, onPress } = callbacks();
    const sealing = rack.seal(layer, letter('a'), { onFold, onDrop, onPress });
    expect(onFold).toHaveBeenCalledOnce();
    expect(rack.busy).toBe(true);
    const [model] = models(rack);
    const seal = model.children[1].children[0];
    expect(seal.visible).toBe(false);
    onPress.mockImplementation(() => expect(onDrop).toHaveBeenCalledTimes(4));
    const second = vi.fn();
    await rack.seal(layer, letter('b'), { onFold: second });
    expect(second).not.toHaveBeenCalled();
    // One that arrives meanwhile goes to its place without a show.
    await rack.add(letter('c'), { comes: true });
    await sealing;
    expect(onPress).toHaveBeenCalledOnce();
    expect(seal.visible).toBe(true);
    expect(model.position.z).toBeLessThan(-10);
    expect(models(rack)).toHaveLength(1);
    expect(rack.busy).toBe(false);
  });

  test('is left out if less motion is wanted', async () => {
    const rack = createRack(true);
    const { onFold } = callbacks();
    await rack.seal(layer, letter('a'), { onFold });
    expect(onFold).not.toHaveBeenCalled();
  });
});
