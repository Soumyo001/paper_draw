import { beforeEach, describe, expect, test, vi } from 'vitest';
import { Sound } from '../../src/sound.js';

let start;
let loudness;
beforeEach(() => {
  localStorage.clear();
  start = vi.spyOn(AudioBufferSourceNode.prototype, 'start');
  loudness = vi.spyOn(AudioParam.prototype, 'setTargetAtTime');
});

const touch = () => window.dispatchEvent(new PointerEvent('pointerdown'));
const highestLevel = () => Math.max(...loudness.mock.calls.map(([value]) => value).filter((value) => value < 1));

describe('sound', () => {
  test('waits until the user has done something', () => {
    const sound = new Sound();
    sound.click();
    sound.rub('red', 5);
    expect(start).not.toHaveBeenCalled();
    touch();
    start.mockClear();
    sound.click();
    expect(start).toHaveBeenCalledOnce();
  });

  test('is louder the faster a tool moves, up to a point', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sound = new Sound();
    touch();
    touch();
    const levels = [1, 10, 100, 1000].map((speed) => {
      loudness.mockClear();
      sound.rub('red', speed);
      return highestLevel();
    });
    expect(levels[1]).toBeGreaterThan(levels[0]);
    expect(levels[2]).toBeGreaterThan(levels[1]);
    expect(levels[3]).toBe(levels[2]);
  });

  test('is different for the eraser, and the lamp is silent', () => {
    const sound = new Sound();
    touch();
    sound.rub('eraser', 5);
    expect(loudness.mock.calls[0][0]).toBeLessThan(1500);
    loudness.mockClear();
    sound.rub('lamp', 5);
    expect(loudness).not.toHaveBeenCalled();
  });

  test('of paper consists of many small ones', () => {
    const sound = new Sound();
    touch();
    start.mockClear();
    sound.rustle();
    expect(start).toHaveBeenCalledTimes(16);
    sound.rustle({ bursts: 4, seconds: 1 });
    expect(start).toHaveBeenCalledTimes(20);
  });

  test('of a stamp and a breaking seal are short', () => {
    const sound = new Sound();
    touch();
    start.mockClear();
    sound.press();
    expect(start).toHaveBeenCalledTimes(2);
    sound.crack();
    expect(start).toHaveBeenCalledTimes(6);
    for (const [, , length] of start.mock.calls) expect(length).toBeLessThan(0.2);
  });

  test('of a drop is a short tone', () => {
    const tone = vi.spyOn(OscillatorNode.prototype, 'start');
    const sound = new Sound();
    sound.drop();
    expect(tone).not.toHaveBeenCalled();
    touch();
    sound.drop();
    expect(tone).toHaveBeenCalledOnce();
    sound.enabled = false;
    sound.drop();
    expect(tone).toHaveBeenCalledOnce();
    sound.enabled = true;
  });

  test('can be switched off, which is remembered', () => {
    const sound = new Sound();
    expect(sound.enabled).toBe(true);
    sound.enabled = false;
    touch();
    expect(start).not.toHaveBeenCalled();
    sound.enabled = true;
    start.mockClear();
    sound.enabled = false;
    sound.click();
    sound.rub('red', 5);
    expect(start).not.toHaveBeenCalled();
    expect(new Sound().enabled).toBe(false);
    sound.enabled = true;
    expect(new Sound().enabled).toBe(true);
  });
});
