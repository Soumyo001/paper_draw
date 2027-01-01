import { Color } from 'three';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { colorOf } from '../../src/mixture.js';
import { Sound } from '../../src/sound.js';
import { repaint } from '../../src/repaint.js';
import { fingerprint, nextFrame, pixel, wait, waitFor } from '../unit/helpers.js';
import { $, app, BESIDE_PAPER, CHEST, BIN, cleanUp, click, drag, ERASER_TRAY, line, onPaper, onScreen, point, startApp, take } from './start.js';

beforeAll(() => startApp());
beforeEach(cleanUp);

const layer = () => app.LayerStack.active;
const strokes = () => layer().strokes;
const inkAt = (x, y) => pixel(layer(), x, y)[3];
const touch = { pointerType: 'touch' };

describe('drawing with the mouse', () => {
  test('leaves ink where the pointer was', () => {
    take('red');
    drag(line());
    expect(strokes()).toHaveLength(1);
    expect(strokes()[0].marks.at(-1).to.x).toBeCloseTo(0.8);
    expect(pixel(layer(), 0.5, 0.5).slice(0, 3)).toEqual([255, 0, 0]);
    expect(inkAt(0.5, 0.6)).toBe(0);
  });

  test('can be undone', () => {
    take('red');
    drag(line());
    app.History.undo();
    expect(inkAt(0.5, 0.5)).toBe(0);
  });

  test('stops at the edge of the paper and continues where the pointer returns', () => {
    take('black');
    point('down', onPaper(0.2, 0.5));
    point('move', onPaper(0.3, 0.5), { buttons: 1 });
    point('move', BESIDE_PAPER, { buttons: 1 });
    point('move', BESIDE_PAPER, { buttons: 1 });
    point('move', onPaper(0.7, 0.5), { buttons: 1 });
    point('move', onPaper(0.8, 0.5), { buttons: 1 });
    point('up', onPaper(0.8, 0.5));
    expect(strokes()).toHaveLength(1);
    expect(inkAt(0.25, 0.5)).toBeGreaterThan(0);
    expect(inkAt(0.5, 0.5)).toBe(0);
    expect(inkAt(0.75, 0.5)).toBeGreaterThan(0);
  });

  test('uses the moves that the browser merged', () => {
    take('red');
    const between = [onPaper(0.4, 0.7), BESIDE_PAPER, onPaper(0.6, 0.7), onPaper(0.8, 0.5)];
    point('down', onPaper(0.2, 0.5));
    point('move', onPaper(0.8, 0.5), { buttons: 1, coalesced: () => between });
    point('move', onPaper(0.81, 0.5), { buttons: 1, coalesced: null });
    point('up', onPaper(0.81, 0.5));
    expect(Math.max(...strokes()[0].marks.map(({ to }) => to.y))).toBeGreaterThan(0.63);
  });

  test('waits with tiny moves until there is something to draw', () => {
    take('red');
    const { clientX, clientY } = onPaper(0.5, 0.5);
    point('down', { clientX, clientY });
    point('move', { clientX: clientX + 0.05, clientY }, { buttons: 1 });
    expect(strokes()[0].marks).toHaveLength(0);
    point('move', { clientX: clientX + 30, clientY }, { buttons: 1 });
    expect(strokes()[0].marks.length).toBeGreaterThan(0);
    point('up', { clientX: clientX + 30, clientY });
  });

  test('needs the left button, a tool, and the paper', () => {
    drag(line());
    take('red');
    drag(line(), { button: 2 });
    click(BESIDE_PAPER);
    expect(strokes()).toHaveLength(0);
  });

  test('leaves nothing if the pointer did not move', () => {
    take('red');
    click(onPaper(0.5, 0.5));
    expect(strokes()).toHaveLength(0);
    expect(app.Toolbox.active.name).toBe('red');
  });

  test('ignores other pointers, and ends when it is cancelled', () => {
    take('red');
    const other = { ...touch, pointerId: 2 };
    point('down', BESIDE_PAPER, other);
    point('down', onPaper(0.2, 0.5), { ...touch, after: 100 });
    point('move', onPaper(0.2, 0.9), other);
    point('up', onPaper(0.2, 0.9), other);
    point('move', onPaper(0.3, 0.5), { ...touch, after: 100 });
    point('move', onPaper(0.4, 0.5), touch);
    point('cancel', onPaper(0.4, 0.5), touch);
    const { length } = strokes()[0].marks;
    point('move', onPaper(0.8, 0.5), touch);
    expect(strokes()[0].marks).toHaveLength(length);
    expect(inkAt(0.2, 0.7)).toBe(0);
  });

  test('replaces the mouse cursor by the tool over the paper', () => {
    const { style } = $('#stage');
    take('blue');
    point('move', onPaper(0.5, 0.5));
    expect(style.cursor).toBe('none');
    expect(app.Toolbox.active.mesh.position.x).toBeCloseTo(0);
    point('move', BESIDE_PAPER);
    expect(style.cursor).toBe('');
    point('move', onPaper(0.5, 0.5));
    app.Toolbox.putAway();
    expect(style.cursor).toBe('');
  });
});

describe('drawing with a finger on the screen', () => {
  test('starts a little later, and then draws the first moves too', () => {
    take('red');
    drag(line(), { ...touch, after: 30 });
    expect(strokes()[0].marks[0].from.x).toBeCloseTo(0.2);
    expect(inkAt(0.25, 0.5)).toBeGreaterThan(0);
    expect(inkAt(0.75, 0.5)).toBeGreaterThan(0);
  });

  test('works for a quick flick', () => {
    take('red');
    drag(line(0.5, 3), { ...touch, after: 10 });
    expect(inkAt(0.5, 0.5)).toBeGreaterThan(0);
  });

  test('leaves no ink if a second finger follows', () => {
    take('red');
    point('down', onPaper(0.2, 0.5), touch);
    point('move', onPaper(0.25, 0.5), touch);
    point('down', onPaper(0.6, 0.5), { ...touch, pointerId: 2, isPrimary: false });
    point('move', onPaper(0.4, 0.5), { ...touch, after: 200 });
    point('up', onPaper(0.4, 0.5), touch);
    point('up', onPaper(0.6, 0.5), { ...touch, pointerId: 2, isPrimary: false });
    expect(strokes()).toHaveLength(0);
  });

  test('forgets the first moves when it leaves the paper', () => {
    take('red');
    point('down', onPaper(0.2, 0.5), touch);
    point('move', onPaper(0.25, 0.5), touch);
    point('move', BESIDE_PAPER, touch);
    point('up', BESIDE_PAPER, touch);
    expect(strokes()).toHaveLength(0);
  });
});

describe('the other tools', () => {
  test('the eraser takes ink away, also wet ink', () => {
    take('red');
    drag(line());
    take('eraser');
    drag([[0.5, 0.6], [0.5, 0.55], [0.5, 0.5], [0.5, 0.45], [0.5, 0.4]], { after: 32 });
    expect(strokes()[1].tool).toBe('eraser');
    expect(inkAt(0.5, 0.5)).toBeLessThan(200);
    expect(layer().wet.some(({ erased }) => erased)).toBe(true);
  });

  test('a finger smudges wet ink, and does nothing where there is none', () => {
    take('red');
    drag(line());
    app.Toolbox.putAway();
    drag([[0.5, 0.52], [0.5, 0.45], [0.5, 0.2]]);
    expect(strokes()[1].tool).toBe('finger');
    expect(strokes()[1].marks.every(({ strength }) => strength >= 0.03)).toBe(true);
    drag([[0.5, 0.9], [0.6, 0.9]]);
    expect(strokes()).toHaveLength(2);
  });

  test('secret ink is only seen by the lamp', () => {
    take('secret');
    drag(line());
    expect(inkAt(0.5, 0.5)).toBe(0);
    expect(pixel(layer().secret, 0.5, 0.5)[3]).toBeGreaterThan(0);
    take('lamp');
    drag(line());
    expect(strokes()).toHaveLength(1);
    expect(app.Toolbox.lamp.power).toBe(1);
  });
});

describe('clicking things on the desk', () => {
  test('adds ink from a bottle, with a sound', async () => {
    const drop = vi.spyOn(Sound.prototype, 'drop');
    app.Mixture.pour({ red: 1 });
    click(onScreen([-0.85 + 0.72 * 2, 0.2, -4.4]));
    expect(app.Mixture.drops).toEqual({ red: 1, blue: 1 });
    expect(app.Toolbox.active).toBeNull();
    await waitFor(() => expect(drop).toHaveBeenCalled());
  });

  test('takes tools', () => {
    click(ERASER_TRAY);
    expect(app.Toolbox.active.name).toBe('eraser');
  });

  test('takes layers out of the bin', () => {
    app.LayerStack.add();
    const { active } = app.LayerStack;
    app.LayerStack.remove(active);
    click(BIN);
    expect(app.LayerStack.active).toBe(active);
  });

  test('only stops a replay while there is one', () => {
    take('red');
    drag(line());
    app.Replay.start();
    click(ERASER_TRAY);
    expect(app.Replay.mode).toBeNull();
    expect(app.Toolbox.active).toBeNull();
  });
});

describe('labels', () => {
  const hint = $.bind(null, '#hint');

  test('explain what is under the mouse', () => {
    point('move', ERASER_TRAY);
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toContain('Eraser');
    point('down', ERASER_TRAY, { button: 2 });
    expect(hint().hidden).toBe(true);
    point('up', ERASER_TRAY, { button: 2 });
    point('move', BIN);
    expect(hint().textContent).toContain('land here');
    app.LayerStack.add();
    app.LayerStack.rename(app.LayerStack.active, 'Sky');
    app.LayerStack.remove(app.LayerStack.active);
    point('move', BIN);
    expect(hint().textContent).toContain('take back “Sky”');
    point('move', BESIDE_PAPER);
    expect(hint().hidden).toBe(true);
  });

  test('stay away while drawing and on touch screens', () => {
    point('move', ERASER_TRAY, touch);
    expect(hint().hidden).toBe(true);
    point('move', ERASER_TRAY, { buttons: 2 });
    expect(hint().hidden).toBe(true);
  });

  test('show the nearest of several things', () => {
    // Looking from the front, the pens stand before the eraser.
    const labels = new Set();
    for (let y = 0; y < window.innerHeight; y += 6) {
      for (let x = 0; x < window.innerWidth; x += 12) {
        point('move', { clientX: x, clientY: y });
        if (!hint().hidden) labels.add(hint().textContent.split(':')[0]);
      }
    }
    expect([...labels].sort()).toEqual([
      'Bin',
      'Bottle of black ink',
      'Bottle of blue ink',
      'Bottle of red ink',
      'Bottle of yellow ink',
      'Compass',
      'Cup with a brush, a marker and a crayon',
      'Desk lamp',
      'Drawer',
      'Eraser',
      'Glue stick',
      'Inkwell with its own pen',
      'Pens',
      'Photos',
      'Ruler',
      'Scissors',
      'Sponge',
      'UV lamp, shows secret ink',
      'Water',
    ]);
  });

  test('tell about wet ink, once, and wherever the mouse finds it', async () => {
    take('red');
    drag(line());
    app.Toolbox.putAway();
    const message = $('#message');
    expect(message.hidden).toBe(false);
    expect(message.textContent).toContain('still wet');
    point('move', onPaper(0.5, 0.5));
    expect(hint().textContent).toContain('Wet ink');
    expect($('#stage').style.cursor).toBe('grab');
    point('move', onPaper(0.5, 0.8));
    expect(hint().hidden).toBe(true);
    point('move', BESIDE_PAPER);
    expect(hint().hidden).toBe(true);
    await waitFor(() => expect(message.hidden).toBe(true));
    take('red');
    app.Toolbox.putAway();
    expect(message.hidden).toBe(true);
  });
});

describe('turning the view with the right mouse button', () => {
  const right = { button: 2, buttons: 2 };
  const angle = () => app.controls.getAzimuthalAngle();
  const [from, to] = [
    { clientX: 300, clientY: 200 },
    { clientX: 340, clientY: 200 },
  ];
  /** What dragging that far should turn it by. */
  const expected = () => (-2 * Math.PI * (to.clientX - from.clientX)) / $('#stage').clientHeight;

  beforeEach(() => (app.controls.enableDamping = true));

  test('waits for the next frame, however many events a mouse sends', () => {
    point('down', from, right);
    for (let x = from.clientX; x <= to.clientX; x++) point('move', { clientX: x, clientY: 200 }, right);
    expect(angle()).toBeCloseTo(0, 5);
    point('up', to, right);
  });

  test('is done in a moment, however few frames a screen shows', async () => {
    point('down', from, right);
    point('move', to, right);
    point('up', to, right);
    await wait(400);
    await nextFrame();
    await nextFrame();
    expect(angle() / expected()).toBeGreaterThan(0.95);
    expect(angle() / expected()).toBeLessThan(1.001);
  });
});

test('one finger turns the view unless it has something to do', async () => {
  const moved = async (place) => {
    const before = app.controls.object.position.x;
    point('down', place, touch);
    for (let i = 1; i < 6; i++) {
      point('move', { clientX: place.clientX + i * 12, clientY: place.clientY }, { ...touch, after: 50 });
    }
    point('up', { clientX: place.clientX + 60, clientY: place.clientY }, touch);
    await wait(300);
    return Math.abs(app.controls.object.position.x - before) > 0.1;
  };
  point('down', onPaper(0.5, 0.5), { ...touch, isPrimary: false, pointerId: 3 });
  point('cancel', onPaper(0.5, 0.5), { ...touch, isPrimary: false, pointerId: 3 });
  take('red');
  expect(await moved(onPaper(0.4, 0.5))).toBe(false);
  expect(await moved(BESIDE_PAPER)).toBe(true);
  app.Toolbox.putAway();
  layer().wet = [];
  expect(await moved(onPaper(0.4, 0.5))).toBe(true);
});

describe('mixed ink', () => {
  test('is drawn in its own colour, and remembered', () => {
    app.Mixture.pour({ yellow: 1, blue: 1 });
    take('mixed');
    drag(line());
    const { color } = app.Mixture;
    expect(strokes()[0].tool).toBe(color);
    expect(new Color(color).getHexString()).toBe(
      pixel(layer(), 0.5, 0.5).slice(0, 3).map((value) => value.toString(16).padStart(2, '0')).join(''),
    );
    // Changing the mixture leaves what was drawn alone.
    app.Mixture.add('black');
    drag(line(0.7));
    expect(strokes().map(({ tool }) => tool)).toEqual([color, app.Mixture.color]);
    expect(app.Mixture.recent.slice(0, 2).map(colorOf)).toEqual([app.Mixture.color, color]);
  });

  test('has to be mixed first', () => {
    app.Mixture.pour();
    take('mixed');
    drag(line());
    expect(strokes()).toHaveLength(0);
    expect($('#message').textContent).toContain('inkwell is empty');
  });
});

describe('rubbings', () => {
  const message = () => $('#message').textContent;
  const shade = () => {
    for (let y = 0.35; y < 0.65; y += 0.02) drag([[0.4, y], [0.5, y + 0.004], [0.6, y + 0.008]], { after: 4 });
  };

  test('show what was slipped under the paper', () => {
    take('coin');
    expect(app.Toolbox.active.name).toBe('coin');
    expect(message()).toContain('Click the paper');
    click(onPaper(0.5, 0.5));
    expect(app.Toolbox.active).toBeNull();
    const [{ name, x }] = app.Toolbox.under;
    expect(name).toBe('coin');
    expect(x).toBeCloseTo(1024, -1);
    expect(message()).toContain('shade over it');
    expect(strokes()).toHaveLength(0);

    take('pencil');
    shade();
    expect(strokes()[0].tool).toMatch(/^graphite:coin,\d+,\d+$/);
    // Graphite is dry.
    expect(layer().wet).toHaveLength(0);
    // The rim of the coin is darker than the paper beside it.
    const darkness = (from) => {
      const { data } = layer().ctx.getImageData(from, 700, 20, 60);
      return data.filter((_, i) => i % 4 === 3).reduce((sum, value) => sum + value, 0);
    };
    expect(darkness(1024 - 191)).toBeGreaterThan(0);
  });

  test('need the thing, which can be found again', () => {
    take('coin');
    click(onPaper(0.5, 0.5));
    point('move', onPaper(0.5, 0.5));
    expect($('#hint').textContent).toContain('Something is under the paper');
    point('move', onPaper(0.9, 0.9));
    expect($('#hint').hidden).toBe(true);
    click(onPaper(0.9, 0.9));
    expect(app.Toolbox.active).toBeNull();
    click(onPaper(0.5, 0.5));
    expect(app.Toolbox.active.name).toBe('coin');
    expect(app.Toolbox.under).toEqual([]);
    app.Toolbox.putAway();
    take('pencil');
    drag(line());
    expect(strokes()[0].tool).toBe('graphite');
  });

  test('leave a finger free to smudge wet ink above them', () => {
    take('coin');
    click(onPaper(0.5, 0.5));
    take('red');
    drag(line());
    app.Toolbox.putAway();
    drag([[0.5, 0.5], [0.5, 0.46]]);
    expect(strokes().at(-1).tool).toBe('finger');
    layer().wet = [];
    point('down', onPaper(0.5, 0.5), touch);
    point('up', onPaper(0.5, 0.5), touch);
    expect(app.Toolbox.active.name).toBe('coin');
  });
});

describe('a finger on the desk', () => {
  const next = { clientX: CHEST.clientX + 40, clientY: CHEST.clientY };

  test('opens things with a tap', () => {
    click(CHEST, touch);
    expect(app.Drawer.isOpen).toBe(true);
    click(CHEST, touch);
    expect(app.Drawer.isOpen).toBe(false);
  });

  test('leaves them alone while it turns the view', () => {
    point('down', CHEST, touch);
    point('move', next, touch);
    point('up', next, touch);
    expect(app.Drawer.isOpen).toBe(false);
  });

  test('leaves them alone if a second one follows, or if it is interrupted', () => {
    point('down', CHEST, touch);
    point('down', next, { ...touch, pointerId: 2, isPrimary: false });
    point('up', next, { ...touch, pointerId: 2, isPrimary: false });
    point('up', CHEST, touch);
    point('down', CHEST, touch);
    point('cancel', CHEST, touch);
    expect(app.Drawer.isOpen).toBe(false);
  });
});

describe('art supplies', () => {
  const swatch = (color) => $(`#palette [data-color="${color}"]`);
  const pressed = () => [...document.querySelectorAll('#palette [aria-pressed="true"]')].map(({ dataset }) => dataset.color);

  test('paint in the colour that was chosen, and can be undone and redone', () => {
    expect($('#palette').classList).not.toContain('in-use');
    take('brush');
    expect($('#palette').classList).toContain('in-use');
    expect(pressed()).toEqual(['blue']);
    swatch('green').click();
    expect(pressed()).toEqual(['green']);
    drag([[0.2, 0.3], [0.5, 0.7], [0.8, 0.3]]);
    expect(strokes()[0].tool).toBe('brush#2fa56c');
    // Paint is dry at once.
    expect(layer().wet).toHaveLength(0);
    const before = fingerprint(layer());
    app.History.undo();
    expect(strokes()).toHaveLength(0);
    app.History.redo();
    expect(fingerprint(layer())).toBe(before);
    repaint(layer());
    expect(fingerprint(layer())).toBe(before);
  });

  test('each keep their own colour, and pencils have graphite for black', () => {
    take('marker');
    swatch('red').click();
    take('pencil');
    expect(pressed()).toEqual(['black']);
    swatch('orange').click();
    drag(line());
    expect(strokes()[0].tool).toBe('pencil#ff8a1e');
    swatch('black').click();
    drag(line());
    expect(strokes()[1].tool).toBe('graphite');
    take('marker');
    expect(pressed()).toEqual(['red']);
    expect($('#tool-buttons [data-tool="marker"]').style.getPropertyValue('--paint')).toBe('#ff4f2b');
    app.Toolbox.putAway();
    expect($('#palette').classList).not.toContain('in-use');
  });
});
