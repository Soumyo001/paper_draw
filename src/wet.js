import { ERASER_RADIUS, FINGER_RADIUS, REFERENCE_WIDTH } from './brush.js';
import { inkRadius } from './pressure.js';

/** Fresh ink stays fully wet for half of this time, then dries. Secret ink disappears sooner. */
const DRYING_SECONDS = { normal: 20, secret: 8 };
/** How far a finger carries ink before most of it has rubbed off, in brush pixels. */
const CARRY_DISTANCE = 45;
/** The shine fades in steps, so only a few pieces change at a time. */
const SHINE_STEPS = 5;
const REACH = FINGER_RADIUS * 0.8;

/*
 * Wet ink lives in `layer.wet`: recent pieces of line in brush pixels, oldest first.
 * It only decides how strong a smudge is. That strength is stored in the smudge's mark,
 * so painting never depends on the clock.
 */

const dryingSeconds = ({ secret }) => (secret ? DRYING_SECONDS.secret : DRYING_SECONDS.normal);

/** From 1, fresh, to 0, dry. */
const wetness = (line, now) => Math.max(Math.min(1, 2 * (1 - (now - line.time) / dryingSeconds(line))), 0);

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

/** A quick test that spares most lines the exact one. */
const isFar = ([x, y], { from: [x0, y0], to: [x1, y1] }) =>
  Math.min(x0, x1) > x + REACH || Math.max(x0, x1) < x - REACH || Math.min(y0, y1) > y + REACH || Math.max(y0, y1) < y - REACH;

export function addWetInk(layer, mark, now, secret) {
  layer.wet.push({
    mark,
    /** Secret ink can only be seen while it's wet, so its shine shows the whole line. */
    secret,
    from: toBrushPixels(layer, mark.from),
    to: toBrushPixels(layer, mark.to),
    radius: inkRadius(mark.speed),
    time: now,
    /** How strongly it shines, in steps from 0 to 1. */
    shine: 1,
    /** Whether it was erased or rubbed, and lost its shine. */
    erased: false,
    rubbed: false,
  });
}

/**
 * Lets the shine fade and forgets ink that has dried.
 * Returns the pieces that look different now.
 */
export function fadeShine(layer, now) {
  const changed = [];
  for (const line of layer.wet) {
    const lost = line.erased || line.rubbed;
    const shine = lost ? 0 : Math.round(wetness(line, now) * SHINE_STEPS) / SHINE_STEPS;
    if (shine === line.shine) continue;
    line.shine = shine;
    changed.push(line);
  }

  if (layer.wet.some((line) => wetness(line, now) === 0)) {
    layer.wet = layer.wet.filter((line) => wetness(line, now) > 0);
  }
  return changed;
}

/** The eraser takes wet ink away. */
export function wipeWetInk(layer, uv) {
  const point = toBrushPixels(layer, uv);
  for (const line of layer.wet) {
    if (distanceToLine(point, line) <= ERASER_RADIUS * 0.7) line.erased = true;
  }
}

/** Whether a finger at this UV would touch wet ink that can be seen. */
export function isWet(layer, uv, now) {
  const point = toBrushPixels(layer, uv);
  return layer.wet.some(
    (line) => !line.erased && !line.secret && wetness(line, now) > 0.1 && distanceToLine(point, line) <= REACH,
  );
}

/**
 * Rubs a finger from one UV to another. These must be close together, or it could jump
 * over a line without noticing. `carried` is the strength of its previous smudge.
 * Returns the strength of this one, from 0, all dry, to 1.
 */
export function rub(layer, from, to, carried, now) {
  const start = toBrushPixels(layer, from);
  const end = toBrushPixels(layer, to);
  const travelled = Math.hypot(end[0] - start[0], end[1] - start[1]);

  let strength = carried * Math.exp(-travelled / CARRY_DISTANCE);
  for (const line of layer.wet) {
    if (line.erased) continue;
    if (isFar(end, line) || distanceToLine(end, line) > REACH) continue;
    strength = Math.max(strength, wetness(line, now));
    line.rubbed = true;
  }
  return strength;
}

/**
 * Paints the shine of wet ink over a drawing, with (left, top) of the drawing in the
 * top left corner of the canvas.
 */
export function paintShine(ctx, layer, left, top) {
  const scale = layer.canvas.width / REFERENCE_WIDTH;
  const [x0, y0] = [left / scale, top / scale];
  const [x1, y1] = [x0 + ctx.canvas.width / scale, y0 + ctx.canvas.height / scale];
  const outside = ({ from, to, radius }) =>
    Math.max(from[0], to[0]) + radius < x0 ||
    Math.min(from[0], to[0]) - radius > x1 ||
    Math.max(from[1], to[1]) + radius < y0 ||
    Math.min(from[1], to[1]) - radius > y1;

  ctx.save();
  ctx.translate(-left, -top);
  ctx.scale(scale, scale);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // Connected pieces that look alike are drawn as one line: separate see-through
  // pieces would show a dot at every joint.
  let previous = null;
  let width = 0;
  for (const line of layer.wet) {
    if (line.shine === 0 || outside(line)) continue;
    const { from, to, radius, shine, secret } = line;
    // Light falls in from the top left.
    const shift = secret ? 0 : -radius * 0.25;
    const lineWidth = (Math.round(radius * 2) / 4) * (secret ? 3 : 1);
    const connected = previous && previous.to[0] === from[0] && previous.to[1] === from[1];

    if (!connected || previous.shine !== shine || previous.secret !== secret || width !== lineWidth) {
      if (previous) ctx.stroke();
      width = lineWidth;
      ctx.strokeStyle = secret ? '#7d9cc4' : 'white';
      ctx.globalAlpha = (secret ? 0.5 : 0.75) * shine;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(from[0] + shift, from[1] + shift);
    }
    ctx.lineTo(to[0] + shift, to[1] + shift);
    previous = line;
  }
  if (previous) ctx.stroke();
  ctx.restore();
}
