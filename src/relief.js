/*
 * The things that can lie under the paper, and what they feel like through it. They are drawn
 * here as heights: white is high, black is low, and clear is the desk.
 *
 * Drawings remember which thing lay where, not what it looked like. So never change a thing
 * that exists, or the drawings that were made with it change too: add another one instead.
 */

import { isPlate, MAX_LEVEL, plateNamed } from './plates.js';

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

/** Repeats a drawing around the middle. */
function around(ctx, count, draw) {
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.rotate((i / count) * TURN);
    draw(i);
    ctx.restore();
  }
}

function dot(ctx, height, x, y, radius) {
  ctx.fillStyle = gray(height);
  circle(ctx, x, y, radius);
  ctx.fill();
}

function ring(ctx, width, height, x, y, radius) {
  ctx.lineWidth = width;
  ctx.strokeStyle = gray(height);
  circle(ctx, x, y, radius);
  ctx.stroke();
}

/** Points along a curve, which is a function of numbers from 0 to 1. */
const along = (steps, curve) => Array.from({ length: steps + 1 }, (_, i) => curve(i / steps));

/** A feather with a few gaps in its vane. */
function drawFeather(ctx) {
  const shaft = (t) => [0.2 * Math.sin(t * 2.2) - 0.1, 0.96 - t * 1.88];
  const reach = (t) => 0.36 * Math.sin(Math.PI * Math.min(Math.max((t - 0.2) / 0.8, 0), 1) ** 0.75) ** 0.85;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 74; i++) {
      const t = 0.22 + (i / 74) * 0.76;
      // The barbs of a feather cling together, except where it's worn.
      const gap = [17, 18, 41, 42, 58].includes(i + (side > 0 ? 6 : 0));
      const [x, y] = shaft(t);
      const long = reach(t) * (side > 0 ? 1 : 0.8);
      // Short barbs hug the shaft, which gives it a pointed tip.
      const rise = Math.min(long / 0.2, 1);
      const end = [x + side * long, y - 0.16 * rise - long * 0.5];
      if (gap) continue;
      line(ctx, 0.017, 0.62 + 0.38 * (i % 2), [x, y], [x + side * long * 0.55, y - 0.05 * rise - long * 0.2], end);
    }
  }
  line(ctx, 0.034, 1, ...along(30, shaft));
}

/** A fern frond. */
function drawFern(ctx) {
  const stem = (t) => [0.14 * Math.sin(t * 2.6) - 0.07, 0.97 - t * 1.92];
  const pairs = 13;
  for (let i = 0; i < pairs; i++) {
    const t = 0.17 + (i / pairs) * 0.8;
    const long = (0.7 * (1 - i / pairs) ** 0.85 + 0.03) * (i === 0 ? 0.82 : 1);
    const [x, y] = stem(t);
    for (const side of [-1, 1]) {
      const at = (u) => [x + side * long * u, y - long * 0.3 * u];
      const count = Math.max(Math.round(long / 0.062), 1);
      for (let k = 0; k < count; k++) {
        const u = (k + 0.7) / count;
        const [px, py] = at(u);
        const size = 0.03 + 0.032 * (1 - u) * (1 - i / pairs);
        for (const flip of [-1, 1]) {
          ctx.fillStyle = gray(0.85);
          ctx.beginPath();
          ctx.ellipse(px + side * size * 0.25, py + flip * size * 0.8, size * 0.9, 0.021, side * flip * 1.15, 0, TURN);
          ctx.fill();
        }
      }
      line(ctx, 0.016, 1, at(0), at(1));
    }
  }
  line(ctx, 0.03, 1, ...along(24, stem));
}

/** A snowflake. */
function drawSnowflake(ctx) {
  around(ctx, 6, () => {
    line(ctx, 0.05, 1, [0, 0], [0, -0.95]);
    for (const [y, long] of [[0.3, 0.16], [0.48, 0.3], [0.66, 0.22], [0.82, 0.12]]) {
      for (const side of [-1, 1]) line(ctx, 0.038, 0.95, [0, -y], [side * long * 0.87, -y - long * 0.5]);
    }
    polygon(ctx, 0.7, [0, 0], [-0.13, -0.225], [0, -0.3], [0.13, -0.225]);
    line(ctx, 0.022, 1, [-0.13, -0.225], [0, -0.3], [0.13, -0.225]);
    dot(ctx, 1, 0, -0.95, 0.04);
  });
  dot(ctx, 1, 0, 0, 0.07);
}

/** A gear with six spokes. */
function drawGear(ctx) {
  const teeth = 18;
  const outline = [];
  for (let i = 0; i < teeth; i++) {
    for (const [part, radius] of [[-0.27, 0.8], [-0.17, 0.96], [0.17, 0.96], [0.27, 0.8]]) {
      const angle = ((i + part) / teeth) * TURN;
      outline.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    }
  }
  polygon(ctx, 0.75, ...outline);
  ring(ctx, 0.025, 1, 0, 0, 0.74);
  // What is cut out lies as low as the desk.
  dot(ctx, 0, 0, 0, 0.58);
  around(ctx, 6, () => polygon(ctx, 0.75, [-0.08, 0], [-0.05, -0.62], [0.05, -0.62], [0.08, 0]));
  dot(ctx, 0.85, 0, 0, 0.26);
  ring(ctx, 0.03, 1, 0, 0, 0.2);
  dot(ctx, 0, 0, 0, 0.1);
  around(ctx, 6, () => dot(ctx, 0.2, 0, -0.67, 0.025));
}

/** A scallop shell. */
function drawShell(ctx) {
  const ribs = 13;
  const hinge = [0, 0.74];
  const angleOf = (i) => (i / ribs - 0.5) * 2.5;
  const at = (angle, distance) => [hinge[0] + Math.sin(angle) * distance, hinge[1] - Math.cos(angle) * distance];
  const long = (angle) => 1.52 - 0.56 * Math.abs(angle / 1.25) ** 1.8;
  polygon(ctx, 0.55, [-0.34, 0.66], [0.34, 0.66], [0.27, 0.92], [-0.27, 0.92]);
  for (let i = 0; i < ribs; i++) {
    const [from, middle, to] = [angleOf(i), angleOf(i + 0.5), angleOf(i + 1)];
    polygon(ctx, 0.4, hinge, at(from, long(from) * 0.965), at(middle, long(middle)), at(to, long(to) * 0.965));
    polygon(ctx, 0.95, hinge, at(middle - 0.055, long(middle) * 0.97), at(middle, long(middle)), at(middle + 0.055, long(middle) * 0.97));
  }
  // It grew in steps, which left lines.
  for (const share of [0.5, 0.68, 0.82, 0.92]) {
    line(ctx, 0.016, 0.3, ...along(60, (t) => {
      const angle = (t - 0.5) * 2.46;
      return at(angle, long(angle) * share);
    }));
  }
  for (const x of [-0.18, -0.06, 0.06, 0.18]) line(ctx, 0.022, 1, [x, 0.76], [x * 1.1, 0.89]);
}

/** A stamp with a sailing boat. */
function drawStamp(ctx) {
  polygon(ctx, 0.5, [-0.72, -0.92], [0.72, -0.92], [0.72, 0.92], [-0.72, 0.92]);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= 12; i++) for (const x of [-0.72, 0.72]) dot(ctx, 1, x, -0.92 + (i / 12) * 1.84, 0.045);
  for (let i = 0; i <= 9; i++) for (const y of [-0.92, 0.92]) dot(ctx, 1, -0.72 + (i / 9) * 1.44, y, 0.045);
  ctx.restore();
  line(ctx, 0.03, 1, [-0.57, -0.77], [0.57, -0.77], [0.57, 0.77], [-0.57, 0.77], [-0.57, -0.77]);

  dot(ctx, 1, -0.32, -0.48, 0.11);
  for (let i = 0; i < 10; i++) {
    const [x, y] = [Math.cos((i / 10) * TURN), Math.sin((i / 10) * TURN)];
    line(ctx, 0.016, 1, [-0.32 + x * 0.145, -0.48 + y * 0.145], [-0.32 + x * 0.19, -0.48 + y * 0.19]);
  }
  polygon(ctx, 1, [0.08, -0.58], [0.08, 0.2], [0.46, 0.2]);
  polygon(ctx, 0.9, [0.02, -0.42], [0.02, 0.2], [-0.27, 0.2]);
  polygon(ctx, 1, [-0.36, 0.27], [0.5, 0.27], [0.34, 0.45], [-0.22, 0.45]);
  for (const [y, shift] of [[0.53, 0], [0.61, 1.6], [0.69, 3.2]]) {
    line(ctx, 0.022, 0.95, ...along(50, (t) => [-0.5 + t, y + 0.018 * Math.sin(t * 24 + shift)]));
  }
}

/** A butterfly with open wings. */
function drawButterfly(ctx) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const upper = () => {
      ctx.beginPath();
      ctx.moveTo(0.04, -0.14);
      ctx.bezierCurveTo(0.24, -0.6, 0.66, -0.84, 0.94, -0.72);
      ctx.bezierCurveTo(1, -0.48, 0.84, -0.06, 0.62, 0.02);
      ctx.bezierCurveTo(0.4, 0.08, 0.16, 0.06, 0.04, 0);
      ctx.closePath();
    };
    const lower = () => {
      ctx.beginPath();
      ctx.moveTo(0.04, 0.02);
      ctx.bezierCurveTo(0.26, 0.08, 0.62, 0.04, 0.72, 0.24);
      ctx.bezierCurveTo(0.78, 0.46, 0.58, 0.72, 0.4, 0.76);
      ctx.bezierCurveTo(0.22, 0.72, 0.1, 0.4, 0.04, 0.16);
      ctx.closePath();
    };
    for (const wing of [upper, lower]) {
      ctx.fillStyle = gray(0.4);
      wing();
      ctx.fill();
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = gray(1);
      ctx.stroke();
    }
    for (const [x, y] of [[0.8, -0.68], [0.88, -0.5], [0.82, -0.28], [0.68, -0.1], [0.46, -0.02]]) {
      line(ctx, 0.017, 0.9, [0.06, -0.1], [x * 0.5, y * 0.62 - 0.02], [x, y]);
    }
    for (const [x, y] of [[0.62, 0.16], [0.68, 0.34], [0.56, 0.56], [0.4, 0.68]]) {
      line(ctx, 0.017, 0.9, [0.06, 0.08], [x * 0.5, y * 0.42 + 0.04], [x, y]);
    }
    for (const [x, y, radius] of [[0.6, -0.42, 0.075], [0.46, 0.38, 0.065]]) {
      dot(ctx, 0.1, x, y, radius * 1.5);
      dot(ctx, 1, x, y, radius);
    }
    for (const [x, y] of [[0.82, -0.58], [0.84, -0.4], [0.76, -0.2], [0.58, 0.46], [0.6, 0.27]]) dot(ctx, 1, x, y, 0.026);
    line(ctx, 0.02, 1, [0.02, -0.3], [0.09, -0.52], [0.2, -0.68]);
    dot(ctx, 1, 0.2, -0.68, 0.032);
    ctx.restore();
  }
  ctx.fillStyle = gray(1);
  ctx.beginPath();
  ctx.ellipse(0, 0.06, 0.05, 0.34, 0, 0, TURN);
  ctx.fill();
  dot(ctx, 1, 0, -0.31, 0.06);
  for (const y of [0.08, 0.16, 0.24, 0.32]) line(ctx, 0.014, 0.3, [-0.05, y], [0.05, y]);
}

/** A slice of a branch, with the rings of its years. */
function drawWood(ctx) {
  const edge = (angle, radius) => {
    const wobble = 1 + radius * (0.05 * Math.sin(angle * 2 + 0.6) + 0.03 * Math.sin(angle * 3 + 2) + 0.014 * Math.sin(angle * 7));
    return [0.07 * (1 - radius) + Math.cos(angle) * radius * wobble, -0.05 * (1 - radius) + Math.sin(angle) * radius * wobble];
  };
  const year = (radius) => along(120, (t) => edge(t * TURN, radius));
  polygon(ctx, 0.95, ...year(0.91));
  polygon(ctx, 0.4, ...year(0.82));
  // Good years and bad ones.
  let radius = 0.05;
  for (const growth of [0.05, 0.07, 0.08, 0.06, 0.045, 0.075, 0.085, 0.05, 0.04, 0.07, 0.065]) {
    line(ctx, 0.022, 0.95, ...year(radius));
    radius += growth;
  }
  dot(ctx, 1, 0.07, -0.05, 0.03);
  for (const [angle, from] of [[0.7, 0.3], [2.9, 0.5], [4.6, 0.42]]) {
    polygon(ctx, 0, edge(angle, from), edge(angle - 0.035, 0.9), edge(angle + 0.035, 0.9));
  }
}

/** An ammonite, a fossil. */
function drawAmmonite(ctx) {
  const turns = 3.4;
  const radius = (angle) => 0.94 * Math.exp((angle - turns * TURN) * 0.15);
  const at = (angle, share) => {
    // From one turn of the spiral to the next.
    const inner = radius(angle - TURN);
    const distance = inner + (radius(angle) - inner) * share;
    return [Math.cos(angle) * distance, Math.sin(angle) * distance];
  };
  const spiral = (from, share) => along(260, (t) => at((from + (turns - from) * t) * TURN, share));
  polygon(ctx, 0.35, ...spiral(turns - 1, 1), at(turns * TURN, 0));
  for (let angle = TURN * 0.6; angle < turns * TURN; angle += 0.17) {
    const width = 0.036 * Math.exp((angle - turns * TURN) * 0.12);
    line(ctx, width, 1, at(angle, 0.14), at(angle + 0.05, 0.5), at(angle + 0.02, 0.9));
  }
  line(ctx, 0.022, 0.05, ...spiral(0.4, 0));
  line(ctx, 0.022, 0.9, ...spiral(0.4, 0.99));
  line(ctx, 0.03, 1, at(turns * TURN, 0), at(turns * TURN + 0.05, 0.5), at(turns * TURN, 1));
}

/** A sun with a face. */
function drawSun(ctx) {
  around(ctx, 12, (i) => {
    if (i % 2) {
      polygon(ctx, 0.75, ...along(14, (t) => [-0.1 * (1 - t) + 0.045 * Math.sin(t * 6.3), -0.5 - t * 0.44]),
        ...along(14, (t) => [0.1 * t + 0.045 * Math.sin((1 - t) * 6.3), -0.94 + t * 0.44]));
    } else {
      polygon(ctx, 0.75, [-0.14, -0.48], [0, -0.96], [0.14, -0.48]);
      line(ctx, 0.022, 0.2, [0, -0.56], [0, -0.82]);
    }
  });
  dot(ctx, 0, 0, 0, 0.5);
  dot(ctx, 0.5, 0, 0, 0.46);
  ring(ctx, 0.045, 1, 0, 0, 0.44);
  for (const side of [-1, 1]) {
    line(ctx, 0.032, 1, ...along(12, (t) => [side * (0.08 + t * 0.18), -0.13 - 0.05 * Math.sin(t * Math.PI)]));
    line(ctx, 0.03, 1, ...along(12, (t) => [side * (0.09 + t * 0.16), -0.05 + 0.035 * Math.sin(t * Math.PI)]));
    ring(ctx, 0.018, 0.9, side * 0.25, 0.1, 0.05);
  }
  line(ctx, 0.03, 1, [0.02, -0.1], [0.05, 0.08], [-0.02, 0.09]);
  line(ctx, 0.036, 1, ...along(16, (t) => [-0.16 + t * 0.32, 0.18 + 0.075 * Math.sin(t * Math.PI)]));
}

/** A woven mat. */
function drawWeave(ctx) {
  const count = 7;
  const step = 1.8 / count;
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const [x, y] = [-0.9 + (column + 0.5) * step, -0.9 + (row + 0.5) * step];
      ctx.save();
      ctx.translate(x, y);
      if ((row + column) % 2) ctx.rotate(TURN / 4);
      const [long, wide] = [step * 0.5, step * 0.38];
      polygon(ctx, 0.55, [-long, -wide * 0.8], [-long * 0.6, -wide], [long * 0.6, -wide], [long, -wide * 0.8],
        [long, wide * 0.8], [long * 0.6, wide], [-long * 0.6, wide], [-long, wide * 0.8]);
      for (const part of [-0.62, 0, 0.62]) line(ctx, 0.026, 1, [-long * 0.9, part * wide], [long * 0.9, part * wide]);
      ctx.restore();
    }
  }
}

/** A coat button, still with its thread. */
function drawButton(ctx) {
  dot(ctx, 0.5, 0, 0, 0.95);
  ring(ctx, 0.13, 0.95, 0, 0, 0.86);
  ring(ctx, 0.03, 0.15, 0, 0, 0.74);
  around(ctx, 32, () => line(ctx, 0.028, 1, [0, -0.56], [0, -0.67]));
  ring(ctx, 0.03, 1, 0, 0, 0.48);
  for (const x of [-0.17, 0.17]) for (const y of [-0.17, 0.17]) dot(ctx, 0, x, y, 0.1);
  for (const side of [-1, 1]) {
    for (const shift of [-0.03, 0.03]) line(ctx, 0.034, 1, [-0.17 + shift, -0.17 * side - shift * side], [0.17 + shift, 0.17 * side - shift * side]);
  }
}

/** Everything in the drawer, with its size in units of the scene. Links contain the position, so only add to its end. */
export const THINGS = {
  coin: { size: 1.9, draw: drawCoin },
  leaf: { size: 3.1, draw: drawLeaf },
  key: { size: 2.8, draw: drawKey },
  lace: { size: 2.7, draw: drawLace },
  feather: { size: 3.6, draw: drawFeather },
  fern: { size: 3.6, draw: drawFern },
  snowflake: { size: 2.5, draw: drawSnowflake },
  gear: { size: 2.3, draw: drawGear },
  shell: { size: 2.4, draw: drawShell },
  stamp: { size: 2.4, draw: drawStamp },
  butterfly: { size: 3, draw: drawButterfly },
  wood: { size: 2.6, draw: drawWood },
  ammonite: { size: 2.4, draw: drawAmmonite },
  sun: { size: 2.7, draw: drawSun },
  weave: { size: 2.6, draw: drawWeave },
  button: { size: 1.6, draw: drawButton },
};
/** The size of plates. Photos need more room for their details. */
const PLATE_SIZE = { drawing: 3, photo: 4.6 };
/**
 * How strongly edges can be felt, and how much darker high parts get than low ones. Without
 * that, only the outlines of what is on a plate could be seen.
 */
const FEEL = { thing: { edges: 1.5, tone: 0 }, drawing: { edges: 1.5, tone: 0.4 }, photo: { edges: 0.6, tone: 1.2 } };
/** The height of a plate that feels like the desk around it. */
const LEVEL = { drawing: 0, photo: 0.5 };

const kindOf = (name) => (isPlate(name) ? (plateNamed(name).photo ? 'photo' : 'drawing') : 'thing');

/** The size of a thing, in units of the scene. */
export const sizeOf = (name) => (PLATE_SIZE[kindOf(name)] ?? THINGS[name].size);
const pixelsOf = (name) => Math.round(sizeOf(name) * DETAIL);

/** The heights of a plate in the middle of a square, from 0 to 1, or -1 beside it. */
function plateHeights(name, pixels) {
  const { width, height, levels } = plateNamed(name);
  const scale = Math.max(width, height) / pixels;
  const level = (x, y) => levels[Math.min(Math.max(y, 0), height - 1) * width + Math.min(Math.max(x, 0), width - 1)];
  // Not left to a canvas, as every browser enlarges pictures a little differently.
  return Float32Array.from({ length: pixels * pixels }, (_, i) => {
    const x = ((i % pixels) + 0.5 - pixels / 2) * scale + width / 2;
    const y = (Math.floor(i / pixels) + 0.5 - pixels / 2) * scale + height / 2;
    if (x < 0 || y < 0 || x >= width || y >= height) return -1;
    const [left, top] = [Math.floor(x - 0.5), Math.floor(y - 0.5)];
    const [u, v] = [x - 0.5 - left, y - 0.5 - top];
    const upper = level(left, top) * (1 - u) + level(left + 1, top) * u;
    const lower = level(left, top + 1) * (1 - u) + level(left + 1, top + 1) * u;
    return (upper * (1 - v) + lower * v) / MAX_LEVEL;
  });
}

/** A picture of a thing's heights, in any size. */
export function drawHeights(name, pixels) {
  const canvas = Object.assign(document.createElement('canvas'), { width: pixels, height: pixels });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (isPlate(name)) {
    const image = ctx.createImageData(pixels, pixels);
    plateHeights(name, pixels).forEach((height, i) => {
      // The plate itself can be seen too. A photo looks like one, though its dark parts are high.
      const shine = plateNamed(name).photo ? 1 - height : height;
      if (height >= 0) image.data.set([...Array(3).fill(90 + shine * 165), 255], i * 4);
    });
    ctx.putImageData(image, 0, 0);
    return canvas;
  }
  ctx.setTransform(pixels / 2, 0, 0, pixels / 2, pixels / 2, pixels / 2);
  ctx.lineCap = ctx.lineJoin = 'round';
  THINGS[name].draw(ctx);
  return canvas;
}

const once = (create) => {
  const known = new Map();
  return (name) => known.get(name) ?? known.set(name, create(name)).get(name);
};

/** The heights of a thing above the desk, for every pixel of the drawing that it can lie under. */
function measure(name, size) {
  if (isPlate(name)) return plateHeights(name, size).map((height) => (height < 0 ? 0 : height - LEVEL[kindOf(name)]));
  const { data } = drawHeights(name, size).getContext('2d').getImageData(0, 0, size, size);
  return Float32Array.from({ length: size * size }, (_, i) => (data[i * 4] * data[i * 4 + 3]) / 65_025);
}

/** The same in the resolution of the drawing. */
export const heightsOf = once((name) => drawHeights(name, pixelsOf(name)));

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
  const size = pixelsOf(name);
  const heights = measure(name, size);
  const { edges, tone } = FEEL[kindOf(name)];
  let smooth = heights;
  for (let pass = 0; pass < 2; pass++) smooth = blur(blur(smooth, size, 1, size), size, size, 1);
  return { size, touch: heights.map((height, i) => Math.min(Math.max(0.5 + (height - smooth[i]) * edges + height * tone, 0), 1)) };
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
