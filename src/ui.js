const $ = (selector, root = document) => root.querySelector(selector);

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function setupLayerPanel(layers) {
  const list = $('#layer-list');
  const template = $('#layer-row');

  function createRow(layer) {
    const row = template.content.cloneNode(true);

    const select = $('.select', row);
    select.textContent = layer.name;
    select.ariaPressed = String(layer === layers.active);
    select.addEventListener('click', () => layers.select(layer));

    const name = $('input', row);
    name.value = layer.name;
    name.addEventListener('input', () => {
      layer.name = name.value;
      select.textContent = name.value;
    });

    const remove = $('.delete', row);
    remove.disabled = layers.layers.length === 1;
    remove.addEventListener('click', () => layers.remove(layer));

    return row;
  }

  function render() {
    list.replaceChildren(...layers.layers.map(createRow));
    $('[aria-pressed="true"]', list).scrollIntoView({ block: 'nearest' });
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
