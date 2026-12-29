import { beforeEach, describe, expect, test } from 'vitest';
import { paintMark } from '../../src/brush.js';
import { History } from '../../src/history.js';
import { countEvents, createLayers, fingerprint, lineMarks } from './helpers.js';

let layers;
let bin;
let history;

/** Stands in for the bin: it keeps removed layers, and gives them back at once unless told not to. */
class FakeBin extends EventTarget {
  slow = false;
  takeOut(layer) {
    if (!this.slow) layers.restore(layer, 0);
  }
  discard(layer) {
    this.dispatchEvent(Object.assign(new Event('discard'), { layer }));
  }
}

beforeEach(() => {
  layers = createLayers();
  bin = new FakeBin();
  history = new History(layers, bin);
});

/** Draws the way `drawing.js` does. */
function draw(tool, from, to, options) {
  const layer = layers.active;
  const stroke = { tool, marks: [] };
  layer.strokes.push(stroke);
  history.beginStroke(layer, stroke);
  for (const mark of lineMarks(from, to, options)) {
    stroke.marks.push(mark);
    history.beforeMark(mark);
    paintMark(layer, tool, mark);
    layer.wet.push({ mark });
  }
  history.endStroke();
}
const line = () => draw('red', [0.1, 0.5], [0.9, 0.5]);
/** Touches every part of the sheet, so undoing it takes as much memory as possible. */
const largeLine = () => draw('red', [0, 0], [1, 1], { pieces: 1 });

describe('strokes', () => {
  test('can be undone and redone, to the pixel', () => {
    const states = [fingerprint(layers.active)];
    draw('red', [0.1, 0.5], [0.9, 0.5]);
    states.push(fingerprint(layers.active));
    draw('eraser', [0.5, 0.2], [0.5, 0.8]);
    states.push(fingerprint(layers.active));

    history.undo();
    expect(fingerprint(layers.active)).toBe(states[1]);
    history.undo();
    expect(fingerprint(layers.active)).toBe(states[0]);
    expect(layers.active.strokes).toEqual([]);
    expect(layers.active.wet).toEqual([]);
    expect(history.canUndo).toBe(false);

    history.redo();
    history.redo();
    expect(fingerprint(layers.active)).toBe(states[2]);
    expect(layers.active.strokes).toHaveLength(2);
    expect(history.canRedo).toBe(false);
  });

  test('do nothing if there is nothing to undo or redo', () => {
    const changes = countEvents(history, 'change');
    history.undo();
    history.redo();
    expect(changes).not.toHaveBeenCalled();
  });

  test('in secret ink can be undone too', () => {
    layers.addSecret();
    const empty = fingerprint(layers.active.secret);
    draw('secret', [0.1, 0.5], [0.9, 0.5]);
    expect(fingerprint(layers.active.secret)).not.toBe(empty);
    history.undo();
    expect(fingerprint(layers.active.secret)).toBe(empty);
  });

  test('from before there was secret ink leave none behind', () => {
    line();
    layers.addSecret();
    const empty = fingerprint(layers.active.secret);
    paintMark(layers.active, 'secret', lineMarks([0.1, 0.5], [0.9, 0.5], { pieces: 1 })[0]);
    history.undo();
    expect(fingerprint(layers.active.secret)).toBe(empty);
  });

  test('that painted nothing are forgotten', () => {
    draw('red', [0, 0], [1, 1], { pieces: 0 });
    expect(history.canUndo).toBe(false);
    expect(layers.active.strokes).toEqual([]);

    const stroke = { tool: 'red', marks: [] };
    history.beginStroke(layers.active, stroke);
    history.endStroke();
    history.endStroke();
    expect(history.canUndo).toBe(false);
  });

  test('must be finished first', () => {
    line();
    history.undo();
    history.beginStroke(layers.active, { tool: 'red', marks: [] });
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
  });

  test('that are new replace the ones that could be redone', () => {
    line();
    history.undo();
    expect(history.canRedo).toBe(true);
    line();
    expect(history.canRedo).toBe(false);
  });

  test('show the layer they are on', () => {
    const [first, second] = layers.layers;
    line();
    layers.select(second);
    history.undo();
    expect(layers.active).toBe(first);
  });
});

describe('layers', () => {
  test('can be cleared and brought back, with secret ink', () => {
    line();
    layers.addSecret();
    draw('secret', [0.1, 0.2], [0.9, 0.2]);
    const before = [fingerprint(layers.active), fingerprint(layers.active.secret)];
    layers.clearActive();
    history.undo();
    expect([fingerprint(layers.active), fingerprint(layers.active.secret)]).toEqual(before);
    expect(layers.active.strokes).toHaveLength(2);
    history.redo();
    expect(layers.active.strokes).toEqual([]);
    expect(layers.active.secret).toBeNull();
  });

  test('can be deleted and brought back', () => {
    const [first] = layers.layers;
    layers.remove(first);
    history.undo();
    expect(layers.layers).toContain(first);
    history.redo();
    expect(layers.layers).not.toContain(first);
  });

  test('that were taken out of the bin by hand need no undo', () => {
    line();
    const [first] = layers.layers;
    layers.remove(first);
    layers.restore(first, 0);
    history.undo();
    expect(layers.layers).toContain(first);
    expect(first.strokes).toEqual([]);
    expect(history.canUndo).toBe(false);
  });

  test('that are gone for good are forgotten', () => {
    const [first, second] = layers.layers;
    line();
    layers.remove(first);
    layers.select(second);
    line();
    bin.discard(first);
    history.undo();
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(true);
    bin.discard(second);
    expect(history.canRedo).toBe(false);
  });

  test('that are still on their way out of the bin can be changed already', () => {
    const [first] = layers.layers;
    line();
    layers.remove(first);
    bin.slow = true;
    history.undo();
    history.undo();
    expect(first.strokes).toEqual([]);
    expect(layers.active).not.toBe(first);
  });
});

describe('memory', () => {
  test('is limited, but old strokes can still be undone', () => {
    line();
    const before = fingerprint(layers.active);
    for (let i = 0; i < 10; i++) largeLine();
    const after = fingerprint(layers.active);
    for (let i = 0; i < 10; i++) history.undo();
    expect(fingerprint(layers.active)).toBe(before);
    for (let i = 0; i < 10; i++) history.redo();
    expect(fingerprint(layers.active)).toBe(after);
  });

  test('is limited, but old cleared layers can still be brought back', () => {
    line();
    layers.addSecret();
    draw('secret', [0.1, 0.2], [0.9, 0.2]);
    const before = [fingerprint(layers.active), fingerprint(layers.active.secret)];
    layers.clearActive();
    line();
    const second = fingerprint(layers.active);
    layers.clearActive();
    for (let i = 0; i < 10; i++) {
      line();
      layers.clearActive();
    }

    for (let i = 0; i < 21; i++) history.undo();
    expect(fingerprint(layers.active)).toBe(second);
    expect(layers.active.secret).toBeNull();
    history.undo();
    history.undo();
    expect([fingerprint(layers.active), fingerprint(layers.active.secret)]).toEqual(before);
  });
});
