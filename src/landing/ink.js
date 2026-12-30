/*
 * Drawings made of strokes: `{ color, points, width }`, with points as `[x, y]`. The pens on
 * the landing page draw them, a bit unsteadily, as a hand does.
 */
export const INKS = { red: '#e3001b', green: '#007a1f', blue: '#1722e6', black: '#111216' };
/** Secret ink under the UV lamp. */
export const GLOW = '#3dffa8';

/** A canvas's context, on which the drawing is `width` units wide. */
export function contextOf(canvas, width) {
  const ctx = canvas.getContext('2d');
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

/** Shades an area with lines from `top(x)` to `bottom(x)`, for every x between two others. */
export function hatch(color, [start, end, step], top, bottom, width = 2.6, lean = 0) {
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

/** Draws a stroke up to its point `i`, coming from the one before. Lines swell and thin a little. */
export function drawStep(ctx, { color, points, width }, i) {
  const ends = Math.min(1, 0.6 + Math.min(i, points.length - i) * 0.08);
  drawPiece(ctx, color, points[i - 1], points[i], width * (0.86 + 0.2 * Math.sin(i * 0.09)) * ends);
}

export function drawStrokes(ctx, strokes) {
  for (const stroke of strokes) for (let i = 1; i < stroke.points.length; i++) drawStep(ctx, stroke, i);
}
