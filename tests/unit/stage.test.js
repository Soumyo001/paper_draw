import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { BoxGeometry, Mesh, MeshBasicMaterial, TOUCH } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStage } from '../../src/stage.js';
import { createSurface } from '../../src/surface.js';
import { pixel, setReducedMotion, speedUp } from './helpers.js';

let controls;
let size;
beforeEach(() => {
  size = { innerWidth: 300, innerHeight: 200, devicePixelRatio: 1 };
  for (const property of Object.keys(size)) vi.spyOn(window, property, 'get').mockImplementation(() => size[property]);
  const update = OrbitControls.prototype.update;
  vi.spyOn(OrbitControls.prototype, 'update').mockImplementation(function (...args) {
    controls = this;
    return update.apply(this, args);
  });
});
afterEach(() => speedUp(1));

function openStage({ reducedMotion = true } = {}) {
  setReducedMotion(reducedMotion);
  const canvas = document.createElement('canvas');
  const stage = createStage(canvas);
  return { stage, canvas };
}

function resizeTo(width, height) {
  Object.assign(size, { innerWidth: width, innerHeight: height });
  window.dispatchEvent(new Event('resize'));
}

/** Starts the stage with a clock that the test controls. Returns a function that shows a frame. */
function runByHand(stage) {
  let next;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => ((next = callback), 1));
  const onFrame = vi.fn();
  stage.start(onFrame);
  const showFrame = (milliseconds) => next(milliseconds);
  return { showFrame, onFrame };
}

describe('the camera', () => {
  test('goes from the menu to the desk, and remembers where it was left', () => {
    const { stage } = openStage();
    stage.showMenu();
    expect(controls.enabled).toBe(false);
    const menu = stage.camera.position.clone();
    stage.showDesk();
    expect(controls.enabled).toBe(true);
    expect(stage.camera.position.toArray()).toEqual([0, 5, 10]);

    stage.camera.position.set(3, 6, 8);
    stage.showMenu();
    expect(stage.camera.position.distanceTo(menu)).toBeLessThan(0.001);
    stage.showDesk();
    expect(stage.camera.position.toArray()).toEqual([3, 6, 8]);
  });

  test('flies there, and drifts in the menu, unless less motion is wanted', async () => {
    const { stage } = openStage({ reducedMotion: false });
    speedUp(20);
    stage.showMenu();
    const { x } = stage.camera.position;
    await vi.waitFor(() => expect(stage.camera.position.x).toBeGreaterThan(x + 0.2), 5000);
    stage.showDesk();
    await vi.waitFor(() => expect(controls.enabled).toBe(true), 5000);
    expect(stage.camera.position.toArray()).toEqual([0, 5, 10]);
  });

  test('takes a steeper view when a phone is held upright', () => {
    const { stage } = openStage();
    stage.showDesk();
    const wide = stage.camera.position.clone();
    resizeTo(200, 400);
    const upright = stage.camera.position.clone();
    expect(upright.y).toBeGreaterThan(wide.y + 3);
    resizeTo(200, 390);
    expect(stage.camera.position.toArray()).toEqual(upright.toArray());
    resizeTo(400, 200);
    expect(stage.camera.position.distanceTo(wide)).toBeLessThan(0.001);
  });

  test('stays in the menu when the window changes', () => {
    const { stage } = openStage();
    stage.showMenu();
    const menu = stage.camera.position.clone();
    resizeTo(200, 400);
    expect(stage.camera.position.distanceTo(menu)).toBeLessThan(0.001);
  });

  test('can be turned with one finger, when it is free', () => {
    const { stage } = openStage();
    stage.turnWithOneFinger(true);
    expect(controls.touches.ONE).toBe(TOUCH.ROTATE);
    stage.turnWithOneFinger(false);
    expect(controls.touches.ONE).toBeNull();
  });
});

describe('the frame rate', () => {
  /** Shows frames at a rate until it has been checked. */
  function run(showFrame, from, frameRate, checks = 1) {
    let time = from;
    for (let i = 0; i < 40 * checks; i++) showFrame((time += 1000 / frameRate));
    return time;
  }

  test('is protected by giving up some sharpness, up to a point', () => {
    const { stage, canvas } = openStage();
    const { showFrame, onFrame } = runByHand(stage);
    let time = run(showFrame, 1000, 30);
    expect(onFrame).toHaveBeenLastCalledWith(time / 1000);
    expect(canvas.width).toBe(300);
    time = run(showFrame, time, 60);
    expect(canvas.width).toBe(300);
    time = run(showFrame, time, 2);
    expect(canvas.width).toBe(300);
    time = run(showFrame, time, 30);
    expect(canvas.width).toBe(240);
    run(showFrame, time, 30, 4);
    expect(canvas.width).toBe(225);
  });

  test('is not judged while a video is saved', () => {
    const { stage, canvas } = openStage();
    const { showFrame } = runByHand(stage);
    let time = run(showFrame, 1000, 60);
    for (let i = 0; i < 41; i++) {
      stage.capture(createSurface({ width: 20, height: 14 }).ctx, 20, 14);
      showFrame((time += 500));
    }
    expect(canvas.width).toBe(300);
  });
});

test('a capture shows the desk from above, and leaves the view alone', () => {
  const { stage, canvas } = openStage();
  stage.scene.add(new Mesh(new BoxGeometry(10, 0.1, 7), new MeshBasicMaterial({ color: 'red', fog: false })));
  stage.castShadows();
  const picture = createSurface({ width: 200, height: 140 });
  stage.capture(picture.ctx, 200, 140);
  const [red, green] = pixel(picture, 0.5, 0.5);
  expect(red).toBeGreaterThan(green + 100);
  expect([canvas.width, canvas.height]).toEqual([300, 200]);
});
