import { say } from './message.js';
import { colorOf, describe } from './mixture.js';
import { momentOf } from './letters.js';
import { expectReply } from './mailbox.js';
import { addPlate, carve, MAX_PLATES } from './plates.js';
import { PALETTE } from './paint.js';
import { sendLetter, sendPlane } from './post.js';
import { THINGS } from './relief.js';
import { drawThing, labelOf } from './things.js';

const $ = (selector, root = document) => root.querySelector(selector);

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function setupLayerPanel(layers, bin) {
  const list = $('#layer-list');
  const template = $('#layer-row');

  /** Rows are reused between renders, which keeps focus and scroll position. */
  const rows = new WeakMap();

  function createRow(layer) {
    const row = template.content.firstElementChild.cloneNode(true);
    const select = $('.select', row);
    const name = $('input', row);
    select.textContent = layer.name;

    function startRename() {
      name.value = layer.name;
      select.hidden = true;
      name.hidden = false;
      name.select();
    }

    function finishRename({ save, refocus }) {
      if (name.hidden) return;
      if (save && name.value.trim()) layers.rename(layer, name.value.trim());
      select.textContent = layer.name;
      select.hidden = false;
      name.hidden = true;
      if (refocus) select.focus();
    }

    select.addEventListener('click', () => layers.select(layer));
    select.addEventListener('dblclick', startRename);
    $('.rename', row).addEventListener('click', startRename);
    $('.delete', row).addEventListener('click', () => layers.remove(layer));
    name.addEventListener('blur', () => finishRename({ save: true }));
    name.addEventListener('keydown', ({ key }) => {
      if (key === 'Enter') finishRename({ save: true, refocus: true });
      if (key === 'Escape') finishRename({ save: false, refocus: true });
    });

    rows.set(layer, row);
    return row;
  }

  function render() {
    const current = layers.layers.map((layer) => rows.get(layer) ?? createRow(layer));
    for (const row of [...list.children]) if (!current.includes(row)) row.remove();
    current.forEach((row, i) => {
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
    });

    layers.layers.forEach((layer, i) => {
      $('.select', current[i]).ariaPressed = String(layer === layers.active);
      $('.delete', current[i]).disabled = current.length === 1;
    });
    rows.get(layers.active).scrollIntoView({ block: 'nearest' });
  }
  layers.addEventListener('change', render);
  render();

  $('#add-layer').addEventListener('click', () => layers.add());

  const undo = $('#undo-delete');
  bin.addEventListener('change', () => {
    undo.hidden = !bin.newest;
    if (bin.newest) undo.title = `Take “${bin.newest.name}” out of the bin`;
  });
  undo.addEventListener('click', () => bin.takeOut());
}

function setupToolsPanel(layers, paper) {
  $('#clear-layer').addEventListener('click', () => layers.clearActive());

  const form = $('#export-form');
  const button = $('button', form);
  const message = $('#export-error');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { format, scale } = Object.fromEntries(new FormData(form));
    const filename = `${layers.active.name.trim().replace(/\s+/g, '_') || 'drawing'}.${format}`;

    button.disabled = true;
    message.hidden = true;
    try {
      download(await paper.toBlob(format === 'png' ? 'image/png' : 'image/jpeg', Number(scale)), filename);
    } catch (error) {
      message.textContent = error.message;
      message.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}

const VIDEO_FRAME_RATE = 30;

function setupPlayer({ flipbook, replay, paper, drawReplayFrame }) {
  const play = $('#play');
  const saveFlipbook = $('#save-flipbook');
  const replayButton = $('#replay');
  const saveReplay = $('#save-replay');
  const message = $('#player-message');
  let saving = false;

  function render() {
    play.disabled = !flipbook.ready || saving;
    play.classList.toggle('playing', flipbook.playing);
    $('span', play).textContent = flipbook.playing ? 'Pause' : 'Play';
    saveFlipbook.disabled = !flipbook.ready || saving;

    replayButton.disabled = !replay.ready || saving;
    replayButton.classList.toggle('playing', replay.mode === 'playing');
    $('span', replayButton).textContent = replay.mode === 'playing' ? 'Stop' : 'Replay';
    saveReplay.disabled = !replay.ready || saving;

    if (saving) return;
    const idle = !replay.ready && !flipbook.ready;
    message.textContent = idle ? 'Draw something to replay it. Draw on two layers for a flipbook.' : '';
  }
  flipbook.addEventListener('change', render);
  replay.addEventListener('change', render);
  render();

  play.addEventListener('click', () => {
    if (flipbook.playing) return flipbook.pause();
    replay.stop();
    flipbook.play();
  });

  replayButton.addEventListener('click', () => {
    if (replay.mode) return replay.stop();
    flipbook.pause();
    replay.start();
  });

  const speed = $('#speed');
  speed.value = flipbook.speed;
  function showSpeed() {
    flipbook.speed = speed.valueAsNumber;
    $('#speed-value').value = `${speed.value}/s`;
  }
  speed.addEventListener('input', showSpeed);
  showSpeed();

  $('#onion-skin').addEventListener('change', ({ target }) => (flipbook.onionSkin = target.checked));

  async function save(name, film, hint = '') {
    saving = true;
    render();
    let result = '';
    try {
      // The encoder is large and rarely needed, so it's loaded on demand.
      const { createVideo } = await import('./video.js');
      const video = await createVideo({
        ...film,
        onProgress: (fraction) => (message.textContent = `Saving video… ${Math.round(fraction * 100)}%${hint}`),
      });
      if (video) download(video.blob, `${name}.${video.extension}`);
      else result = 'Saving was cancelled.';
    } catch (error) {
      console.error(error);
      result = error.message;
    }
    // Before the result is shown, as the message is cleared when a replay stops.
    replay.stop();
    saving = false;
    render();
    if (result) message.textContent = result;
  }

  saveFlipbook.addEventListener('click', () => {
    const { frameRate, frameCount, pageAt } = flipbook.film;
    const drawFrame = (ctx, i, width, height) => paper.drawPage(ctx, pageAt(i), width, height);
    save('flipbook', { frameRate, frameCount, drawFrame });
  });

  saveReplay.addEventListener('click', () => {
    flipbook.pause();
    replay.stop();
    replay.start('saving');
    save(
      'replay',
      {
        frameRate: VIDEO_FRAME_RATE,
        frameCount: Math.ceil(replay.videoSeconds * VIDEO_FRAME_RATE),
        drawFrame(ctx, i, width, height) {
          if (replay.mode !== 'saving') return false;
          drawReplayFrame(ctx, i / VIDEO_FRAME_RATE, width, height);
        },
      },
      ' Click the desk to cancel.',
    );
  });
}

/**
 * On small screens the panels are closed until their tab is tapped, one at a time. The panel
 * of the drawer works like this on every screen, as the drawer can be opened on the desk too.
 */
function setupTabs({ canvas, drawer, plane, rack }) {
  const tabs = [...document.querySelectorAll('#tabs [aria-controls]')];
  const drawerTab = $('#tabs [aria-controls="drawer"]');

  function open(tab) {
    for (const other of tabs) {
      other.ariaExpanded = String(other === tab);
      $(`#${other.getAttribute('aria-controls')}`).classList.toggle('open', other === tab);
    }
    drawer.toggle(tab === drawerTab);
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => open(tab.ariaExpanded === 'true' ? null : tab));
  }
  drawer.addEventListener('change', () => {
    if (drawer.isOpen !== (drawerTab.ariaExpanded === 'true')) open(drawer.isOpen ? drawerTab : null);
  });
  // The drawer closes itself, unless it was clicked.
  canvas.addEventListener('pointerdown', () => !drawer.isOpen && open(null));
  // On small screens, a panel would hide what was started from it.
  for (const show of [plane, rack]) show.addEventListener('change', () => show.busy && !drawer.isOpen && open(null));
}

/** The things in the drawer as pictures to choose from, and people's own. */
function setupDrawer({ drawer, collection, toolbox, replay }) {
  const list = $('#things');
  const template = $('#thing');
  const picture = $('#own-picture');
  const add = $('#add-picture');
  const PIXELS = 128;
  const tiles = new Map();

  function take(name) {
    replay.stop();
    toolbox.take(toolbox.toolNamed(name));
    drawer.toggle(false);
  }

  function createTile(name) {
    const tile = template.content.firstElementChild.cloneNode(true);
    const choose = $('.choose', tile);
    choose.append(drawThing(name, PIXELS));
    choose.addEventListener('click', () => take(name));
    const remove = $('.remove', tile);
    remove.hidden = name in THINGS;
    remove.addEventListener('click', () => {
      // It can't stay under the paper when it's gone from the drawer.
      if (toolbox.under.some((thing) => thing.name === name)) toolbox.take(toolbox.toolNamed(name));
      toolbox.putAway();
      collection.remove(name);
    });
    tiles.set(name, tile);
    return tile;
  }

  function render() {
    if (!drawer.isOpen) return;
    const names = [...Object.keys(THINGS), ...collection.names];
    list.replaceChildren(...names.map((name) => tiles.get(name) ?? createTile(name)), $('#add-tile'));
    const under = toolbox.under.map(({ name }) => name);
    for (const name of names) {
      const choose = $('.choose', tiles.get(name));
      choose.ariaPressed = String(under.includes(name));
      choose.title = under.includes(name) ? `${labelOf(name)}: take it out from under the paper` : labelOf(name);
      choose.ariaLabel = choose.title;
    }
    add.disabled = collection.isFull;
    add.title = collection.isFull ? `There is room for ${MAX_PLATES} pictures. Remove one first.` : 'Add a picture of your own';
  }
  for (const target of [drawer, collection, toolbox]) target.addEventListener('change', render);
  // What is in hand would be in the way.
  drawer.addEventListener('change', () => drawer.isOpen && toolbox.putAway());

  add.addEventListener('click', () => picture.click());
  picture.addEventListener('change', async () => {
    const [file] = picture.files;
    // The same picture can be chosen again after it was removed.
    picture.value = '';
    if (!file) return;
    try {
      const name = await addPlate(await carve(file));
      collection.add(name);
      if (toolbox.active?.name !== name) take(name);
    } catch (error) {
      console.error(error);
      say(error.message);
    }
  });
}

/** Buttons for the tools, for screens where the pens in the holder are too small to tap. */
function setupToolButtons({ toolbox, instruments, replay }) {
  const buttons = [...document.querySelectorAll('#tool-buttons [data-tool]')];
  const toolOf = (button) => toolbox.toolNamed(button.dataset.tool);

  function render() {
    for (const button of buttons) button.ariaPressed = String(toolbox.active === toolOf(button));
  }
  toolbox.addEventListener('change', render);
  render();

  for (const button of buttons) {
    button.addEventListener('click', () => {
      replay.stop();
      toolbox.take(toolOf(button));
    });
  }

  // The ruler and the compass aren't in hand, but lie on the paper beside the tools.
  $('#lay-photo').addEventListener('click', () => $('#photo-file').click());
  for (const button of document.querySelectorAll('#tool-buttons [data-instrument]')) {
    const { instrument } = button.dataset;
    const show = () => (button.ariaPressed = String(instruments.isOut(instrument)));
    instruments.addEventListener('change', show);
    show();
    button.addEventListener('click', () => {
      replay.stop();
      instruments.toggle(instrument);
    });
  }
}

/** The colours of the art supplies, which are there while one of them is in hand. */
function setupPalette(toolbox) {
  const panel = $('#palette');
  const swatches = [...document.querySelectorAll('#palette [data-color]')];
  // A pencil isn't black, but has graphite.
  const colorOfSwatch = ({ dataset }) => (dataset.color === 'black' && toolbox.active.name === 'pencil' ? null : PALETTE[dataset.color]);

  for (const swatch of swatches) {
    swatch.style.setProperty('--paint', PALETTE[swatch.dataset.color]);
    swatch.addEventListener('click', () => toolbox.recolor(colorOfSwatch(swatch)));
  }

  function render() {
    // On small screens, the buttons of the tools show their colours.
    for (const button of document.querySelectorAll('#tool-buttons .paint')) {
      button.style.setProperty('--paint', toolbox.toolNamed(button.dataset.tool).color ?? '');
    }
    panel.classList.toggle('in-use', toolbox.hasColors);
    if (!toolbox.hasColors) return;
    for (const swatch of swatches) swatch.ariaPressed = String(colorOfSwatch(swatch) === toolbox.active.color);
  }
  toolbox.addEventListener('change', render);
  render();
}

/** What can be done with the piece that was cut out, while there is one. */
function setupLoosePiece(loose) {
  const panel = $('#scrap');
  const turn = $('#turn');
  const angle = $('#turn-value');
  const showAngle = () => (angle.value = `${turn.value}°`);
  const size = $('#size');
  const centimetres = $('#size-value');
  const showSize = () => (centimetres.value = `${size.value} cm`);

  function render() {
    panel.classList.toggle('in-use', loose.exists);
    if (!loose.exists) return;
    turn.value = loose.angle;
    showAngle();
    // Only photos can be printed again.
    $('#size-row').hidden = !loose.size;
    if (!loose.size) return;
    size.max = loose.size.largest;
    size.value = loose.size.now;
    showSize();
  }
  loose.addEventListener('change', render);
  render();

  turn.addEventListener('input', () => {
    loose.turn(turn.valueAsNumber);
    showAngle();
  });
  size.addEventListener('input', () => {
    loose.resize(size.valueAsNumber);
    showSize();
  });
  // Printing takes a moment, and gluing has to wait for it.
  let printed = Promise.resolve();
  size.addEventListener('change', () => (printed = loose.print(size.valueAsNumber)));
  async function glue(options) {
    await printed;
    loose.glue(options);
  }
  $('#glue').addEventListener('click', () => glue());
  $('#glue-copy').addEventListener('click', () => glue({ keep: true }));
  $('#discard-scrap').addEventListener('click', () => loose.discard());
}

/** The inks as buttons, and the mixtures that were used before. */
function setupInk({ mixture, shelf, toolbox }) {
  const panel = $('#ink');
  const amounts = $('#mixture');
  const recent = [...document.querySelectorAll('#recent button')];

  function render() {
    const { color, drops } = mixture;
    // Everything that shows the ink takes its colour from here.
    document.body.style.setProperty('--mixed', color ?? 'transparent');
    amounts.textContent = describe(drops) || 'Empty';
    $('#rinse').disabled = mixture.level === 0;
    recent.forEach((button, i) => {
      const other = mixture.recent[i];
      button.hidden = !other;
      if (!other) return;
      button.style.setProperty('--mixed', colorOf(other));
      button.ariaLabel = button.title = `Mix ${describe(other)} again`;
    });
  }
  mixture.addEventListener('change', render);
  mixture.addEventListener('full', () => say('The inkwell is full. Empty it with the sponge to start again.'));
  render();

  for (const button of document.querySelectorAll('#ink [data-ink]')) {
    button.addEventListener('click', () => shelf.add(button.dataset.ink));
  }
  recent.forEach((button, i) => button.addEventListener('click', () => mixture.pour(mixture.recent[i])));
  $('#rinse').addEventListener('click', () => mixture.pour());

  // On large screens, the panel is there while the mixing pen is in hand.
  toolbox.addEventListener('change', () => panel.classList.toggle('in-use', toolbox.active === toolbox.mixingPen));
}

function setupDeskOptions(light, sound) {
  const lamp = $('#desk-lamp');
  const showLamp = () => (lamp.checked = light.on);
  light.addEventListener('change', showLamp);
  lamp.addEventListener('change', () => light.toggle());
  showLamp();

  const sounds = $('#sound');
  sounds.checked = sound.enabled;
  sounds.addEventListener('change', () => (sound.enabled = sounds.checked));
}

/** Asks when a letter may be opened, and how its seal should look. */
function setupSealing(button, onSeal) {
  const dialog = $('#seal');
  const form = $('form', dialog);
  const { date, initial, stamp } = form.elements;
  const DAY = 86_400_000;
  /** As the field needs it: the local time, without seconds. */
  const write = (time) => new Date(time - new Date(time).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

  button.addEventListener('click', () => {
    const now = Date.now();
    date.min = write(now + 60_000);
    // The server allows a bit more.
    date.max = write(now + 3650 * DAY);
    // Tomorrow morning, unless another time was chosen that is still ahead.
    if (!date.value || date.value < date.min) date.value = write(new Date(now + DAY).setHours(9, 0, 0, 0));
    dialog.showModal();
  });
  // It's either a letter or one of the pictures.
  initial.addEventListener('input', () => {
    initial.value = [...(initial.value.match(/\p{L}/u)?.[0].toUpperCase() ?? '')].slice(0, 1).join('');
    stamp.value = initial.value ? 'initial' : 'heart';
  });
  for (const picture of stamp) picture.addEventListener('change', () => (initial.value = ''));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    dialog.close();
    const opens = Math.floor(new Date(date.value).getTime() / 1000);
    onSeal({ opens, wax: form.elements.wax.value, stamp: initial.value || stamp.value });
  });
  $('#cancel-seal').addEventListener('click', () => dialog.close());
}

function setupSharing({ layers, replay, flipbook, plane, rack, sound, storage }) {
  const send = $('#send-plane');
  const reply = $('#send-reply');
  const write = $('#send-letter');
  const failure = $('#plane-error');
  const dialog = $('#share');
  const link = $('#share-link');
  const privacy = $('#share-privacy');
  const secret = $('#share-secret');
  const unstored = $('#share-unstored');
  const fromThen = $('#share-from-then');
  const unfolds = $('#share-unfolds');
  const sealed = $('#share-sealed');
  const comesBack = $('#share-return');
  const flewBack = $('#share-reply');
  const copy = $('#copy-link');
  const share = $('#share-link-with');
  const title = $('h2', dialog);
  let kind = 'plane';
  let sending = false;

  function render() {
    send.disabled = reply.disabled = write.disabled = !replay.ready || replay.mode === 'saving' || plane.busy || rack.busy || sending;
    reply.hidden = !layers.active.origin;
  }
  for (const target of [replay, plane, rack, layers]) target.addEventListener('change', render);
  render();

  /**
   * Sends the active layer to someone, or back to where the key `origin` says it came from, or as a
   * letter, if there is a `seal`: when it opens, the wax and the stamp.
   */
  async function sendOff({ origin, seal } = {}) {
    failure.hidden = true;
    replay.stop();
    flipbook.pause();
    const layer = layers.active;
    sending = true;
    render();
    try {
      const sent = await (seal ? sendLetter(layer, seal) : sendPlane(layer, origin));
      link.value = new URL(`#${sent.link}`, window.location.href).href;
      privacy.hidden = !sent.key || Boolean(origin);
      unstored.hidden = Boolean(sent.key);
      flewBack.hidden = !sent.key || !origin;
      comesBack.hidden = !sent.key || Boolean(origin);
      // It can be answered as well, back and forth.
      if (sent.key) expectReply(sent.key, storage.state === 'saved', seal && seal.opens * 1000);
    } catch (error) {
      failure.textContent = error.message;
      failure.hidden = false;
      return;
    } finally {
      sending = false;
      render();
    }
    copy.textContent = 'Copy link';
    secret.hidden = !layer.secret;
    kind = seal ? 'letter' : 'plane';
    title.textContent = `Your ${kind} is on its way`;
    unfolds.hidden = Boolean(seal);
    sealed.hidden = fromThen.hidden = !seal;

    const onFold = () => sound.rustle({ bursts: 14, seconds: 2 });
    if (seal) {
      sealed.textContent = `Whoever opens this link gets the letter right away, but it stays sealed until ${momentOf(seal.opens)}. Our server keeps the drawing back until then.`;
      await rack.seal(layer, seal, { onFold, onDrop: () => sound.drop(), onPress: () => sound.press() });
    } else {
      await plane.depart(layer, onFold);
    }
    dialog.showModal();
    link.select();
  }
  send.addEventListener('click', () => sendOff());
  reply.addEventListener('click', () => sendOff({ origin: layers.active.origin }));
  setupSealing(write, (seal) => sendOff({ seal }));

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      copy.textContent = 'Copied';
    } catch {
      // Not every browser allows this, but people can always copy it themselves.
      link.select();
      copy.textContent = 'Press Ctrl+C or ⌘C';
    }
  });

  share.hidden = !navigator.share;
  share.addEventListener('click', () =>
    // Closing the system's share sheet counts as an error, but it isn't one.
    navigator.share({ title: kind === 'letter' ? 'A letter for you' : 'A paper plane for you', url: link.value }).catch(() => {}),
  );
  $('#close-share').addEventListener('click', () => dialog.close());
}

function setupHistory({ history, replay, flipbook }) {
  const buttons = { undo: document.querySelectorAll('.undo'), redo: document.querySelectorAll('.redo') };

  function render() {
    for (const button of buttons.undo) button.disabled = !history.canUndo;
    for (const button of buttons.redo) button.disabled = !history.canRedo;
  }
  history.addEventListener('change', render);
  render();

  function run(action) {
    replay.stop();
    flipbook.pause();
    history[action]();
  }
  for (const action of ['undo', 'redo']) {
    for (const button of buttons[action]) button.addEventListener('click', () => run(action));
  }

  window.addEventListener('keydown', (event) => {
    const { key, target, ctrlKey, metaKey, shiftKey, altKey } = event;
    // Text fields have an undo of their own, and the start page covers the desk.
    if (!(ctrlKey || metaKey) || altKey || target.closest?.('input[type="text"], dialog')) return;
    if (document.body.classList.contains('in-menu')) return;
    const letter = key.toLowerCase();
    if (letter !== 'z' && letter !== 'y') return;
    event.preventDefault();
    run(letter === 'y' || shiftKey ? 'redo' : 'undo');
  });
}

const STORAGE_NOTES = {
  saved: 'Saved in this browser',
  elsewhere: 'Not saved: your desk is open in another tab',
  failed: "Not saved: this browser doesn't allow it",
};

function setupStorageNote(storage) {
  const note = $('#storage-note');
  const render = () => (note.textContent = STORAGE_NOTES[storage.state]);
  storage.addEventListener('change', render);
  render();
}

export function setupUI({ canvas, layers, paper, toolbox, mixture, shelf, drawer, instruments, loose, collection, bin, flipbook, replay, light, sound, plane, rack, history, storage, drawReplayFrame }) {
  setupHistory({ history, replay, flipbook });
  setupStorageNote(storage);
  setupDeskOptions(light, sound);
  setupTabs({ canvas, drawer, plane, rack });
  setupDrawer({ drawer, collection, toolbox, replay });
  setupInk({ mixture, shelf, toolbox });
  setupPalette(toolbox);
  setupLoosePiece(loose);
  // What is loose belongs to the drawing for everything that shows or sends it.
  for (const id of ['#send-plane', '#send-reply', '#send-letter', '#replay', '#save-replay', '#play', '#save-flipbook']) {
    $(id).addEventListener('click', () => loose.glue(), { capture: true });
  }
  $('#export-form').addEventListener('submit', () => loose.glue(), { capture: true });
  setupToolButtons({ toolbox, instruments, replay });
  setupLayerPanel(layers, bin);
  setupToolsPanel(layers, paper);
  setupSharing({ layers, replay, flipbook, plane, rack, sound, storage });
  setupPlayer({ flipbook, replay, paper, drawReplayFrame });
}
