import { KINDS, PALETTE } from '../paint.js';

const PHOTOS = `${import.meta.env.BASE_URL}landing`;
const colorName = (color) => Object.keys(PALETTE).find((name) => PALETTE[name] === color);
/** What an art supply looks like. A pencil looks the same in every colour. */
export const photoOf = (kind, color) => (kind === 'pencil' ? `${PHOTOS}/pencil.webp` : `${PHOTOS}/${kind}-${colorName(color)}.webp`);

/** The tools and colours to choose from. Each art supply keeps its own colour, as in the app. */
export function setupTray(tray, sheet) {
  const tools = [...tray.querySelectorAll('[data-tool]')];
  const swatches = [...tray.querySelectorAll('[data-color]')];
  const colors = { pencil: PALETTE.black, brush: PALETTE.blue, marker: PALETTE.pink, crayon: PALETTE.orange };
  let tool = 'black';

  function render() {
    for (const button of tools) button.ariaPressed = String(button.dataset.tool === tool);
    for (const { dataset, style } of swatches) style.setProperty('--paint', PALETTE[dataset.color]);
    for (const swatch of swatches) swatch.ariaPressed = String(PALETTE[swatch.dataset.color] === colors[tool]);
  }

  function take(name) {
    tool = name;
    sheet.take(tool, colors[tool]);
    render();
  }

  for (const button of tools) button.addEventListener('click', () => take(button.dataset.tool));
  for (const swatch of swatches) {
    swatch.addEventListener('click', () => {
      // Pens only have the colour they are made in, so this is about a brush.
      const kind = KINDS.includes(tool) ? tool : 'brush';
      colors[kind] = PALETTE[swatch.dataset.color];
      tray.querySelector(`[data-tool="${kind}"] img`).src = photoOf(kind, colors[kind]);
      take(kind);
    });
  }
  render();
}
