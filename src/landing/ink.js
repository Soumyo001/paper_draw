import { paintPiece, PALETTE } from '../paint.js';

/*
 * Drawings made of strokes: `{ color, points, width }`, with points as `[x, y]`. The pens on
 * the landing page draw them, a bit unsteadily, as a hand does. Strokes with a `kind` are
 * painted with that art supply, exactly as in the app.
 */
export const INKS = { red: '#e3001b', green: '#007a1f', blue: '#1722e6', black: '#111216' };
/** Secret ink under the UV lamp. */
export const GLOW = '#3dffa8';

/** A canvas's context, on which the drawing is `width` units wide. */
export function contextOf(canvas, width) {
  // Paint is mixed with what is there already, so it's read all the time.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(canvas.width / width, canvas.width / width);
  return ctx;
}

/** Turns the lines of an SVG path into slightly shaky points, `spacing` apart. */
export function pointsAlong(path, spacing = 4) {
  return path.split(/(?=M)/).map((line) => {
    const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    element.setAttribute('d', line);
    const length = element.getTotalLength();
    const count = Math.max(2, Math.round(length / spacing));
    return Array.from({ length: count + 1 }, (_, i) => {
      const { x, y } = element.getPointAtLength((length * i) / count);
      return [x + Math.sin(i * 0.31) * 0.6, y + Math.cos(i * 0.23) * 0.6];
    });
  });
}

export const pen = (color, path, width = 4) => pointsAlong(path).map((points) => ({ color, points, width }));

/** Lines of an art supply along a path. */
export const paint = (kind, color, path, width) => pen(PALETTE[color], path, width).map((stroke) => ({ kind, ...stroke }));

/** Fills an area in one go, back and forth between `top(x)` and `bottom(x)`. */
export function fill(kind, color, [start, end, step], top, bottom, width) {
  const points = [];
  for (let x = start, k = 0; x <= end; x += step, k++) {
    const [y0, y1] = k % 2 ? [bottom(x), top(x)] : [top(x), bottom(x)];
    const count = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 8));
    for (let i = 0; i <= count; i++) points.push([x + (step * i) / count + Math.sin(k * 5.1 + i) * 0.5, y0 + ((y1 - y0) * i) / count]);
  }
  return [{ kind, color: PALETTE[color], points, width }];
}

/** Shades an area with lines from `top(x)` to `bottom(x)`, for every x between two others. */
export function hatch(color, [start, end, step], top, bottom, width, lean) {
  const strokes = [];
  for (let x = start, k = 0; x <= end; x += step, k++) {
    const [y0, y1] = [top(x), bottom(x)];
    const shift = Math.sin(k * 7.7) * 3;
    const count = Math.max(2, Math.ceil((y1 - y0) / 6));
    const points = Array.from({ length: count + 1 }, (_, i) => [
      x + lean * (0.5 - i / count) + Math.sin(k + i * 0.5) * 0.7,
      y0 + shift + ((y1 - y0 - Math.abs(shift)) * i) / count,
    ]);
    strokes.push({ color, width, points });
  }
  return strokes;
}

/** The top and bottom of an oval, for `hatch`. */
export function oval(cx, cy, rx, ry) {
  const height = (x) => ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2));
  return [(x) => cy - height(x), (x) => cy + height(x)];
}

/** Draws a short piece of a line. With `erase`, from 0 to 1, it takes ink away instead. */
export function drawPiece(ctx, color, from, to, width, erase = 0) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (erase) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = erase;
  }
  ctx.beginPath();
  ctx.moveTo(...from);
  // A line without any length would not be drawn.
  ctx.lineTo(to[0] + 0.01, to[1]);
  ctx.stroke();
  ctx.restore();
}

/** Paints a stroke of an art supply from its point `first` to `last`. */
export function paintSteps(ctx, { kind, color, points, width, speed = 3 }, first = 1, last = points.length - 1) {
  const scale = ctx.getTransform().a;
  const radius = (width / 2) * scale;
  const reach = Math.ceil(radius * 1.1) + 2;
  const places = points.slice(Math.max(first - 2, 0), last + 1).map(([x, y]) => [x * scale, y * scale]);
  const [xs, ys] = [0, 1].map((axis) => places.map((place) => place[axis]));
  const [left, top] = [xs, ys].map((values) => Math.floor(Math.min(...values)) - reach);
  const [across, height] = [Math.ceil(Math.max(...xs)) + reach - left, Math.ceil(Math.max(...ys)) + reach - top];

  // All at once, as reading and writing pixels takes longer than painting them.
  const { data } = ctx.getImageData(left, top, across, height);
  for (let i = places.length - 1 - (last - first); i < places.length; i++) {
    const [before = null, from, to] = [places[i - 2], places[i - 1], places[i]];
    paintPiece({ data, width: across, height, left, top }, { kind, color, from, to, before, radius, speed });
  }
  ctx.putImageData(new ImageData(data, across, height), left, top);
}

/** Draws a stroke up to its point `i`, coming from the one before. Lines swell and thin a little. */
export function drawStep(ctx, stroke, i) {
  if (stroke.kind) return paintSteps(ctx, stroke, i, i);
  const { color, points, width } = stroke;
  const ends = Math.min(1, 0.6 + Math.min(i, points.length - i) * 0.08);
  drawPiece(ctx, color, points[i - 1], points[i], width * (0.86 + 0.2 * Math.sin(i * 0.09)) * ends);
}

/** Draws something as soon as someone comes near, as drawings take a moment and most are far down the page. */
export function whenNear(element, draw) {
  new IntersectionObserver(
    ([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      draw();
    },
    { rootMargin: '600px' },
  ).observe(element);
}

export function drawStrokes(ctx, strokes) {
  for (const stroke of strokes) {
    if (stroke.kind) paintSteps(ctx, stroke);
    else for (let i = 1; i < stroke.points.length; i++) drawStep(ctx, stroke, i);
  }
}
