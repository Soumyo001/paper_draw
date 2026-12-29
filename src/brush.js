import { Color, MathUtils } from 'three';

// Brush sizes below are in pixels of a 1024px wide drawing.
const REFERENCE_WIDTH = 1024;
const INK_SPACING = 0.5;
const ERASER_RADIUS = 20;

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

/**
 * Paints one mark, a short piece of a stroke: `{ from, to, speed }` with UV coordinates
 * and the speed in world units per second. Painting the same marks in the same order
 * always gives the same drawing.
 */
export function paintMark(layer, ink, { from, to, speed }) {
  if (ink) {
    // The faster the pen moves, the thinner the line.
    const radius = MathUtils.clamp(6 / (speed + 1), 1.5, 4);
    stampLine(layer, from, to, { radius, core: Math.max(1 / radius, 0.15), spacing: INK_SPACING, color: ink });
  } else {
    // The faster the eraser moves, the less it removes.
    const pressure = MathUtils.clamp(1.2 - speed / 50, 0.1, 1);
    stampLine(layer, from, to, {
      radius: ERASER_RADIUS,
      core: 0.1,
      spacing: ERASER_RADIUS / 2,
      alpha: pressure,
      erase: true,
    });
  }
}
