import { inkRadius, ERASER_RADIUS, FINGER_RADIUS, REFERENCE_WIDTH } from './brush.js';

/** Fresh ink stays fully wet for half of this time, then dries. */
const DRYING_SECONDS = 8;
/** How far a finger carries ink before most of it has rubbed off, in brush pixels. */
const CARRY_DISTANCE = 45;
const REACH = FINGER_RADIUS * 0.8;

/*
 * Wet ink lives in `layer.wet`: recent pieces of line in brush pixels, oldest first.
 * It only decides how strong a smudge is. That strength is stored in the smudge's mark,
 * so painting never depends on the clock.
 */

const wetness = ({ time }, now) => Math.min(1, 2 * (1 - (now - time) / DRYING_SECONDS));

const toBrushPixels = ({ canvas }, { x, y }) => [
  x * REFERENCE_WIDTH,
  ((1 - y) * canvas.height * REFERENCE_WIDTH) / canvas.width,
];

function distanceToLine([x, y], { from: [x0, y0], to: [x1, y1] }) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const along = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(Math.max(along, 0), 1);
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
}

/** Forgets ink that has dried. Returns whether any is still wet. */
export function dry(layer, now) {
  const firstWet = layer.wet.findIndex(({ time }) => now - time < DRYING_SECONDS);
  layer.wet = firstWet === -1 ? [] : layer.wet.slice(firstWet);
  return layer.wet.length > 0;
}

export function addWetInk(layer, { from, to, speed }, now) {
  layer.wet.push({
    from: toBrushPixels(layer, from),
    to: toBrushPixels(layer, to),
    radius: inkRadius(speed),
    time: now,
    shiny: true,
  });
}

/** The eraser takes wet ink away. */
export function wipeWetInk(layer, uv) {
  const point = toBrushPixels(layer, uv);
  layer.wet = layer.wet.filter((line) => distanceToLine(point, line) > ERASER_RADIUS * 0.7);
}

/**
 * Rubs a finger from one UV to another. `carried` is the strength of its previous smudge.
 * Returns the strength of this one, from 0, all dry, to 1.
 */
export function rub(layer, from, to, carried, now) {
  const start = toBrushPixels(layer, from);
  const end = toBrushPixels(layer, to);
  const travelled = Math.hypot(end[0] - start[0], end[1] - start[1]);

  let strength = carried * Math.exp(-travelled / CARRY_DISTANCE);
  for (const line of layer.wet) {
    // Check the start too: a fast finger may already be past the line.
    if (Math.min(distanceToLine(start, line), distanceToLine(end, line)) > REACH) continue;
    strength = Math.max(strength, wetness(line, now));
    line.shiny = false;
  }
  return strength;
}

/** Paints the shine of wet ink over a drawing. */
export function paintShine(ctx, layer, now) {
  const scale = layer.canvas.width / REFERENCE_WIDTH;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'white';
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // Connected pieces that look alike are drawn as one line: separate see-through
  // pieces would show a dot at every joint.
  let previous = null;
  let look = null;
  for (const line of layer.wet) {
    if (!line.shiny) continue;
    const { from, to, radius } = line;
    // Light falls in from the top left.
    const shift = -radius * 0.25;
    const alpha = Math.round(Math.max(wetness(line, now), 0) * 10) / 10;
    const width = Math.round(radius * 2) / 4;
    const connected = previous && previous.to[0] === from[0] && previous.to[1] === from[1];

    if (!connected || look.alpha !== alpha || look.width !== width) {
      if (previous) ctx.stroke();
      look = { alpha, width };
      ctx.globalAlpha = 0.75 * alpha;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(from[0] + shift, from[1] + shift);
    }
    ctx.lineTo(to[0] + shift, to[1] + shift);
    previous = line;
  }
  if (previous) ctx.stroke();
  ctx.restore();
}
