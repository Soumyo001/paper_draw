import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Color, Fog, Raycaster, Scene, Vector3 } from 'three';
import { chooseLight } from '../../src/daylight.js';
import { Light } from '../../src/light.js';
import { countEvents, setReducedMotion, speedUp, waitFor } from './helpers.js';

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
});
afterEach(() => {
  vi.useRealTimers();
  speedUp(1);
});

const setClock = (hour) => vi.setSystemTime(new Date(2026, 5, 1, Math.floor(hour), (hour % 1) * 60));

function createLight(hour, { reducedMotion = true } = {}) {
  setReducedMotion(reducedMotion);
  setClock(hour);
  const scene = new Scene();
  scene.background = new Color();
  scene.fog = new Fog(0);
  const castShadows = vi.fn();
  const light = new Light({ scene, castShadows });
  const source = scene.children.find(({ isLight }) => isLight);
  scene.add(light.group);
  scene.updateMatrixWorld(true);
  return { light, scene, source, castShadows };
}
/** Lets a minute pass, and with it the check of the clock. */
const waitAMinute = () => vi.advanceTimersByTime(60_000);

describe('daylight', () => {
  test('follows the clock', () => {
    const noon = createLight(12);
    expect(noon.light.on).toBe(false);
    expect(noon.source.intensity).toBeCloseTo(1.55);
    expect(document.body.classList.contains('dark')).toBe(false);

    const evening = createLight(18);
    expect(evening.source.position.y).toBeLessThan(noon.source.position.y);
    expect(evening.scene.background.r).toBeGreaterThan(evening.scene.background.b);
  });

  test('changes gradually while the page is open', async () => {
    const { source } = createLight(15.9);
    setClock(18);
    const before = source.position.y;
    speedUp(50);
    waitAMinute();
    await waitFor(() => expect(source.position.y).toBeLessThan(before * 0.8));
  });
});

describe('the desk lamp', () => {
  test('is on at night, also after midnight', () => {
    for (const hour of [23, 3]) {
      const { light, source } = createLight(hour);
      expect(light.on).toBe(true);
      expect(source.intensity).toBe(2.5);
      expect(document.body.classList.contains('dark')).toBe(true);
    }
  });

  test('comes on by itself in the evening', () => {
    const { light } = createLight(18);
    setClock(19);
    waitAMinute();
    expect(light.on).toBe(true);
    // Nothing is left to do while it stays dark.
    waitAMinute();
    expect(light.on).toBe(true);
  });

  test('is left alone once it was switched by hand', () => {
    const { light } = createLight(18);
    const changes = countEvents(light, 'change');
    light.toggle();
    light.toggle();
    expect(changes).toHaveBeenCalledTimes(2);
    setClock(20);
    waitAMinute();
    expect(light.on).toBe(false);
  });

  test('is the way it was left, here or on the landing page', () => {
    createLight(12).light.toggle();
    expect(createLight(12).light.on).toBe(true);

    chooseLight({ hour: 18, lamp: false });
    const { light, scene } = createLight(23);
    expect(light.on).toBe(false);
    expect(scene.background.r).toBeGreaterThan(scene.background.b);
  });

  test('casts shadows where its light falls, also after it fades in', async () => {
    const { light, source, castShadows } = createLight(12, { reducedMotion: false });
    speedUp(10);
    castShadows.mockClear();
    light.toggle();
    await waitFor(() => expect(source.intensity).toBe(2.5));
    expect(source.position.distanceTo(new Vector3(2.7, 4.3, -3.7))).toBeLessThan(0.01);
    expect(castShadows).toHaveBeenCalled();
  });

  test('can be clicked, and says what a click does', () => {
    const { light } = createLight(12);
    const [{ text }] = light.things;
    expect(text()).toContain('switch it on');
    const down = new Vector3(0, -1, 0);
    expect(light.handleClick(new Raycaster(new Vector3(-3, 10, 3), down))).toBe(false);
    expect(light.handleClick(new Raycaster(new Vector3(4.6, 10, -5.2), down))).toBe(true);
    expect(text()).toContain('switch it off');
  });
});
