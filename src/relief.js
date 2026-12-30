/*
 * The things that can lie under the paper, and what they feel like through it. They are drawn
 * here as heights: white is high, black is low, and clear is the desk.
 *
 * Drawings remember which thing lay where, not what it looked like. So never change a thing
 * that exists, or the drawings that were made with it change too: add another one instead.
 */

/** Pixels per unit of the scene, as in the drawing. */
const DETAIL = 204.8;
/** How far the paper bends around edges, in pixels. */
const STIFFNESS = 7;

const TURN = Math.PI * 2;
const gray = (height) => `rgb(${Array(3).fill(Math.round(height * 255))})`;

function circle(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TURN);
}

function line(ctx, width, height, ...points) {
  ctx.lineWidth = width;
  ctx.strokeStyle = gray(height);
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function polygon(ctx, height, ...points) {
  ctx.fillStyle = gray(height);
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

/** A coin with a paper plane on it, within a circle of beads. */
function drawCoin(ctx) {
  ctx.fillStyle = gray(0.45);
  circle(ctx, 0, 0, 0.98);
  ctx.fill();
  ctx.lineWidth = 0.07;
  ctx.strokeStyle = gray(1);
  circle(ctx, 0, 0, 0.93);
  ctx.stroke();
  ctx.fillStyle = gray(0.95);
  for (let i = 0; i < 40; i++) {
    circle(ctx, Math.cos((i / 40) * TURN) * 0.8, Math.sin((i / 40) * TURN) * 0.8, 0.032);
    ctx.fill();
  }

  polygon(ctx, 0.95, [0.58, -0.4], [-0.6, -0.06], [-0.2, 0.1]);
  polygon(ctx, 0.75, [0.58, -0.4], [-0.2, 0.1], [-0.12, 0.44], [-0.02, 0.2]);
  polygon(ctx, 0.95, [0.58, -0.4], [-0.02, 0.2], [0.3, 0.38]);
  line(ctx, 0.022, 0.2, [0.58, -0.4], [-0.2, 0.1]);
  line(ctx, 0.022, 0.2, [0.58, -0.4], [-0.02, 0.2]);
  for (const [y, from, to] of [[0.3, -0.52, -0.26], [0.42, -0.42, -0.22], [0.54, -0.3, -0.12]]) {
    line(ctx, 0.03, 0.9, [from, y], [to, y - 0.05]);
  }
  for (const angle of [-2.3, -2.0, -1.7]) {
    circle(ctx, Math.cos(angle) * 0.58, Math.sin(angle) * 0.58, 0.04);
    ctx.fillStyle = gray(0.95);
    ctx.fill();
  }
}

/** A beech leaf, with its veins up. */
function drawLeaf(ctx) {
  const half = (y) => 0.52 * Math.sin(Math.PI * Math.min(Math.max((y + 0.86) / 1.5, 0), 1) ** 0.85) ** 0.8;
  const outline = [];
  for (let i = 0; i <= 90; i++) {
    const y = -0.86 + (1.5 * i) / 90;
    outline.push([half(y) + (i % 6 < 3 ? 0.008 : -0.008), y]);
  }
  polygon(ctx, 0.42, ...outline, ...outline.toReversed().map(([x, y]) => [-x, y]));

  for (let i = 0; i < 11; i++) {
    const y = 0.56 - i * 0.122;
    for (const side of [-1, 1]) {
      const end = y - 0.2 - 0.02 * i;
      const reach = half(end) * 0.96;
      const at = (t) => [side * reach * t, y + (end - y) * t ** 1.25];
      line(ctx, 0.02, 0.95, at(0), at(0.25), at(0.5), at(0.75), at(1));
      // Finer veins connect it with the next one.
      for (const t of [0.2, 0.36, 0.52, 0.68, 0.84]) {
        const [x, top] = at(t);
        line(ctx, 0.007, 0.72, [x, top], [x + side * 0.018, top - 0.055], [x + side * 0.004, top - 0.11]);
      }
    }
  }
  line(ctx, 0.036, 1, [0, -0.84], [0.004, -0.2], [0, 0.6]);
  line(ctx, 0.05, 1, [0, 0.58], [0.01, 0.78], [0.05, 0.97]);
}

/** An old key. */
function drawKey(ctx) {
  ctx.strokeStyle = gray(0.85);
  ctx.lineWidth = 0.1;
  for (const [x, y] of [[-0.13, -0.68], [0.13, -0.68], [0, -0.86]]) {
    circle(ctx, x, y, 0.115);
    ctx.stroke();
  }
  polygon(ctx, 0.85, [-0.055, -0.56], [0.055, -0.56], [0.055, 0.96], [-0.055, 0.96]);
  polygon(ctx, 0.85, [0, 0.52], [0.3, 0.52], [0.3, 0.64], [0.2, 0.64], [0.2, 0.7], [0.3, 0.7], [0.3, 0.88], [0, 0.88]);
  for (const y of [-0.5, -0.42, 0.42]) polygon(ctx, 1, [-0.1, y - 0.028], [0.1, y - 0.028], [0.1, y + 0.028], [-0.1, y + 0.028]);
  line(ctx, 0.022, 1, [0, -0.36], [0, 0.36]);
}

/** A round piece of lace. */
function drawLace(ctx) {
  const ring = (radius, width) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = gray(1);
    circle(ctx, 0, 0, radius);
    ctx.stroke();
  };
  for (const [radius, width] of [[0.1, 0.05], [0.3, 0.03], [0.56, 0.03], [0.6, 0.02], [0.8, 0.03]]) ring(radius, width);
  const around = (count, draw) => {
    for (let i = 0; i < count; i++) {
      ctx.save();
      ctx.rotate((i / count) * TURN);
      draw(i);
      ctx.restore();
    }
  };
  around(12, () => {
    line(ctx, 0.022, 0.95, [0.12, 0], [0.3, 0]);
    ctx.beginPath();
    ctx.ellipse(0.43, 0, 0.12, 0.062, 0, 0, TURN);
    ctx.stroke();
    line(ctx, 0.016, 0.9, [0.34, 0], [0.52, 0]);
  });
  around(36, () => line(ctx, 0.016, 0.9, [0.6, 0], [0.8, 0.07], [0.6, 0.105]));
  around(24, () => {
    ctx.lineWidth = 0.028;
    ctx.strokeStyle = gray(1);
    circle(ctx, 0.87, 0, 0.075);
    ctx.stroke();
    ctx.fillStyle = gray(1);
    circle(ctx, 0.965, 0, 0.022);
    ctx.fill();
  });
}

/** Everything that can lie under the paper, with its size in units of the scene. Only add to its end. */
export const THINGS = {
  coin: { size: 1.9, draw: drawCoin },
  leaf: { size: 3.1, draw: drawLeaf },
  key: { size: 2.8, draw: drawKey },
  lace: { size: 2.7, draw: drawLace },
};

const once = (create) => {
  const known = new Map();
  return (name) => known.get(name) ?? known.set(name, create(name)).get(name);
};

/** A picture of a thing's heights. */
export const heightsOf = once((name) => {
  const { size, draw } = THINGS[name];
  const pixels = Math.round(size * DETAIL);
  const canvas = Object.assign(document.createElement('canvas'), { width: pixels, height: pixels });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(pixels / 2, 0, 0, pixels / 2, pixels / 2, pixels / 2);
  ctx.lineCap = ctx.lineJoin = 'round';
  draw(ctx);
  return canvas;
});

/** Averages each value with its neighbours in a row, or in a column. */
function blur(values, size, step, across) {
  const result = new Float32Array(values.length);
  const reach = STIFFNESS;
  for (let i = 0; i < size; i++) {
    const start = i * across;
    let sum = 0;
    for (let k = -reach; k < size + reach; k++) {
      if (k + reach < size) sum += values[start + (k + reach) * step];
      if (k - reach > 0) sum -= values[start + (k - reach - 1) * step];
      if (k >= 0 && k < size) result[start + k * step] = sum / (reach * 2 + 1);
    }
  }
  return result;
}

/**
 * How firmly a pencil touches the paper above a thing, pixel by pixel, from 0 to 1; 0.5 is as
 * firm as elsewhere. Only edges can be felt: paper is stiff, and lies flat on what is flat.
 */
export const reliefOf = once((name) => {
  const canvas = heightsOf(name);
  const size = canvas.width;
  const { data } = canvas.getContext('2d').getImageData(0, 0, size, size);
  const heights = Float32Array.from({ length: size * size }, (_, i) => (data[i * 4] * data[i * 4 + 3]) / 65_025);
  let smooth = heights;
  for (let pass = 0; pass < 2; pass++) smooth = blur(blur(smooth, size, 1, size), size, size, 1);
  return { size, touch: heights.map((height, i) => Math.min(Math.max(0.5 + (height - smooth[i]) * 1.5, 0), 1)) };
});

/** The bump that a thing makes in the paper, in the light from the top left. */
export const bumpOf = once((name) => {
  const { size, touch } = reliefOf(name);
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < touch.length; i++) {
    const slope = touch[i] - (touch[i + 3 * size + 3] ?? 0.5);
    image.data.fill(slope > 0 ? 0 : 255, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = Math.min(Math.abs(slope) * 70, 34);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
});
