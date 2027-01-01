import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { scrapNamed, placeOf } from '../../src/scrap.js';
import { nextFrame, pixel, wait, waitFor } from '../unit/helpers.js';
import { $, app, cleanUp, click, onPaper, onScreen, point, startApp } from './start.js';

beforeAll(() => startApp());
beforeEach(() => {
  cleanUp();
  app.LoosePiece.discard();
  $('#message').textContent = '';
});

const strokes = () => app.LayerStack.active.strokes;
const lies = () => $('#scrap').classList.contains('in-use');
/** The size of what is loose, or was glued down last, in pixels. */
const printOf = (stroke) => scrapNamed(placeOf(stroke.tool).name);
const loose = () => app.LayerStack.loose;

/** A photo that is red on its left and blue on its right. */
async function photo(width = 600, height = 400, name = 'photo.png') {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'red';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'blue';
  ctx.fillRect(width / 2, 0, width, height);
  return new File([await new Promise((resolve) => canvas.toBlob(resolve))], name, { type: 'image/png' });
}
function transferOf(...files) {
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  return transfer;
}
function choose(...files) {
  const input = $('#photo-file');
  input.files = transferOf(...files).files;
  input.dispatchEvent(new Event('change'));
}
const slide = (input, value, ...types) => {
  input.value = value;
  for (const type of types) input.dispatchEvent(new Event(type));
};

describe('a photo', () => {
  test('is chosen with a click on the prints or the button, and lies on the paper as a print', async () => {
    const opened = vi.spyOn($('#photo-file'), 'click').mockImplementation(() => {});
    click(onScreen([-3.7, 0.52, 4.75]));
    expect(opened).toHaveBeenCalledOnce();
    expect(app.Drawer.isOpen).toBe(false);
    $('#lay-photo').click();
    expect(opened).toHaveBeenCalledTimes(2);

    choose();
    choose(await photo());
    await waitFor(() => expect(lies()).toBe(true));
    expect($('#message').textContent).toContain('change its size');
    expect($('#size-value').value).toBe('12 cm');
    $('#glue').click();
    await waitFor(() => expect(lies()).toBe(false));
    const { width, height } = printOf(strokes()[0]);
    expect(width / 2048).toBeCloseTo(12 / 29.7, 2);
    expect(width / height).toBeCloseTo(1.5, 1);
    const [left, right, border] = [0.42, 0.58, 0.302].map((x) => pixel(app.LayerStack.active, x, 0.5));
    expect(left[0]).toBeGreaterThan(230);
    expect(left[2]).toBeLessThan(30);
    expect(right[2]).toBeGreaterThan(230);
    expect(Math.min(...border)).toBeGreaterThan(235);
  });

  test('can be printed in another size, which has to fit onto the sheet', async () => {
    choose(await photo(400, 800));
    await waitFor(() => expect(lies()).toBe(true));
    const size = $('#size');
    expect(Number(size.max)).toBe(20);
    const before = printOf(loose()).height;
    slide(size, 20, 'input');
    expect($('#size-value').value).toBe('20 cm');
    expect(printOf(loose()).height).toBe(before);
    slide($('#turn'), 30, 'input');
    slide(size, 20, 'change');
    await waitFor(() => expect(printOf(loose()).height).toBeGreaterThan(before * 1.6));
    expect(printOf(loose()).height).toBeLessThanOrEqual(1434);
    // It lies as it did.
    expect($('#turn').value).toBe('30');

    // Glued down right away, it has the new size.
    slide(size, 5, 'change');
    $('#glue').click();
    await waitFor(() => expect(lies()).toBe(false));
    expect(printOf(strokes()[0]).height).toBeLessThan(before / 2);
    // It can be printed again after undoing that.
    app.History.undo();
    expect($('#size-row').hidden).toBe(false);
    // Nothing comes back when it's gone before it was printed.
    slide(size, 9, 'change');
    app.LoosePiece.discard();
    await wait(300);
    expect(lies()).toBe(false);
  });

  test('can be glued down while a hand is still on it', async () => {
    const failures = vi.fn();
    window.addEventListener('error', failures);
    choose(await photo());
    await waitFor(() => expect(lies()).toBe(true));
    await nextFrame();
    await nextFrame();
    slide($('#size'), 14, 'change');
    $('#glue').click();
    point('down', onPaper(0.5, 0.5));
    await waitFor(() => expect(lies()).toBe(false));
    point('move', onPaper(0.6, 0.6), { buttons: 1 });
    point('up', onPaper(0.6, 0.6));
    expect(failures).not.toHaveBeenCalled();
    expect(placeOf(strokes()[0].tool).x).toBe(1024);
    window.removeEventListener('error', failures);
  });

  test('has only a size if it is one', async () => {
    app.LoosePiece.discard();
    const { x, y } = { x: 0.5, y: 0.5 };
    await app.LoosePiece.cut([[x - 0.1, y - 0.1], [x + 0.1, y - 0.1], [x + 0.1, y + 0.1]].map(([u, v]) => ({ x: u, y: v })));
    expect(lies()).toBe(true);
    expect($('#size-row').hidden).toBe(true);
  });

  test('can be dropped where it should lie, several at once', async () => {
    const drop = (type, transfer, place = onPaper(0.3, 0.7)) => {
      const event = new DragEvent(type, { ...place, dataTransfer: transfer, bubbles: true, cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const files = transferOf(await photo(), await photo(300, 300));
    expect(drop('dragover', files)).toBe(true);
    expect(drop('drop', files)).toBe(true);
    await waitFor(() => expect(strokes()).toHaveLength(1));
    const { x, y } = placeOf(strokes()[0].tool);
    expect(x / 2048).toBeCloseTo(0.3, 1);
    expect(1 - y / 1434).toBeCloseTo(0.7, 1);
    await waitFor(() => expect(printOf(loose()).width).toBe(printOf(loose()).height));

    // Text can be dragged as usual.
    const text = new DataTransfer();
    text.setData('text/plain', 'Hello');
    expect(drop('dragover', text)).toBe(false);
    expect(drop('drop', text)).toBe(false);
  });

  test('can be pasted, but not into the menu', async () => {
    const paste = (transfer) => window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer }));
    const files = transferOf(await photo());
    $('#open-menu').click();
    paste(files);
    const event = new DragEvent('drop', { dataTransfer: files, cancelable: true });
    window.dispatchEvent(event);
    // Otherwise the browser would open the file instead of the desk.
    expect(event.defaultPrevented).toBe(true);
    await wait(300);
    expect(lies()).toBe(false);
    $('#start').click();
    paste(files);
    await waitFor(() => expect(lies()).toBe(true));
    await nextFrame();
  });

  test('that is no picture is refused', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    choose(new File(['Hello'], 'letter.txt', { type: 'text/plain' }));
    await waitFor(() => expect($('#message').textContent).toContain("can't be opened"));
    expect(lies()).toBe(false);
  });
});
