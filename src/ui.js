const $ = (selector, root = document) => root.querySelector(selector);

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function setupLayerPanel(layers) {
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
      if (save && name.value.trim()) layer.name = name.value.trim();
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
    for (const row of current) if (!row.isConnected) list.append(row);

    layers.layers.forEach((layer, i) => {
      $('.select', current[i]).ariaPressed = String(layer === layers.active);
      $('.delete', current[i]).disabled = current.length === 1;
    });
    rows.get(layers.active).scrollIntoView({ block: 'nearest' });
  }
  layers.addEventListener('change', render);
  render();

  $('#add-layer').addEventListener('click', () => layers.add());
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

function setupFlipbookPanel(flipbook, paper) {
  const play = $('#play');
  const save = $('#save-video');
  const message = $('#flipbook-message');
  let saving = false;

  function render() {
    play.disabled = !flipbook.ready;
    play.classList.toggle('playing', flipbook.playing);
    $('span', play).textContent = flipbook.playing ? 'Pause' : 'Play';
    save.disabled = saving || !flipbook.ready;
    if (!saving) message.textContent = flipbook.ready ? '' : 'Draw on two layers to bring them to life.';
  }
  flipbook.addEventListener('change', render);
  render();

  play.addEventListener('click', () => (flipbook.playing ? flipbook.pause() : flipbook.play()));

  const speed = $('#speed');
  speed.value = flipbook.speed;
  function showSpeed() {
    flipbook.speed = speed.valueAsNumber;
    $('#speed-value').value = `${speed.value}/s`;
  }
  speed.addEventListener('input', showSpeed);
  showSpeed();

  $('#onion-skin').addEventListener('change', ({ target }) => (flipbook.onionSkin = target.checked));

  save.addEventListener('click', async () => {
    saving = true;
    render();
    let failure = '';
    try {
      // The encoder is large and rarely needed, so it's loaded on demand.
      const { createVideo } = await import('./video.js');
      const { blob, extension } = await createVideo({
        pages: flipbook.pages,
        speed: flipbook.speed,
        drawPage: paper.drawPage,
        onProgress: (fraction) => (message.textContent = `Saving video… ${Math.round(fraction * 100)}%`),
      });
      download(blob, `flipbook.${extension}`);
    } catch (error) {
      console.error(error);
      failure = error.message;
    }
    saving = false;
    render();
    if (failure) message.textContent = failure;
  });
}

export function setupUI({ layers, paper, flipbook }) {
  setupLayerPanel(layers);
  setupToolsPanel(layers, paper);
  setupFlipbookPanel(flipbook, paper);
}
