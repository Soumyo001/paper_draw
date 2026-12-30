import { Texture } from 'three';
import { describe, expect, test } from 'vitest';
import { Drawer } from '../../src/drawer.js';
import { DRAWER } from '../../src/things.js';
import { countEvents, setReducedMotion, speedUp, waitFor } from './helpers.js';
import { createToolbox, rayAt } from './scene.js';

const CHEST = [DRAWER.x, DRAWER.z];

async function createDrawer() {
  const toolbox = await createToolbox();
  const drawer = new Drawer(toolbox, new Texture());
  drawer.group.updateMatrixWorld(true);
  return { drawer, toolbox, text: drawer.things[0].text };
}

describe('the drawer', () => {
  test('opens and closes with a click', async () => {
    setReducedMotion(false);
    speedUp(10);
    const { drawer, text } = await createDrawer();
    const changed = countEvents(drawer, 'change');
    expect(drawer.moved()).toBe(false);
    expect(text()).toContain('find things');
    expect(drawer.handleClick(rayAt(...CHEST))).toBe(true);
    expect(drawer.isOpen).toBe(true);
    expect(text()).toContain('close');
    await waitFor(() => expect(drawer.moved()).toBe(true));
    await waitFor(() => expect(drawer.moved()).toBe(false));
    drawer.handleClick(rayAt(...CHEST));
    expect(drawer.isOpen).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  test('closes when something else is clicked', async () => {
    setReducedMotion(true);
    const { drawer } = await createDrawer();
    drawer.toggle();
    expect(drawer.handleClick(rayAt(0, 0))).toBe(false);
    expect(drawer.isOpen).toBe(false);
    drawer.handleClick(rayAt(0, 0));
    expect(drawer.isOpen).toBe(false);
  });

  test('takes back what is in hand', async () => {
    const { drawer, toolbox, text } = await createDrawer();
    toolbox.take(toolbox.toolNamed('fern'));
    expect(text()).toContain('put it back');
    expect(drawer.handleClick(rayAt(...CHEST))).toBe(true);
    expect(toolbox.active).toBeNull();
    expect(drawer.isOpen).toBe(false);
  });
});
