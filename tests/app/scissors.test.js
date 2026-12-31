import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { sendPlane, openPlane } from '../../src/post.js';
import { repaint } from '../../src/repaint.js';
import { isCut, isScrap, placeOf } from '../../src/scrap.js';
import { countEvents, fakeStore, fingerprint, nextFrame, pixel, wait, waitFor } from '../unit/helpers.js';
import { $, app, cleanUp, click, drag, line, onPaper, onScreen, point, startApp, take } from './start.js';

beforeAll(() => startApp());
beforeEach(async () => {
  cleanUp();
  app.LoosePiece.discard();
  await nextFrame();
  await nextFrame();
});

const layer = () => app.LayerStack.active;
const strokes = () => layer().strokes;
const kinds = () => strokes().map(({ tool }) => tool.split(':')[0]);
const inkAt = (x, y) => pixel(layer(), x, y);
const isRed = ([r, g]) => r > 200 && g < 100;
/** Around the middle of the paper. */
const AROUND = [[0.4, 0.4], [0.6, 0.4], [0.6, 0.6], [0.4, 0.6], [0.4, 0.42]];
const panel = () => $('#scrap').classList.contains('in-use');

/** Draws a red line through the middle, and cuts the middle out. */
async function cut(path = AROUND, options) {
  take('red');
  drag(line());
  take('cut');
  drag(path, options);
  await waitFor(() => expect(panel()).toBe(true));
  await nextFrame();
  await nextFrame();
}
/** Gluing waits for a photo to be printed, even if there is none. */
async function press(button) {
  $(button).click();
  await wait(0);
}
const GLUE_STICK = onScreen([-1.55, 0.25, 5.2]);

describe('the scissors', () => {
  test('cut a piece out, which can be dragged and glued down elsewhere', async () => {
    await cut();
    expect(app.Toolbox.active).toBeNull();
    expect(kinds()).toEqual(['red', 'cut']);
    expect(inkAt(0.5, 0.5)[3]).toBe(0);
    expect(isRed(inkAt(0.3, 0.5))).toBe(true);
    // Its ink can't be smudged where it was.
    expect(layer().wet.some(({ mark }) => mark.to.x > 0.42 && mark.to.x < 0.58)).toBe(false);

    drag([[0.5, 0.45], [0.6, 0.6], [0.7, 0.75]]);
    await press('#glue');
    expect(panel()).toBe(false);
    expect(kinds()).toEqual(['red', 'cut', 'scrap']);
    expect(isRed(inkAt(0.7, 0.8))).toBe(true);
    expect(inkAt(0.7, 0.72)[3]).toBe(255);
    const before = fingerprint(layer());
    repaint(layer());
    expect(fingerprint(layer())).toBe(before);
  });

  test('hang over the paper where the mouse is, and other tools can be taken while they finish', async () => {
    take('red');
    drag(line());
    take('cut');
    point('move', onPaper(0.3, 0.3));
    const { x, y } = app.Toolbox.scissors.mesh.position;
    expect(x).toBeCloseTo(-2, 1);
    expect(y).toBeGreaterThan(0.1);
    drag(AROUND, { coalesced: null });
    take('blue');
    await waitFor(() => expect(panel()).toBe(true));
    expect(app.Toolbox.active.name).toBe('blue');
    // It can still be dragged with a pen in hand.
    await nextFrame();
    await nextFrame();
    point('move', onPaper(0.5, 0.5));
    expect($('#hint').textContent).toContain('Loose piece');
    drag([[0.5, 0.5], [0.6, 0.6]]);
    expect(kinds()).toEqual(['red', 'cut']);
    await press('#glue');
    expect(isRed(inkAt(0.6, 0.6))).toBe(true);
  });

  test('give paper that a pencil can draw on', async () => {
    take('cut');
    drag(AROUND);
    await waitFor(() => expect(panel()).toBe(true));
    await press('#glue');
    const [before] = inkAt(0.5, 0.5);
    take('pencil');
    for (let i = 0; i < 6; i++) drag([[0.45, 0.49 + i * 0.004], [0.55, 0.49 + i * 0.004]]);
    expect(before).toBeGreaterThan(230);
    const { data } = layer().ctx.getImageData(1000, 700, 40, 40);
    expect(data.filter((value, i) => i % 4 === 0 && value < 200).length).toBeGreaterThan(100);
  });

  test('need to go around something', async () => {
    take('cut');
    drag([[0.4, 0.4], [0.6, 0.4]]);
    await waitFor(() => expect($('#message').textContent).toContain('all the way around'));
    click(onPaper(0.5, 0.5));
    expect(strokes()).toHaveLength(0);
    expect(app.Toolbox.active.name).toBe('cut');
  });

  test('can be stopped by a second finger, and only follow one', async () => {
    const touch = { pointerType: 'touch' };
    take('cut');
    point('down', onPaper(0.4, 0.4), touch);
    for (const [x, y] of AROUND) point('move', onPaper(x, y), touch);
    point('move', onPaper(0.9, 0.9), { ...touch, pointerId: 5 });
    point('move', onScreen([6, 0, -1]), touch);
    point('down', onPaper(0.8, 0.8), { ...touch, isPrimary: false, pointerId: 2 });
    point('up', onPaper(0.4, 0.42), touch);
    point('down', onPaper(0.4, 0.4), touch);
    point('cancel', onPaper(0.4, 0.4), touch);
    await wait(200);
    expect(strokes()).toHaveLength(0);
    expect(panel()).toBe(false);
  });

  test('do nothing if the drawing has changed before they were done', async () => {
    take('red');
    drag(line());
    take('cut');
    drag(AROUND);
    app.History.undo();
    await wait(400);
    expect(strokes()).toHaveLength(0);
    expect(panel()).toBe(false);
  });
});

describe('a loose piece', () => {
  test('can be turned, and glued down with the glue stick', async () => {
    await cut();
    const turn = $('#turn');
    turn.value = -90;
    turn.dispatchEvent(new Event('input'));
    expect($('#turn-value').value).toBe('-90°');
    click(GLUE_STICK);
    expect(placeOf(strokes().at(-1).tool).angle).toBe(2700);
    // The line goes up and down now.
    expect(isRed(inkAt(0.5, 0.55))).toBe(true);
    expect(isRed(inkAt(0.55, 0.5))).toBe(false);
    click(GLUE_STICK);
    expect($('#message').textContent).toContain('cut something out');
  });

  test('can be copied onto other sheets', async () => {
    await cut();
    await press('#glue-copy');
    expect(panel()).toBe(true);
    app.LayerStack.add();
    await press('#glue-copy');
    expect(kinds()).toEqual(['scrap']);
    expect(isRed(inkAt(0.5, 0.5))).toBe(true);
    $('#discard-scrap').click();
    expect(panel()).toBe(false);
    expect(kinds()).toEqual(['scrap']);
  });

  test('is glued down where it lies by the next cut', async () => {
    await cut();
    take('cut');
    drag([[0.2, 0.42], [0.35, 0.42], [0.35, 0.58], [0.2, 0.58], [0.2, 0.44]]);
    await waitFor(() => expect(kinds()).toEqual(['red', 'cut', 'scrap', 'cut']));
  });

  test('comes and goes with undo and redo', async () => {
    await cut();
    const { undo, redo } = { undo: () => app.History.undo(), redo: () => app.History.redo() };
    await press('#glue');
    undo();
    expect(panel()).toBe(true);
    undo();
    expect(panel()).toBe(false);
    expect(isRed(inkAt(0.5, 0.5))).toBe(true);
    redo();
    expect(panel()).toBe(true);
    expect(inkAt(0.5, 0.5)[3]).toBe(0);
    redo();
    expect(panel()).toBe(false);
    expect(isRed(inkAt(0.5, 0.5))).toBe(true);
    // While something else is loose, that stays.
    undo();
    await press('#glue-copy');
    undo();
    expect(panel()).toBe(true);
  });

  test('has a label, and is in nobody else\'s way', async () => {
    await cut();
    const mesh = app.LoosePiece.group.children[1];
    expect(mesh.visible).toBe(true);
    point('move', onPaper(0.5, 0.5));
    expect($('#hint').textContent).toContain('Loose piece');
    app.LayerStack.layers.forEach((each) => (each.strokes = [...strokes()]));
    app.Replay.start();
    await waitFor(() => expect(app.LoosePiece.group.visible).toBe(false));
    app.Replay.stop();
  });

  test('belongs to the drawing for everything that shows it', async () => {
    fakeStore();
    await cut();
    $('#replay').click();
    expect(kinds()).toEqual(['red', 'cut', 'scrap']);
    // The scissors and the glue stick do it again.
    const finished = countEvents(app.Replay, 'change');
    await waitFor(() => expect(finished).toHaveBeenCalled());
    app.Replay.stop();
    app.History.undo();
    $('#export-form').addEventListener('submit', (event) => event.preventDefault(), { once: true });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    $('#export-form').requestSubmit();
    expect(kinds()).toEqual(['red', 'cut', 'scrap']);
  });
});

test('pieces can be sent, with their secret ink', async () => {
  fakeStore();
  take('secret');
  drag(line());
  await cut();
  await press('#glue');
  const { link } = await sendPlane(layer());
  const { strokes: sent } = await openPlane(`#${link}`);
  expect(sent.map(({ tool }) => tool.split(':')[0])).toEqual(['secret', 'red', 'cut', 'scrap']);
  expect(sent[2].tool).toBe(strokes()[2].tool);
  expect(sent[3].tool).toBe(strokes()[3].tool);
  expect(sent[3].marks).toHaveLength(1);
  expect(isCut(sent[2].tool) && isScrap(sent[3].tool)).toBe(true);
  expect(layer().secret.ctx.getImageData(1024, 717, 1, 1).data[1]).toBeGreaterThan(150);
});
