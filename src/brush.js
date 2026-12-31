import { Color, MathUtils } from 'three';
import { isPaint, paintLine } from './paint.js';
import { isPencil, pencilLine } from './pencil.js';
import { eraserPressure, inkRadius } from './pressure.js';
import { isCut, isScrap, paintCut, paintScrap } from './scrap.js';

// Brush sizes below are in pixels of a 1024px wide drawing.
/** The colour secret ink glows in under the UV lamp. */
const SECRET_INK = '#3dffa8';

export const REFERENCE_WIDTH = 1024;
const INK_SPACING = 0.5;
export const ERASER_RADIUS = 20;
export const FINGER_RADIUS = 16;
const SMUDGE_SPACING = 2;

/** Stamps a soft round dab at regular intervals between two UV coordinates. */
function stampLine({ canvas, ctx }, from, to, { radius, core, spacing, color = 'black', alpha = 1, erase = false }) {
  const scale = canvas.width / REFERENCE_WIDTH;
  const r = radius * scale;
  const x0 = from.x * canvas.width;
  const y0 = (1 - from.y) * canvas.height;
  const dx = to.x * canvas.width - x0;
  const dy = (1 - to.y) * canvas.height - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (spacing * scale)));

  ctx.save();
  if (erase) ctx.globalCompositeOperation = 'destination-out';

  ctx.globalAlpha = alpha;

  // Fade to a transparent version of the same colour: fading to transparent
  // black would darken the ink.
  const hex = `#${new Color(color).getHexString()}`;
  const gradient = ctx.createRadialGradient(0, 0, r * core, 0, 0, r);
  gradient.addColorStop(0, hex);
  gradient.addColorStop(1, `${hex}00`);
  ctx.fillStyle = gradient;

  ctx.translate(x0, y0);
  for (let i = 1; i <= steps; i++) {
    ctx.translate(dx / steps, dy / steps);
    ctx.fillRect(-r, -r, r * 2, r * 2);
  }
  ctx.restore();
}

/** How firmly each pixel under a fingertip is rubbed, from 1 in the middle to 0 at the edge. */
function fingertip(radius) {
  const size = radius * 2;
  return Float32Array.from({ length: size * size }, (_, i) => {
    const distance = Math.hypot((i % size) + 0.5 - radius, Math.floor(i / size) + 0.5 - radius);
    return 1 - MathUtils.smoothstep(distance, radius * 0.3, radius);
  });
}
const fingertips = new Map();

/**
 * Drags what lies under a finger along with it, taking a little of it away.
 *
 * This is calculated by hand because a finger passes over the same spot hundreds of
 * times. Canvas drawing rounds on every pass, which would slowly turn ink black.
 */
function smudgeLine({ canvas, ctx }, from, to, strength) {
  const scale = canvas.width / REFERENCE_WIDTH;
  const r = Math.round(FINGER_RADIUS * scale);
  const size = r * 2;
  if (!fingertips.has(r)) fingertips.set(r, fingertip(r));
  const mask = fingertips.get(r);

  const x0 = from.x * canvas.width;
  const y0 = (1 - from.y) * canvas.height;
  const dx = to.x * canvas.width - x0;
  const dy = (1 - to.y) * canvas.height - y0;

  const left = Math.floor(Math.min(x0, x0 + dx)) - r - 1;
  const top = Math.floor(Math.min(y0, y0 + dy)) - r - 1;
  const width = Math.ceil(Math.abs(dx)) + size + 3;
  const height = Math.ceil(Math.abs(dy)) + size + 3;
  const image = ctx.getImageData(left, top, width, height);

  // Colours are multiplied by their opacity while mixing, so clear pixels have no say.
  const pixels = Float32Array.from(image.data);
  for (let i = 0; i < pixels.length; i += 4) {
    const opacity = pixels[i + 3] / 255;
    for (let c = 0; c < 3; c++) pixels[i + c] *= opacity;
  }

  const lifted = new Float32Array(size * size * 4);
  const corner = (t) => {
    const x = Math.round(x0 + dx * t) - r - left;
    const y = Math.round(y0 + dy * t) - r - top;
    return (y * width + x) * 4;
  };

  const steps = Math.max(1, Math.round(Math.hypot(dx, dy) / (SMUDGE_SPACING * scale)));
  for (let step = 0; step < steps; step++) {
    const here = corner(step / steps);
    const next = corner((step + 1) / steps);

    for (let k = 0; k < mask.length; k++) {
      const i = here + (Math.floor(k / size) * width + (k % size)) * 4;
      for (let c = 0; c < 4; c++) {
        const amount = pixels[i + c] * mask[k] * strength;
        lifted[k * 4 + c] = amount * 0.88;
        pixels[i + c] -= amount * 0.3;
      }
    }
    for (let k = 0; k < mask.length; k++) {
      const i = next + (Math.floor(k / size) * width + (k % size)) * 4;
      const uncovered = 1 - lifted[k * 4 + 3] / 255;
      for (let c = 0; c < 4; c++) pixels[i + c] = lifted[k * 4 + c] + pixels[i + c] * uncovered;
    }
  }

  // `image.data` rounds to the nearest whole number by itself.
  for (let i = 0; i < pixels.length; i += 4) {
    const opacity = pixels[i + 3] / 255;
    for (let c = 0; c < 3; c++) image.data[i + c] = opacity && pixels[i + c] / opacity;
    image.data[i + 3] = pixels[i + 3];
  }
  ctx.putImageData(image, left, top);
}

/**
 * Paints one mark, a short piece of a stroke, with UV coordinates `from` and `to`:
 *  - ink and eraser marks have a `speed` in world units per second
 *  - finger marks have the `strength` of the smudge, from 0 to 1
 * `tool` is 'eraser', 'finger', 'secret' or the colour of a pen: a name, or `#rrggbb` if it was mixed,
 * or 'graphite' with what lay under the paper; see `pencilInk`, or one of the art supplies with its
 * colour; see `paintInk`. These also need the mark `before` it in the stroke, if there is one.
 * Cutting a piece out and gluing it down are single marks; see `scrap.js`. Secret ink goes on the
 * layer's `secret` surface, and is left out if there is none. Painting the same marks in
 * the same order always gives the same drawing.
 */
export function paintMark(layer, tool, mark, before) {
  const { from, to, speed, strength } = mark;
  const surfaces = layer.secret ? [layer, layer.secret] : [layer];

  if (tool === 'finger') {
    for (const surface of surfaces) smudgeLine(surface, from, to, strength);
  } else if (tool === 'eraser') {
    const alpha = eraserPressure(speed);
    const eraser = { radius: ERASER_RADIUS, core: 0.1, spacing: ERASER_RADIUS / 2, alpha, erase: true };
    for (const surface of surfaces) stampLine(surface, from, to, eraser);
  } else if (isCut(tool)) {
    for (const surface of surfaces) paintCut(surface, tool);
  } else if (isScrap(tool)) {
    paintScrap(layer, tool);
  } else if (isPaint(tool)) {
    paintLine(layer, tool, mark, before);
  } else if (isPencil(tool)) {
    pencilLine(layer, from, to, speed, tool);
  } else {
    const secret = tool === 'secret';
    if (secret && !layer.secret) return;
    const radius = inkRadius(speed);
    const core = Math.max(1 / radius, 0.15);
    const color = secret ? SECRET_INK : tool;
    stampLine(secret ? layer.secret : layer, from, to, { radius, core, spacing: INK_SPACING, color });
  }
}
