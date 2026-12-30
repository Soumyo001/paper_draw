/*
 * What the art supplies in the cup leave on paper: crayon, marker, paint brush and coloured
 * pencil. The landing page draws with them too, so nothing here may need Three.js.
 *
 * Drawings only remember which way a tool went. So never change what a tool leaves behind, or
 * finished drawings change too.
 */
import { feelOf, pencilRadius, POINT, SIDE, thingsIn } from './pencil.js';

/** The colours in the cup, by name. */
export const PALETTE = {
  black: '#111216',
  red: '#ff4f2b',
  orange: '#ff8a1e',
  pink: '#ff7db8',
  blue: '#2f6bff',
  green: '#2fa56c',
};

/**
 * What a stroke is recorded as: the tool and its colour, like `brush#2f6bff`. Pencil and crayon
 * also feel what lies under the paper, which follows as in `pencilInk`: `crayon#ff8a1e:coin,612,500`.
 */
export const KINDS = ['pencil', 'crayon', 'marker', 'brush'];
export const paintInk = (kind, color, things = []) =>
  [`${kind}${color}`, things.map(({ name, x, y }) => `${name},${x},${y}`).join(';')].filter(Boolean).join(':');
export const isPaint = (ink) => /^[a-z]+#/.test(ink);
export const partsOf = (ink) => {
  const [paint] = ink.split(':');
  const [kind, color] = paint.split('#');
  return { kind, color: `#${color}`, things: thingsIn(ink) };
};

const GRAIN = 256;
const BRISTLES = 512;
/** The widest and thinnest a brush gets, in pixels of a 1024px wide drawing. */
export const BRUSH = { most: 19, least: 7 };
/** The speed at which a brush has this radius. */
export const brushSpeed = (radius) => (21 - radius) / 0.75;
const HASTE = brushSpeed(BRUSH.least);

/** How far each tool reaches at a speed, in pixels of a 1024px wide drawing. */
export const RADIUS = {
  pencil: pencilRadius,
  crayon: () => 8.5,
  marker: () => 13,
  // In a hurry, a brush barely touches the paper.
  brush: (speed) => Math.min(Math.max(21 - speed * 0.75, BRUSH.least), BRUSH.most),
};

/** Numbers that look random, but are the same every time. */
function series(seed) {
  return () => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

/** The tooth of the paper as wax feels it: a tile that repeats, coarser than what graphite finds. */
const tooth = (() => {
  const next = series(23);
  const noise = Float32Array.from({ length: GRAIN * GRAIN }, next);
  const at = (x, y) => noise[(y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))];
  return noise.map((value, i) => {
    const [x, y] = [i % GRAIN, Math.floor(i / GRAIN)];
    // Bumps of about three pixels, with some smaller ones on top.
    const bump = (at(x >> 1, (y >> 1) + 90) * 2 + at((x + 1) >> 1, (y >> 1) + 90) + at(x >> 1, ((y + 1) >> 1) + 90)) / 4;
    return bump * 0.72 + ((value + at(x + 1, y) + at(x, y + 1)) / 3) * 0.28;
  });
})();

/** Bristles from one side of the brush to the other: how much paint each holds, and how light it is. */
const bristles = (() => {
  const next = series(71);
  const smooth = (knots) => {
    const values = Array.from({ length: knots + 2 }, next);
    return (i) => {
      const place = (i / BRISTLES) * knots;
      const k = Math.floor(place);
      return values[k] + (values[k + 1] - values[k]) * (place - k);
    };
  };
  const [thick, thin, light] = [smooth(15), smooth(46), smooth(26)];
  return {
    paint: Float32Array.from({ length: BRISTLES }, (_, i) => thick(i) * 0.45 + thin(i) * 0.55),
    light: Float32Array.from({ length: BRISTLES }, (_, i) => (light(i) - 0.45) * 0.2),
    /** How far each trails behind where the brush is put down. */
    length: Float32Array.from({ length: BRISTLES }, (_, i) => thin(i) * 0.35),
  };
})();

const clamp = (value) => Math.min(Math.max(value, 0), 1);

/** How much of a pencil or crayon stays on the paper, from 0 to 1, at a `distance` from its middle. */
const rub = {
  crayon: (i, distance, touch) => clamp((tooth[i] - 0.25 - distance * distance * 0.3 + (touch - 0.5) * 1.5) * 7) * 0.94,
  pencil: (i, distance, touch, lying) =>
    clamp((tooth[i] - 0.24 - lying * 0.18 - distance ** 4 * 0.4 + (touch - 0.5) * 1.3) * 5) * (0.92 - lying * 0.2),
};

/**
 * Paints a short piece of a line with one of the tools onto `pixels`, an ImageData whose
 * top left corner is at `left` and `top`. Everything is in pixels.
 *
 * `before` is where the line came from, or null at its beginning: a brush needs it to turn a
 * corner. `feel` tells how firmly the paper is touched somewhere, as things can lie underneath.
 */
export function paintPiece(pixels, { kind, color, from, to, before, radius, speed, feel = () => 0.5 }) {
  const { data, width, height, left, top } = pixels;
  const paint = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
  const [[x0, y0], [x1, y1]] = [from, to];
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length = Math.hypot(dx, dy);
  if (kind === 'brush' && length === 0) return;
  // Two short pieces leave as much as a long one.
  const share = 1 - 0.5 ** (length / (radius * 0.7) + 0.1);
  const lying = kind === 'pencil' ? (pencilRadius(speed) - POINT) / (SIDE - POINT) : 0;
  const dry = kind === 'brush' ? clamp((Math.min(speed, HASTE) - 6) / (HASTE - 6)) * 0.85 : 0;

  let bend = null;
  if (kind === 'brush' && before) {
    const [bx, by] = [x0 - before[0], y0 - before[1]];
    const size = Math.hypot(bx, by);
    bend = size > 0 ? [bx / size, by / size] : null;
  }

  const reach = radius + 1;
  const back = kind === 'brush' && !bend ? reach * 1.1 : reach;
  const x2 = Math.min(Math.ceil(Math.max(x0, x1) + back), left + width - 1);
  const y2 = Math.min(Math.ceil(Math.max(y0, y1) + back), top + height - 1);
  for (let y = Math.max(Math.floor(Math.min(y0, y1) - back), top); y <= y2; y++) {
    for (let x = Math.max(Math.floor(Math.min(x0, x1) - back), left); x <= x2; x++) {
      const [px, py] = [x - x0, y - y0];
      let amount;
      let light = 0;

      if (kind === 'brush') {
        const along = (px * dx + py * dy) / length;
        if (along >= length) continue;
        let across = (dx * py - dy * px) / length;
        if (along < 0 && bend) {
          // In a turn, the outer bristles have further to go. The piece before did the rest.
          if (px * bend[0] + py * bend[1] < 0) continue;
          across = Math.sign(across) * Math.hypot(px, py);
        }
        if (Math.abs(across) > radius) continue;
        const i = Math.floor(((across / radius + 1) / 2) * (BRISTLES - 1));
        if (along < 0 && !bend && -along > bristles.length[i] * radius) continue;
        const edge = clamp(radius - Math.abs(across));
        const held = bristles.paint[i];
        // A brush that runs dry only paints the hills of the paper.
        const grain = tooth[(y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))];
        const skipped = clamp((grain - (dry * 0.75 - held * 0.55)) * 9);
        amount = edge * clamp(0.5 + held * 0.75) * skipped;
        light = bristles.light[i];
      } else {
        const t = clamp((px * dx + py * dy) / (length * length || 1));
        const distance = Math.hypot(px - dx * t, py - dy * t);
        if (distance > radius) continue;
        if (kind === 'marker') amount = clamp(radius - distance);
        else amount = rub[kind]((y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1)), distance / radius, feel(x, y), lying) * share;
      }
      if (amount <= 0) continue;

      const i = ((y - top) * width + x - left) * 4;
      const under = data[i + 3] / 255;
      const after = amount + under * (1 - amount);
      for (let c = 0; c < 3; c++) {
        let fresh = paint[c] + light * 255;
        // Marker ink is clear: what is darker shows through.
        if (kind === 'marker') fresh = fresh * (1 - under) + Math.min(fresh, data[i + c]) * under;
        data[i + c] = (fresh * amount + data[i + c] * under * (1 - amount)) / after;
      }
      data[i + 3] = after * 255;
    }
  }
}

/** Paints a mark of a layer. `before` is the one it follows, if any. */
export function paintLine({ canvas, ctx }, ink, { from, to, speed }, before) {
  const { kind, color, things } = partsOf(ink);
  const scale = canvas.width / 1024;
  const pixel = ({ x, y }) => [x * canvas.width, (1 - y) * canvas.height];
  const [start, end] = [pixel(from), pixel(to)];
  const radius = RADIUS[kind](speed) * scale;
  // Where the line left the paper in between, a new one begins.
  const follows = before && before.to.x === from.x && before.to.y === from.y;

  const reach = Math.ceil(radius * 1.1) + 2;
  const left = Math.floor(Math.min(start[0], end[0])) - reach;
  const top = Math.floor(Math.min(start[1], end[1])) - reach;
  const width = Math.ceil(Math.abs(end[0] - start[0])) + reach * 2 + 1;
  const height = Math.ceil(Math.abs(end[1] - start[1])) + reach * 2 + 1;
  const image = ctx.getImageData(left, top, width, height);
  paintPiece(
    { data: image.data, width, height, left, top },
    { kind, color, from: start, to: end, before: follows ? pixel(before.from) : null, radius, speed, feel: things.length ? feelOf(ink) : undefined },
  );
  ctx.putImageData(image, left, top);
}
