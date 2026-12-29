import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { Sound } from '../../src/sound.js';
import { createSurface } from '../../src/surface.js';
import { pixel } from '../unit/helpers.js';
import { $, app, BESIDE_PAPER, cleanUp, drag, line, onPaper, onScreen, point, startApp, take } from './start.js';

let downloads;
beforeAll(() => startApp());
beforeEach(() => {
  cleanUp();
  downloads = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    downloads.push({ name: this.download, url: this.href });
  });
});

const layers = () => app.LayerStack.layers;
const rows = () => [...document.querySelectorAll('#layer-list li')];
const draw = (y, tool = 'red') => {
  take(tool);
  drag(line(y));
  app.Toolbox.putAway();
};
const downloaded = async () => (await fetch(downloads[0].url)).blob();

describe('the list of layers', () => {
  test('adds, selects and deletes layers', () => {
    $('#add-layer').click();
    expect(rows()).toHaveLength(2);
    const [first, second] = layers();
    rows()[0].querySelector('.select').click();
    expect(app.LayerStack.active).toBe(first);
    expect(rows()[0].querySelector('.select').ariaPressed).toBe('true');
    rows()[1].querySelector('.delete').click();
    expect(layers()).toEqual([first]);
    expect(rows()[0].querySelector('.delete').disabled).toBe(true);

    const undo = $('#undo-delete');
    expect(undo.hidden).toBe(false);
    expect(undo.title).toContain(second.name);
    undo.click();
    expect(layers()).toEqual([first, second]);
  });

  test('puts a layer back between the others', () => {
    $('#add-layer').click();
    $('#add-layer').click();
    const names = rows().map((row) => row.textContent.trim());
    rows()[1].querySelector('.delete').click();
    $('#undo-delete').click();
    expect(rows().map((row) => row.textContent.trim())).toEqual(names);
  });

  test('renames layers', () => {
    const [row] = rows();
    const [select, input] = [row.querySelector('.select'), row.querySelector('input')];
    const press = (key) => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    const [layer] = layers();

    row.querySelector('.rename').click();
    expect(input.hidden).toBe(false);
    input.value = '  Sky ';
    press('S');
    press('Enter');
    expect(layer.name).toBe('Sky');
    expect(select.textContent).toBe('Sky');
    expect(document.activeElement).toBe(select);

    select.dispatchEvent(new MouseEvent('dblclick'));
    input.value = 'Sea';
    press('Escape');
    expect(layer.name).toBe('Sky');

    row.querySelector('.rename').click();
    input.value = '   ';
    input.dispatchEvent(new FocusEvent('blur'));
    expect(layer.name).toBe('Sky');
    expect(input.hidden).toBe(true);
  });
});

describe('tools', () => {
  test('can be taken with buttons', () => {
    const button = $('[data-tool="eraser"]');
    button.click();
    expect(app.Toolbox.active.name).toBe('eraser');
    expect(button.ariaPressed).toBe('true');
    button.click();
    expect(app.Toolbox.active).toBeNull();
  });

  test('the lamp and the sound can be switched', () => {
    const lamp = $('#desk-lamp');
    const { on } = app.Light;
    expect(lamp.checked).toBe(on);
    lamp.click();
    expect(app.Light.on).toBe(!on);
    app.Light.toggle();
    expect(lamp.checked).toBe(on);

    $('#sound').click();
    expect(localStorage.getItem('sound')).toBe('off');
    $('#sound').click();
    expect(localStorage.getItem('sound')).toBe('on');
  });

  test('the desk lamp can be clicked', () => {
    const { on } = app.Light;
    const { x, y, z } = app.Light.things[1].object.parent.position;
    point('down', onScreen([x, y, z]));
    expect(app.Light.on).toBe(!on);
  });

  test('a drawing can be cleared', () => {
    draw(0.5);
    $('#clear-layer').click();
    expect(app.LayerStack.active.strokes).toEqual([]);
  });
});

describe('undo and redo', () => {
  const press = (key, { target = window, ...options } = {}) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, ...options }));
  const count = () => app.LayerStack.active.strokes.length;

  test('have buttons', () => {
    const [undo, redo] = [$('#tools .undo'), $('#tools .redo')];
    draw(0.5);
    expect(undo.disabled).toBe(false);
    undo.click();
    expect(count()).toBe(0);
    expect(redo.disabled).toBe(false);
    redo.click();
    expect(count()).toBe(1);
  });

  test('have shortcuts', () => {
    draw(0.5);
    press('z');
    expect(count()).toBe(0);
    press('Z', { shiftKey: true });
    expect(count()).toBe(1);
    press('z', { ctrlKey: false, metaKey: true });
    expect(count()).toBe(0);
    press('y');
    expect(count()).toBe(1);
  });

  test('leave other shortcuts and text fields alone', () => {
    draw(0.5);
    press('z', { ctrlKey: false });
    press('z', { altKey: true });
    press('a');
    press('z', { target: $('#layer-list input') });
    document.body.classList.add('in-menu');
    press('z');
    document.body.classList.remove('in-menu');
    expect(count()).toBe(1);
  });
});

describe('exporting an image', () => {
  const submit = () => $('#export-form').requestSubmit();
  const button = () => $('#export-form button');

  test('downloads it under the name of the layer', async () => {
    draw(0.5);
    app.LayerStack.rename(app.LayerStack.active, 'My  sky');
    submit();
    expect(button().disabled).toBe(true);
    await vi.waitFor(() => expect(downloads).toHaveLength(1), 9000);
    expect(downloads[0].name).toBe('My_sky.png');
    const image = await createImageBitmap(await downloaded());
    expect(image.width).toBe(2048);
    const surface = createSurface(image);
    surface.ctx.drawImage(image, 0, 0);
    expect(pixel(surface, 0.5, 0.5)[1]).toBeLessThan(100);
    await vi.waitFor(() => expect(button().disabled).toBe(false));
  });

  test('works without a name, and as a JPG', async () => {
    app.LayerStack.active.name = ' ';
    $('[name="format"]').value = 'jpg';
    submit();
    await vi.waitFor(() => expect(downloads).toHaveLength(1), 9000);
    expect(downloads[0].name).toBe('drawing.jpg');
    expect((await downloaded()).type).toBe('image/jpeg');
  });

  test('says what went wrong', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(null));
    submit();
    await vi.waitFor(() => expect($('#export-error').hidden).toBe(false));
    expect($('#export-error').textContent).toContain('smaller scale');
    expect(downloads).toHaveLength(0);
  });

  test('cleans up after a while', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const { setTimeout } = window;
    vi.spyOn(window, 'setTimeout').mockImplementation((callback, delay) => setTimeout(callback, delay === 10_000 ? 0 : delay));
    submit();
    await vi.waitFor(() => expect(revoke).toHaveBeenCalled(), 9000);
  });
});

describe('playback', () => {
  const [play, replay] = [() => $('#play'), () => $('#replay')];
  const message = () => $('#player-message').textContent;

  test('needs something to play', () => {
    expect(play().disabled).toBe(true);
    expect(replay().disabled).toBe(true);
    expect(message()).toContain('Draw something');
    draw(0.5);
    expect(replay().disabled).toBe(false);
    expect(message()).toBe('');
  });

  test('plays the flipbook at the chosen speed', async () => {
    draw(0.5);
    $('#add-layer').click();
    draw(0.7);
    const speed = $('#speed');
    speed.value = 24;
    speed.dispatchEvent(new Event('input'));
    expect(app.Flipbook.speed).toBe(24);
    expect($('#speed-value').value).toBe('24/s');

    const { active } = app.LayerStack;
    play().click();
    expect(play().textContent).toContain('Pause');
    await vi.waitFor(() => expect(app.LayerStack.active).not.toBe(active), 5000);
    play().click();
    expect(app.Flipbook.playing).toBe(false);
  });

  test('shows onion skin', () => {
    $('#onion-skin').click();
    expect(app.Flipbook.onionSkin).toBe(true);
    $('#onion-skin').click();
    expect(app.Flipbook.onionSkin).toBe(false);
  });

  test('replays a drawing, with sound', async () => {
    draw(0.5);
    const rub = vi.spyOn(Sound.prototype, 'rub');
    replay().click();
    expect(replay().textContent).toContain('Stop');
    await vi.waitFor(() => expect(app.Replay.mode).toBeNull(), 15_000);
    expect(replay().textContent).toContain('Replay');
    expect(rub).toHaveBeenCalledWith('red', expect.any(Number));
  });

  test('stops a replay when asked to', () => {
    draw(0.5);
    replay().click();
    replay().click();
    expect(app.Replay.mode).toBeNull();
  });

  test('saves the flipbook as a video', async () => {
    draw(0.5);
    $('#add-layer').click();
    draw(0.7);
    $('#speed').value = 24;
    $('#speed').dispatchEvent(new Event('input'));
    $('#save-flipbook').click();
    expect(play().disabled).toBe(true);
    await vi.waitFor(() => expect(message()).toContain('%'), 9000);
    await vi.waitFor(() => expect(downloads).toHaveLength(1), 15_000);
    expect(downloads[0].name).toMatch(/^flipbook\.(webm|mp4)$/);
    await vi.waitFor(() => expect(play().disabled).toBe(false));
    expect(message()).toBe('');
  });

  test('saves a replay as a video', async () => {
    draw(0.5);
    vi.spyOn(app.Replay, 'videoSeconds', 'get').mockReturnValue(0.2);
    $('#save-replay').click();
    await vi.waitFor(() => expect(downloads).toHaveLength(1), 15_000);
    expect(downloads[0].name).toMatch(/^replay\./);
    await vi.waitFor(() => expect(app.Replay.mode).toBeNull());
  });

  test('can stop saving a replay with a click', async () => {
    draw(0.5);
    $('#save-replay').click();
    await vi.waitFor(() => expect(message()).toContain('Click the desk to cancel'), 9000);
    point('down', onPaper(0.5, 0.5));
    await vi.waitFor(() => expect(message()).toBe('Saving was cancelled.'), 9000);
    expect(downloads).toHaveLength(0);
  });

  test('says so if a video cannot be saved', async () => {
    draw(0.5);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { VideoEncoder } = window;
    delete window.VideoEncoder;
    $('#save-replay').click();
    await vi.waitFor(() => expect(message()).toContain("can't create videos"), 9000);
    window.VideoEncoder = VideoEncoder;
  });
});

describe('sharing', () => {
  const link = () => $('#share-link');
  const copy = () => $('#copy-link');
  const send = async () => {
    $('#send-plane').click();
    await vi.waitFor(() => expect($('#share').open).toBe(true), 9000);
  };

  test('makes a link that contains the drawing', async () => {
    expect($('#send-plane').disabled).toBe(true);
    draw(0.5);
    await send();
    expect(link().value).toContain('#plane=1.');
    expect($('#share-note').hidden).toBe(true);
    $('#close-share').click();
    expect($('#share').open).toBe(false);
  });

  test('mentions secret ink and long links', async () => {
    draw(0.5, 'secret');
    take('eraser');
    for (let i = 0; i < 12; i++) {
      drag(Array.from({ length: 60 }, () => [0.1 + Math.random() * 0.8, 0.1 + Math.random() * 0.8]));
    }
    await send();
    expect($('#share-note').textContent).toMatch(/secret ink.*long/);
    $('#close-share').click();
  });

  test('refuses drawings that are too large', async () => {
    draw(0.5);
    const { marks } = app.LayerStack.active.strokes[0];
    const random = () => marks[0].from.clone().set(Math.random(), Math.random());
    app.LayerStack.active.strokes[0].marks = Array.from({ length: 15_000 }, () => ({ ...marks[0], from: random(), to: random() }));
    $('#send-plane').click();
    await vi.waitFor(() => expect($('#plane-error').hidden).toBe(false), 9000);
    expect($('#share').open).toBe(false);
  });

  test('copies the link, or helps to do it', async () => {
    draw(0.5);
    await send();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    copy().click();
    await vi.waitFor(() => expect(copy().textContent).toBe('Copied'));
    expect(write).toHaveBeenCalledWith(link().value);
    write.mockRejectedValue(new Error('Not allowed'));
    copy().click();
    await vi.waitFor(() => expect(copy().textContent).toContain('Ctrl+C'));
    $('#close-share').click();
  });

  test('can use the share sheet of the system', async () => {
    navigator.share ??= () => {};
    const share = vi.spyOn(navigator, 'share').mockRejectedValue(new Error('Closed'));
    $('#share-link-with').click();
    expect(share.mock.calls[0][0].url).toBe(link().value);
  });
});

describe('small screens', () => {
  test('show one panel at a time', () => {
    const [layersTab, playerTab] = document.querySelectorAll('#tabs [aria-controls]');
    layersTab.click();
    expect($('#layers').classList).toContain('open');
    playerTab.click();
    expect($('#layers').classList).not.toContain('open');
    expect($('#player').classList).toContain('open');
    playerTab.click();
    expect($('#player').classList).not.toContain('open');
    layersTab.click();
    point('down', BESIDE_PAPER);
    expect(layersTab.ariaExpanded).toBe('false');
  });
});

test('the menu covers the desk, and leads back to it', () => {
  $('#open-menu').click();
  expect($('#menu').hidden).toBe(false);
  expect($('#layers').inert).toBe(true);
  $('#start').click();
  expect($('#menu').hidden).toBe(true);
  expect($('#layers').inert).toBe(false);
  expect($('#start').textContent).toBe('Continue drawing');
});

test('the note about saving follows the storage', () => {
  expect($('#storage-note').textContent).toContain('Saved');
  app.Storage.state = 'elsewhere';
  app.Storage.dispatchEvent(new Event('change'));
  expect($('#storage-note').textContent).toContain('another tab');
  app.Storage.state = 'saved';
  app.Storage.dispatchEvent(new Event('change'));
});
