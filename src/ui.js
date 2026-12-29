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

export function setupUI({ layers, paper }) {
  setupLayerPanel(layers);
  setupToolsPanel(layers, paper);
}
