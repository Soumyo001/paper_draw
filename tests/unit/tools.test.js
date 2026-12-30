import { afterEach, describe, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { Mixture } from '../../src/mixture.js';
import { countEvents, speedUp, waitFor } from './helpers.js';
import { createToolbox, rayAt } from './scene.js';

afterEach(() => speedUp(1));

const HOLDER = [-6, 0];
const [ERASER_TRAY, LAMP_TRAY] = [
  [-6, -3],
  [-3.4, -4.5],
];

describe('clicking', () => {
  test('a pen takes it out of the holder, and the holder takes it back', async () => {
    const toolbox = await createToolbox();
    const changes = countEvents(toolbox, 'change');
    const { home } = toolbox.toolNamed('red');
    expect(toolbox.handleClick(rayAt(home.x, home.z))).toBe(true);
    expect(toolbox.active.name).toBe('red');
    expect(toolbox.isPen(toolbox.active)).toBe(true);
    expect(toolbox.handleClick(rayAt(...HOLDER))).toBe(true);
    expect(toolbox.active).toBeNull();
    expect(changes).toHaveBeenCalledTimes(2);
  });

  test('the holder where there is no pen does nothing', async () => {
    const toolbox = await createToolbox();
    expect(toolbox.handleClick(rayAt(...HOLDER))).toBe(false);
  });

  test('the trays take the eraser or the lamp, or puts them back', async () => {
    const toolbox = await createToolbox();
    toolbox.handleClick(rayAt(...ERASER_TRAY));
    expect(toolbox.active.name).toBe('eraser');
    toolbox.handleClick(rayAt(...LAMP_TRAY));
    expect(toolbox.active).toBe(toolbox.lamp);
    toolbox.handleClick(rayAt(...LAMP_TRAY));
    expect(toolbox.active).toBeNull();
    // Beside the tool, but still on its tray.
    toolbox.handleClick(rayAt(ERASER_TRAY[0] - 0.5, ERASER_TRAY[1]));
    expect(toolbox.active.name).toBe('eraser');
    toolbox.handleClick(rayAt(LAMP_TRAY[0], LAMP_TRAY[1] + 0.26));
    expect(toolbox.active).toBe(toolbox.lamp);
  });

  test('looks through the tool in hand', async () => {
    const toolbox = await createToolbox();
    toolbox.take(toolbox.toolNamed('eraser'));
    toolbox.active.hover(new Vector3(0, 0, 0));
    toolbox.group.updateMatrixWorld(true);
    expect(toolbox.handleClick(rayAt(0, 0))).toBe(false);
  });
});

test('labels say what a click does', async () => {
  const toolbox = await createToolbox();
  const labels = () => toolbox.things.map(({ text }) => text());
  expect(labels()[0]).toContain('click one to pick it up');
  expect(labels()[1]).toContain('pick it up');
  toolbox.take(toolbox.toolNamed('blue'));
  expect(labels()[0]).toContain('put yours back');
  toolbox.take(toolbox.lamp);
  expect(labels()[3]).toContain('put it back');
});

describe('a pen', () => {
  test('has its tip exactly under the pointer', async () => {
    const pen = (await createToolbox()).toolNamed('red');
    pen.press(new Vector3(0, 0, 0));
    const point = new Vector3(1.3, 0, -0.7);
    pen.move(point, 0.016);
    expect(pen.mesh.position.x).toBe(point.x);
    expect(pen.mesh.position.z).toBe(point.z);
    pen.release();
  });

  test('is faster the further it moves', async () => {
    const pen = (await createToolbox()).toolNamed('red');
    pen.press(new Vector3(0, 0, 0));
    const slow = pen.move(new Vector3(0.01, 0, 0), 0.016);
    const fast = pen.move(new Vector3(2, 0, 0), 0.016);
    expect(fast).toBeGreaterThan(slow * 10);
  });

  test('floats above the paper between strokes', async () => {
    const pen = (await createToolbox()).toolNamed('red');
    pen.press(new Vector3());
    const { y } = pen.mesh.position;
    pen.hover(new Vector3());
    expect(pen.mesh.position.y).toBeGreaterThan(y);
  });

  test('returns to its place in the holder', async () => {
    const toolbox = await createToolbox();
    const pen = toolbox.toolNamed('green');
    speedUp(10);
    toolbox.take(pen);
    await waitFor(() => expect(pen.mesh.position.y).toBeCloseTo(2));
    toolbox.putAway();
    await waitFor(() => expect(pen.mesh.position.distanceTo(pen.home)).toBeLessThan(0.001));
  });
});

describe('the eraser', () => {
  test('moves with the pointer and knows its speed', async () => {
    const eraser = (await createToolbox()).toolNamed('eraser');
    eraser.press(new Vector3(0, 0, 0));
    expect(eraser.move(new Vector3(0.3, 0, 0.4), 0.1)).toBeCloseTo(5);
    expect(eraser.mesh.position.x).toBeCloseTo(0.3);
    eraser.release();
    expect(eraser.mesh.position.x).toBeCloseTo(0.3);
  });
});

describe('the lamp', () => {
  test('shines on the paper while it is used', async () => {
    const { lamp } = await createToolbox();
    expect(lamp.glow.visible).toBe(false);
    lamp.press(new Vector3(1, 0, 2));
    expect(lamp.power).toBe(1);
    expect(lamp.glow.visible).toBe(true);
    expect(lamp.point.x).toBe(1);
    expect(lamp.move(new Vector3(2, 0, 2))).toBe(0);
    expect(lamp.point.x).toBe(2);
    lamp.release();
    lamp.place(lamp.home);
    expect(lamp.power).toBe(0);
  });

  test('fades in and out', async () => {
    const toolbox = await createToolbox();
    const { lamp } = toolbox;
    speedUp(10);
    toolbox.take(lamp);
    await waitFor(() => expect(lamp.power).toBe(1));
    toolbox.putAway();
    await waitFor(() => expect(lamp.power).toBe(0));
  });
});

describe('the mixing pen', () => {
  const colorOfPen = ({ mesh }) => {
    let color;
    mesh.traverse(({ material }) => (color ??= material?.color));
    return `#${color.getHexString()}`;
  };

  test('is taken from the inkwell, and has the colour of what is in it', async () => {
    localStorage.clear();
    const mixture = new Mixture();
    const toolbox = await createToolbox(mixture);
    const [, , { text }] = toolbox.things;
    expect(text()).toContain('pick it up');
    toolbox.handleClick(rayAt(3.05, -4.35));
    const { active } = toolbox;
    expect(active).toBe(toolbox.mixingPen);
    expect(text()).toContain('put it back');
    expect(active.ink).toBe(mixture.color);
    expect(colorOfPen(active)).toBe(mixture.color);

    mixture.pour({ blue: 1, yellow: 1 });
    expect(colorOfPen(active)).toBe(mixture.color);
    mixture.pour();
    expect(active.ink).toBeNull();
    expect(colorOfPen(active)).toBe('#d9d5cc');
  });

  test('remembers what was drawn with', async () => {
    const mixture = new Mixture();
    mixture.pour({ blue: 1 });
    const { mixingPen } = await createToolbox(mixture);
    mixingPen.press(new Vector3());
    expect(mixture.recent[0]).toEqual({ blue: 1 });
  });

  test('is the tool for every ink that was mixed', async () => {
    const toolbox = await createToolbox();
    expect(toolbox.toolNamed('#123456')).toBe(toolbox.mixingPen);
    expect(toolbox.toolNamed('mixed')).toBe(toolbox.mixingPen);
    toolbox.mixingPen.show('#123456');
    expect(colorOfPen(toolbox.mixingPen)).toBe('#123456');
    toolbox.rest();
    expect(colorOfPen(toolbox.mixingPen)).toBe(toolbox.mixingPen.ink);
  });
});

describe('things to slip under the paper', () => {
  test('come out of the drawer, are held like tools, and return', async () => {
    const toolbox = await createToolbox();
    speedUp(10);
    const leaf = toolbox.toolNamed('leaf');
    expect(leaf.mesh.visible).toBe(false);
    toolbox.moved();
    toolbox.take(leaf);
    expect(toolbox.holdsThing).toBe(true);
    expect(leaf.mesh.visible).toBe(true);
    expect(toolbox.moved()).toBe(true);
    await waitFor(() => expect(leaf.mesh.scale.x).toBe(1));
    leaf.hover(new Vector3(1, 0, 2));
    expect(leaf.mesh.position.x).toBe(1);
    expect(leaf.mesh.position.y).toBeGreaterThan(0);
    toolbox.putAway();
    await waitFor(() => expect(leaf.mesh.visible).toBe(false));
    expect(leaf.mesh.position.distanceTo(leaf.home)).toBeLessThan(0.001);
    expect(toolbox.toolNamed('leaf')).toBe(leaf);
  });

  test('disappear under the paper, and can be taken out again', async () => {
    const toolbox = await createToolbox();
    expect(toolbox.slipUnder({ x: 0.5, y: 0.5 })).toBe(false);
    const key = toolbox.toolNamed('key');
    toolbox.take(key);
    expect(toolbox.slipUnder({ x: 0.25, y: 0.75 })).toBe(true);
    expect(toolbox.under).toEqual([{ name: 'key', x: 512, y: 359 }]);
    expect(key.mesh.visible).toBe(false);
    // It can only be found through the paper, not be clicked.
    key.mesh.position.set(0, 0, 0);
    key.mesh.updateMatrixWorld(true);
    expect(toolbox.handleClick(rayAt(0, 0))).toBe(false);
    expect(toolbox.toolNamed('pencil').ink).toBe('pencil:key,512,359');
    expect(toolbox.thingUnder({ x: 0.27, y: 0.75 })).toBe(key);
    expect(toolbox.thingUnder({ x: 0.75, y: 0.25 })).toBeUndefined();
    expect(toolbox.toolNamed('coin').isUnder({ x: 0.25, y: 0.75 })).toBe(false);
    toolbox.take(key);
    expect(key.mesh.visible).toBe(true);
    expect(toolbox.toolNamed('pencil').ink).toBe('pencil');
    expect(toolbox.toolNamed('pencil:coin,1,2').name).toBe('pencil');
  });
});

test('a finger touches the paper, but cannot be seen', async () => {
  const { finger, group } = await createToolbox();
  const point = new Vector3(1, 0, 1);
  const before = group.children.length;
  finger.press(point);
  finger.place(point);
  expect(finger.move(point, 0.1)).toBe(0);
  finger.release();
  expect(finger.onPaper(point)).toEqual(point);
  expect(group.children).toHaveLength(before);
});

test('the toolbox notices when a tool has moved', async () => {
  const toolbox = await createToolbox();
  toolbox.moved();
  expect(toolbox.moved()).toBe(false);
  toolbox.toolNamed('red').hover(new Vector3());
  expect(toolbox.moved()).toBe(true);
  toolbox.rest();
  expect(toolbox.moved()).toBe(true);
  toolbox.putAway();
  expect(toolbox.active).toBeNull();
});
