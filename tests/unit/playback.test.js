import { describe, expect, test, vi } from 'vitest';
import { Flipbook } from '../../src/flipbook.js';
import { Replay } from '../../src/replay.js';
import { repaint } from '../../src/repaint.js';
import { countEvents, createLayers, drawStroke, fingerprint, lineMarks } from './helpers.js';
import { createToolbox } from './scene.js';

const toolbox = await createToolbox();

describe('the flipbook', () => {
  /** A stack with ink on the first layers. */
  function createBook(pages, count = 4) {
    const layers = createLayers(count);
    const flipbook = new Flipbook(layers);
    for (const layer of layers.layers.slice(0, pages)) drawStroke(layer, 'red', [0.1, 0.1], [0.2, 0.2]);
    layers.markPainted();
    return { layers, flipbook };
  }

  test('needs two pages, and leaves out empty layers at the end', () => {
    expect(createBook(1).flipbook.ready).toBe(false);
    const { flipbook, layers } = createBook(2);
    expect(flipbook.ready).toBe(true);
    expect(flipbook.pages).toEqual(layers.layers.slice(0, 2));
  });

  test('does not play without pages', () => {
    const { flipbook } = createBook(1);
    flipbook.play();
    flipbook.update(1);
    expect(flipbook.playing).toBe(false);
  });

  test('turns pages at its speed, from the last one back to the first', () => {
    const { flipbook, layers } = createBook(3);
    const [first, second, third] = layers.layers;
    flipbook.speed = 10;
    flipbook.play();
    flipbook.play();
    const shown = [0, 0.05, 0.101, 0.15, 0.201, 0.301].map((seconds) => {
      flipbook.update(seconds);
      return layers.active;
    });
    expect(shown).toEqual([first, first, second, second, third, first]);
  });

  test('does not rush after a hiccup', () => {
    const { flipbook, layers } = createBook(3);
    flipbook.speed = 10;
    flipbook.play();
    flipbook.update(0);
    flipbook.update(5);
    flipbook.update(5.01);
    flipbook.update(5.02);
    expect(layers.active).toBe(layers.layers[2]);
  });

  test('stops when it is paused, or runs out of pages', () => {
    const { flipbook, layers } = createBook(2);
    const changes = countEvents(flipbook, 'change');
    flipbook.pause();
    expect(changes).not.toHaveBeenCalled();
    flipbook.play();
    flipbook.pause();
    expect(flipbook.playing).toBe(false);
    flipbook.play();
    layers.select(layers.layers[1]);
    layers.clearActive();
    expect(flipbook.playing).toBe(false);
  });

  test('shows the page before as a ghost, if wanted', () => {
    const { flipbook, layers } = createBook(3);
    layers.select(layers.layers[1]);
    expect(flipbook.ghost).toBeNull();
    flipbook.onionSkin = true;
    expect(flipbook.ghost).toBe(layers.layers[0]);
    layers.select(layers.layers[0]);
    expect(flipbook.ghost).toBeNull();
    layers.select(layers.layers[1]);
    flipbook.play();
    expect(flipbook.ghost).toBeNull();
  });

  test('becomes a video of at least three seconds', () => {
    const { flipbook, layers } = createBook(2);
    flipbook.speed = 5;
    const { frameRate, frameCount, pageAt } = flipbook.film;
    expect(frameRate).toBeGreaterThanOrEqual(24);
    expect(frameCount / frameRate).toBeGreaterThanOrEqual(3);
    expect(pageAt(0)).toBe(layers.layers[0]);
    expect(pageAt(5)).toBe(layers.layers[1]);
    expect(pageAt(10)).toBe(layers.layers[0]);
  });
});

describe('a replay', () => {
  function createReplay(...strokes) {
    const layers = createLayers(2);
    const replay = new Replay(layers, toolbox);
    for (const [tool, from, to, options] of strokes) {
      drawStroke(layers.active, tool, from, to, { seconds: 0.05, ...options });
    }
    layers.markPainted();
    return { layers, replay };
  }
  const LINE = [[0.1, 0.5], [0.9, 0.5]];
  /** Plays all of it, in steps of a frame. */
  function play(replay, step = 0.05) {
    let seconds = 0;
    while (replay.mode && seconds < 60) replay.update((seconds += step));
    return seconds;
  }

  test('ends with exactly the same drawing', () => {
    const { layers, replay } = createReplay(
      ['red', ...LINE],
      ['red', [0.1, 0.2], [0.9, 0.2]],
      ['eraser', [0.5, 0.1], [0.5, 0.9]],
      ['finger', [0.3, 0.52], [0.3, 0.45], { strength: 0.8 }],
    );
    replay.start();
    const { canvas } = replay;
    expect(canvas).not.toBe(layers.active.canvas);
    play(replay);
    expect(replay.mode).toBeNull();
    expect(replay.canvas).toBeNull();
    expect(fingerprint({ canvas, ctx: canvas.getContext('2d') })).toBe(fingerprint(layers.active));
    expect(replay.takePainted()).toHaveLength(80);
    expect(replay.takePainted()).toHaveLength(0);
  });

  test('moves the pen along the line it paints', () => {
    const { replay } = createReplay(['blue', ...LINE]);
    const pen = toolbox.toolNamed('blue');
    replay.start();
    replay.update(0);
    replay.update(0.4);
    const inTheAir = pen.mesh.position.y;
    replay.update(0.8 + 0.525);
    expect(replay.writing).toEqual({ tool: 'blue', speed: 2 });
    expect(pen.mesh.position.x).toBeCloseTo(0.2, 1);
    expect(inTheAir).toBeGreaterThan(pen.mesh.position.y + 1);
    replay.stop();
    expect(replay.writing).toBeNull();
    expect(pen.mesh.position.distanceTo(pen.home)).toBeLessThan(0.001);
  });

  test('shows the mixing pen in the colour it had', () => {
    const { layers, replay } = createReplay(['#ff0000', ...LINE], ['#0000ff', [0.1, 0.2], [0.9, 0.2]]);
    const show = vi.spyOn(toolbox.mixingPen, 'show');
    replay.start();
    const { canvas } = replay;
    play(replay);
    const shown = [...new Set(show.mock.calls.map(([ink]) => ink).filter(Boolean))];
    expect(shown).toEqual(['#ff0000', '#0000ff']);
    // Afterwards, it has its own colour again.
    expect(show).toHaveBeenLastCalledWith();
    expect(fingerprint({ canvas, ctx: canvas.getContext('2d') })).toBe(fingerprint(layers.active));
  });

  test('brings a rubbing back as it was', () => {
    const ink = 'pencil:coin,1024,717';
    const { layers, replay } = createReplay([ink, [0.4, 0.5], [0.6, 0.5], { speed: 9 }], ['pencil', ...LINE]);
    replay.start();
    const { canvas } = replay;
    play(replay);
    expect(fingerprint({ canvas, ctx: canvas.getContext('2d') })).toBe(fingerprint(layers.active));
  });

  test('brings paint back as it was, corners included', () => {
    const { layers, replay } = createReplay(['brush#2f6bff', ...LINE], ['marker#ff7db8', ...LINE]);
    const [{ marks }] = layers.active.strokes;
    marks.push(...lineMarks([marks.at(-1).to.x, marks.at(-1).to.y], [0.5, 0.9]));
    marks[marks.length - 20].from = marks[marks.length - 21].to;
    repaint(layers.active);
    replay.start();
    const { canvas } = replay;
    play(replay);
    expect(fingerprint({ canvas, ctx: canvas.getContext('2d') })).toBe(fingerprint(layers.active));
  });

  test('of a long drawing is sped up', () => {
    const { replay } = createReplay(['red', ...LINE, { seconds: 5 }]);
    replay.start();
    expect(replay.videoSeconds).toBeCloseTo(16.5);
    expect(play(replay)).toBeLessThan(15.5);
  });

  test('for a video goes at the pace of the video', () => {
    const { replay } = createReplay(['red', ...LINE]);
    replay.start('saving');
    replay.update(100);
    expect(replay.takePainted()).toHaveLength(0);
    replay.seek(100);
    expect(replay.takePainted()).toHaveLength(20);
    expect(replay.mode).toBe('saving');
    replay.stop();
  });

  test('needs something to replay, and starts once', () => {
    const { replay, layers } = createReplay();
    const changes = countEvents(replay, 'change');
    replay.start();
    replay.stop();
    expect(changes).not.toHaveBeenCalled();
    drawStroke(layers.active, 'red', ...LINE);
    layers.markPainted();
    expect(replay.ready).toBe(true);
    replay.start();
    replay.start();
    expect(changes).toHaveBeenCalledTimes(2);
  });

  test('puts away the tool in hand, and stops when the drawing changes', () => {
    const { replay, layers } = createReplay(['red', ...LINE]);
    toolbox.take(toolbox.toolNamed('red'));
    replay.start();
    expect(toolbox.active).toBeNull();
    layers.markPainted();
    expect(replay.mode).toBeNull();
  });
});
