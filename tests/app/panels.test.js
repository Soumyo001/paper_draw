import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { findReply } from '../../src/post.js';
import { Sound } from '../../src/sound.js';
import { createSurface } from '../../src/surface.js';
import { addPlate } from '../../src/plates.js';
import { fakeStore, pixel, wait, waitFor } from '../unit/helpers.js';
import { $, app, BESIDE_PAPER, CHEST, cleanUp, click, drag, line, onPaper, onScreen, point, startApp, take } from './start.js';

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

describe('mixing ink', () => {
  const panel = () => $('#ink');
  const drip = (ink) => panel().querySelector(`[data-ink="${ink}"]`).click();
  const swatches = () => [...document.querySelectorAll('#recent button')].filter(({ hidden }) => !hidden);

  test('has a panel while the mixing pen is in hand', () => {
    expect(getComputedStyle(panel()).display).toBe('none');
    $('[data-tool="mixed"]').click();
    expect(getComputedStyle(panel()).display).toBe('grid');
    $('[data-tool="red"]').click();
    expect(getComputedStyle(panel()).display).toBe('none');
  });

  test('works with buttons, which say what is in the inkwell', () => {
    $('#rinse').click();
    expect($('#mixture').value).toBe('Empty');
    expect($('#rinse').disabled).toBe(true);
    for (const ink of ['yellow', 'blue', 'yellow']) drip(ink);
    expect($('#mixture').value).toBe('2 yellow, 1 blue');
    expect(document.body.style.getPropertyValue('--mixed')).toBe(app.Mixture.color);
    expect($('#rinse').disabled).toBe(false);
  });

  test('brings back what was used before', () => {
    app.Mixture.pour({ red: 2, water: 1 });
    draw(0.5, 'mixed');
    const { color } = app.Mixture;
    $('#rinse').click();
    const [latest] = swatches();
    expect(latest.title).toBe('Mix 2 red, 1 water again');
    latest.click();
    expect(app.Mixture.color).toBe(color);
  });

  test('stops when the inkwell is full', () => {
    app.Mixture.pour({ red: 24 });
    drip('blue');
    expect(app.Mixture.drops).toEqual({ red: 24 });
    expect($('#message').textContent).toContain('full');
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
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].name).toBe('My_sky.png');
    const image = await createImageBitmap(await downloaded());
    expect(image.width).toBe(2048);
    const surface = createSurface(image);
    surface.ctx.drawImage(image, 0, 0);
    expect(pixel(surface, 0.5, 0.5)[1]).toBeLessThan(100);
    await waitFor(() => expect(button().disabled).toBe(false));
  });

  test('works without a name, and as a JPG', async () => {
    app.LayerStack.active.name = ' ';
    $('[name="format"]').value = 'jpg';
    submit();
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].name).toBe('drawing.jpg');
    expect((await downloaded()).type).toBe('image/jpeg');
  });

  test('says what went wrong', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(null));
    submit();
    await waitFor(() => expect($('#export-error').hidden).toBe(false));
    expect($('#export-error').textContent).toContain('smaller scale');
    expect(downloads).toHaveLength(0);
  });

  test('cleans up after a while', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    const { setTimeout } = window;
    vi.spyOn(window, 'setTimeout').mockImplementation((callback, delay) => setTimeout(callback, delay === 10_000 ? 0 : delay));
    submit();
    await waitFor(() => expect(revoke).toHaveBeenCalled());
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
    await waitFor(() => expect(app.LayerStack.active).not.toBe(active));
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
    await waitFor(() => expect(app.Replay.mode).toBeNull());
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
    await waitFor(() => expect(message()).toContain('%'));
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].name).toMatch(/^flipbook\.(webm|mp4)$/);
    await waitFor(() => expect(play().disabled).toBe(false));
    expect(message()).toBe('');
  });

  test('saves a replay as a video', async () => {
    draw(0.5);
    // Two frames are enough, as each takes about a second without a graphics card.
    vi.spyOn(app.Replay, 'videoSeconds', 'get').mockReturnValue(0.05);
    $('#save-replay').click();
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0].name).toMatch(/^replay\./);
    await waitFor(() => expect(app.Replay.mode).toBeNull());
  });

  test('can stop saving a replay with a click', async () => {
    draw(0.5);
    $('#save-replay').click();
    await waitFor(() => expect(message()).toContain('Click the desk to cancel'));
    point('down', onPaper(0.5, 0.5));
    await waitFor(() => expect(message()).toBe('Saving was cancelled.'));
    expect(downloads).toHaveLength(0);
  });

  test('says so if a video cannot be saved', async () => {
    draw(0.5);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { VideoEncoder } = window;
    delete window.VideoEncoder;
    $('#save-replay').click();
    await waitFor(() => expect(message()).toContain("can't create videos"));
    window.VideoEncoder = VideoEncoder;
  });
});

describe('sharing', () => {
  const link = () => $('#share-link');
  const copy = () => $('#copy-link');
  const send = async () => {
    $('#send-plane').click();
    await waitFor(() => expect($('#share').open).toBe(true));
  };

  let trouble;
  beforeEach(() => {
    trouble = {};
    fakeStore(trouble);
  });

  test('makes a short link', async () => {
    expect($('#send-plane').disabled).toBe(true);
    draw(0.5);
    $('#send-plane').click();
    // One click is enough.
    expect($('#send-plane').disabled).toBe(true);
    await waitFor(() => expect($('#share').open).toBe(true));
    expect(link().value).toMatch(/#plane=2\.[\w-]{12}\.[\w-]{22}$/);
    expect($('#share-privacy').hidden).toBe(false);
    expect($('#share-return').hidden).toBe(false);
    expect($('#share-reply').hidden).toBe(true);
    expect($('#send-reply').hidden).toBe(true);
    expect($('#share-unstored').hidden).toBe(true);
    expect($('#share-secret').hidden).toBe(true);
    expect($('#send-plane').disabled).toBe(false);
    $('#close-share').click();
    expect($('#share').open).toBe(false);
  });

  test('mentions secret ink', async () => {
    draw(0.5, 'secret');
    await send();
    expect($('#share-secret').hidden).toBe(false);
    $('#close-share').click();
  });

  test('says so if the drawing had to go into the link', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    trouble.status = 500;
    draw(0.5);
    await send();
    expect(link().value).toContain('#plane=1.');
    expect($('#share-privacy').hidden).toBe(true);
    expect($('#share-unstored').hidden).toBe(false);
    expect($('#share-return').hidden).toBe(true);
    $('#close-share').click();
  });

  test('sends a layer back to where it came from', async () => {
    const key = 'AAAAAAAAAAAAAAAAAAAAAA';
    app.LayerStack.active.origin = key;
    app.LayerStack.select(app.LayerStack.active);
    expect($('#send-reply').hidden).toBe(false);
    expect($('#send-reply').disabled).toBe(true);
    draw(0.5);
    $('#send-reply').click();
    await waitFor(() => expect($('#share').open).toBe(true));
    expect(link().value).toContain('#plane=3.');
    expect($('#share-reply').hidden).toBe(false);
    expect($('#share-return').hidden).toBe(true);
    expect($('#share-privacy').hidden).toBe(true);
    expect((await findReply(key, 1)).name).toBe(app.LayerStack.active.name);
    $('#close-share').click();
  });

  test('refuses drawings that are too large', async () => {
    draw(0.5);
    const { marks } = app.LayerStack.active.strokes[0];
    const random = () => marks[0].from.clone().set(Math.random(), Math.random());
    app.LayerStack.active.strokes[0].marks = Array.from({ length: 15_000 }, () => ({ ...marks[0], from: random(), to: random() }));
    $('#send-plane').click();
    await waitFor(() => expect($('#plane-error').hidden).toBe(false));
    expect($('#plane-error').textContent).toContain('too much detail');
    expect($('#share').open).toBe(false);
    expect($('#send-plane').disabled).toBe(false);
  });

  test('copies the link, or helps to do it', async () => {
    draw(0.5);
    await send();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    copy().click();
    await waitFor(() => expect(copy().textContent).toBe('Copied'));
    expect(write).toHaveBeenCalledWith(link().value);
    write.mockRejectedValue(new Error('Not allowed'));
    copy().click();
    await waitFor(() => expect(copy().textContent).toContain('Ctrl+C'));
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
    const [layersTab, playerTab] = ['layers', 'player'].map((name) => $(`#tabs [aria-controls="${name}"]`));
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

describe('the drawer', () => {
  const panel = () => $('#drawer');
  const choices = () => [...document.querySelectorAll('#things .choose')];
  const choice = (label) => choices().find(({ title }) => title.startsWith(label));

  /** Chooses a file for a picture of one's own. */
  function upload(...files) {
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    $('#own-picture').files = transfer.files;
    $('#own-picture').dispatchEvent(new Event('change'));
  }
  const square = (x) =>
    new File([`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><path d="M${x} 9h9v9h-9z"/></svg>`], 'x.svg', {
      type: 'image/svg+xml',
    });

  test('opens on the desk or from its tab, and closes with a click elsewhere', () => {
    const tab = $('#tabs [aria-controls="drawer"]');
    click(CHEST);
    expect(panel().classList).toContain('open');
    expect(tab.ariaExpanded).toBe('true');
    click(CHEST);
    expect(panel().classList).not.toContain('open');
    tab.click();
    expect(app.Drawer.isOpen).toBe(true);
    click(BESIDE_PAPER);
    expect(app.Drawer.isOpen).toBe(false);
    expect(tab.ariaExpanded).toBe('false');
    tab.click();
    $('#tabs [aria-controls="layers"]').click();
    expect(app.Drawer.isOpen).toBe(false);
    $('#tabs [aria-controls="layers"]').click();
  });

  test('gives things to the hand, and takes back what was in it', () => {
    app.Toolbox.take(app.Toolbox.toolNamed('red'));
    app.Drawer.toggle();
    expect(app.Toolbox.active).toBeNull();
    expect(choices()).toHaveLength(16);
    choice('Shell').click();
    expect(app.Toolbox.active.name).toBe('shell');
    expect(app.Drawer.isOpen).toBe(false);

    click(onPaper(0.5, 0.5));
    app.Drawer.toggle();
    expect(choice('Shell').ariaPressed).toBe('true');
    expect(choice('Shell').title).toContain('take it out');
    expect(choice('Fern').ariaPressed).toBe('false');
    choice('Shell').click();
    expect(app.Toolbox.under).toEqual([]);
  });

  test("holds people's own pictures", async () => {
    const opened = vi.spyOn($('#own-picture'), 'click').mockImplementation(() => {});
    $('#add-picture').click();
    expect(opened).toHaveBeenCalled();

    app.Drawer.toggle();
    upload(square(9));
    await waitFor(() => expect(app.Toolbox.holdsThing).toBe(true));
    const { name } = app.Toolbox.active;
    expect(name).toMatch(/^own-/);
    // Choosing it once more doesn't put it back.
    upload(square(9));
    await wait(200);
    expect(app.Toolbox.active.name).toBe(name);
    click(onPaper(0.5, 0.5));

    app.Drawer.toggle();
    expect(choices()).toHaveLength(17);
    const remove = choice('Your picture').parentElement.querySelector('.remove');
    expect(remove.hidden).toBe(false);
    expect(choice('Coin').parentElement.querySelector('.remove').hidden).toBe(true);
    remove.click();
    expect(app.Toolbox.under).toEqual([]);
    expect(app.Toolbox.active).toBeNull();
    expect(choices()).toHaveLength(16);
    // Removing it also works when it isn't in use.
    app.Collection.add(name);
    choice('Your picture').parentElement.querySelector('.remove').click();
    expect(choices()).toHaveLength(16);
  });

  test('says what is wrong with a picture, and when it is full', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    upload();
    upload(new File(['Hello'], 'x.png', { type: 'image/png' }));
    await waitFor(() => expect($('#message').textContent).toContain("can't be opened"));
    expect(app.Collection.names).toEqual([]);

    app.Drawer.toggle();
    expect($('#add-picture').disabled).toBe(false);
    const names = [];
    for (let i = 0; i < 12; i++) names.push(await addPlate({ photo: false, width: 1, height: 1, levels: new Uint8Array([i]) }));
    app.Collection.set(names);
    expect($('#add-picture').disabled).toBe(true);
    expect($('#add-picture').title).toContain('room for 12');
    app.Collection.set([]);
  });
});
