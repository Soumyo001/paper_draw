import { PALETTE } from '../paint.js';
import { drawPiece, drawStrokes, fill, GLOW, hatch, INKS, oval, paint, pen, pointsAlong } from './ink.js';

const { red: RED, green: GREEN, blue: BLUE, black: BLACK } = INKS;
const TURN = Math.PI * 2;

/** A sailing boat on the waves, 760 units wide. `time`, from 0 to 1, rocks it once. */
export function boat(time) {
  const angle = Math.sin(time * TURN) * 0.085;
  const lift = Math.cos(time * TURN) * 7;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const rock = ([x, y]) => {
    const [dx, dy] = [x - 408, y - 392];
    return [408 + dx * cos - dy * sin, 392 + dx * sin + dy * cos + lift];
  };
  const wave = (y, phase) => {
    const height = (x) => y + Math.sin(x / 26 + phase - time * TURN) * 9;
    let path = `M18 ${height(0)}`;
    for (let x = 30; x <= 742; x += 12) path += ` L${x} ${height(x)}`;
    return path;
  };
  const hill = (x, height, middle, width) => height * Math.exp(-(((x - middle) / width) ** 2));
  const flap = Math.sin(time * TURN * 2) * 5;

  return [
    ...pen(GREEN, 'M16 336 C60 260 90 232 132 233 C176 234 206 300 276 344 M566 344 C620 300 650 262 690 262 C716 262 730 282 746 300'),
    ...hatch(GREEN, [40, 240, 13], (x) => 352 - hill(x, 112, 130, 78), () => 346, 2.4, 10),
    ...hatch(GREEN, [626, 738, 13], (x) => 350 - hill(x, 80, 690, 62), () => 340, 2.4, 10),
    ...sun(),
    ...[
      ...hatch(RED, [414, 514, 11], (x) => 166 + (x - 414) * 1.6, () => 344, 2.4, 12),
      ...pen(RED, 'M407 152 C452 214 502 290 524 350 L407 350 L407 152 M394 172 C372 232 334 300 302 350 L394 350 L394 172'),
      ...pen(BLACK, 'M400 136 L401 360 M401 137 L434 149 L401 162 M284 361 L542 361 C534 386 512 404 486 407 L336 407 C310 402 294 386 284 361 M330 384 L500 384', 4.4),
    ].map((stroke) => ({ ...stroke, points: stroke.points.map(rock) })),
    ...pen(BLUE, [wave(432, 0), wave(462, 1.5), wave(492, 3)].join(' '), 4.4),
    ...pen(BLACK, `M108 92 Q122 ${76 + flap} 134 92 Q146 ${76 + flap} 160 92 M182 128 Q193 ${115 - flap} 203 128 Q213 ${115 - flap} 224 128`),
  ];
}

const sun = () =>
  pen(RED, 'M590 78 A40 40 0 1 1 589.8 78 M590 56 L590 34 M634 80 L650 64 M652 118 L676 118 M634 156 L650 172 M546 156 L530 172 M528 118 L504 118 M546 80 L530 64');

/** The boat again, 760 units wide, in crayon, paint, marker, pen and pencil. */
export function colourBoat() {
  const hill = (x) => 345 - Math.max(112 * Math.exp(-(((x - 130) / 92) ** 2)), 84 * Math.exp(-(((x - 690) / 72) ** 2)));
  const ground = () => 350;
  return [
    ...fill('crayon', 'orange', [538, 642, 8], ...oval(590, 118, 54, 54), 13),
    ...fill('crayon', 'green', [16, 280, 8], hill, ground, 13),
    ...fill('crayon', 'green', [566, 744, 8], hill, ground, 13),
    ...paint('brush', 'blue', 'M18 384 C70 372 120 396 170 384 S240 378 272 386 M562 384 C610 374 660 396 742 382', 24),
    ...paint('brush', 'blue', 'M20 432 C120 418 200 446 310 432 S520 420 620 434 S710 430 742 428', 30),
    ...paint('brush', 'blue', 'M30 466 C160 452 260 482 400 466 S620 456 736 468 M18 502 C130 490 240 516 380 502 S640 492 742 504', 28),
    ...fill('marker', 'pink', [416, 508, 8], (x) => 176 + (x - 414) * 1.55, () => 340, 16),
    ...fill('marker', 'orange', [318, 386, 8], (x) => 338 - (x - 318) * 2, () => 340, 16),
    ...fill('marker', 'red', [306, 520, 9], () => 371, (x) => (x < 340 ? 380 : x > 490 ? 382 : 396), 16),
    ...pen(BLACK, 'M400 136 L401 360 M401 137 L434 149 L401 162 M407 152 C452 214 502 290 524 350 L407 350 L407 152 M394 172 C372 232 334 300 302 350 L394 350 L394 172 M284 361 L542 361 C534 386 512 404 486 407 L336 407 C310 402 294 386 284 361 M330 384 L500 384'),
    ...pen(BLACK, 'M16 330 C60 260 90 232 132 233 C176 234 206 300 282 346 M566 344 C620 300 650 262 690 262 C716 262 730 282 746 300'),
    ...pen(BLACK, 'M590 46 L590 26 M641 67 L655 53 M662 118 L682 118 M641 169 L654 183 M518 118 L498 118 M539 67 L525 53 M108 92 Q122 76 134 92 Q146 76 160 92 M182 128 Q193 115 203 128 Q213 115 224 128'),
    ...graphite('M252 108 C240 82 274 66 290 82 C300 56 344 58 348 86 C374 82 380 112 356 114 L262 114', 3.4),
  ];
}

const graphite = (path, width) => paint('pencil', 'black', path, width).map((stroke) => ({ ...stroke, speed: 1 }));

/**
 * The boat for the sheet on the desk, 1000 units wide: crayon and paint are there from the
 * start, and the rest is what the other tools still draw.
 */
export function unfinishedBoat() {
  const strokes = colourBoat().map((stroke) => ({
    ...stroke,
    width: stroke.width * 1.3,
    points: stroke.points.map(([x, y]) => [x * 1.3 + 6, y * 1.3]),
  }));
  const first = strokes.findIndex(({ kind }) => kind === 'marker');
  return { drawn: strokes.slice(0, first), missing: strokes.slice(first) };
}

/** One petal of the flower, pointing in a direction. */
function petal(angle) {
  const at = (along, across) =>
    `${200 + Math.cos(angle) * along - Math.sin(angle) * across} ${150 + Math.sin(angle) * along + Math.cos(angle) * across}`;
  return paint('brush', 'pink', `M${at(22, 0)} Q${at(70, 14)} ${at(108, 0)}`, 48);
}

/** Drawings of 400 by 480 units. */
export const PICTURES = {
  cat: () => [
    ...fill('crayon', 'orange', [140, 260, 8], ...oval(200, 172, 62, 62), 13),
    ...fill('crayon', 'orange', [122, 278, 8], ...oval(200, 335, 80, 92), 13),
    ...fill('crayon', 'orange', [150, 184, 8], (x) => 78 + (x - 150) * 0.8, () => 130, 11),
    ...fill('crayon', 'orange', [216, 250, 8], (x) => 105 - (x - 216) * 0.8, () => 130, 11),
    ...paint('crayon', 'orange', 'M284 414 C346 412 358 344 330 318', 17),
    ...paint('crayon', 'red', 'M200 108 L200 136 M182 112 L185 132 M218 112 L215 132 M128 300 L158 306 M122 332 L154 336 M272 300 L242 306 M278 332 L246 336', 9),
    ...pen(BLACK, 'M138 152 L146 64 L186 100 Q200 96 214 100 L254 64 L262 152 C272 204 240 238 200 238 C160 238 128 204 138 152 M152 226 C106 292 100 398 124 430 L276 430 C300 398 294 292 248 226 M180 350 L178 429 M220 350 L222 429 M280 428 C352 428 378 350 344 312 C332 298 314 306 320 322 M193 190 L207 190 L200 198 L193 190 M200 198 C198 212 186 212 180 206 M200 198 C202 212 214 212 220 206 M158 190 L104 180 M158 198 L106 204 M242 190 L296 180 M242 198 L294 204'),
    ...pen(BLACK, 'M172 160 L172 172 M228 160 L228 172', 12),
  ],
  flower: () => [
    ...paint('brush', 'green', 'M202 200 C206 250 194 300 200 352', 18),
    ...paint('brush', 'green', 'M200 322 C230 318 268 290 290 252 M198 336 C168 330 136 308 118 274', 34),
    ...Array.from({ length: 7 }, (_, i) => petal((i / 7) * TURN - 1.3)).flat(),
    ...fill('crayon', 'orange', [172, 228, 7], ...oval(200, 150, 30, 30), 12),
    ...fill('marker', 'red', [138, 262, 8], () => 362, () => 380, 20),
    ...fill('marker', 'red', [154, 248, 8], () => 392, (x) => (x < 160 ? 420 : 446), 20),
  ],
  house: () => [
    ...fill('crayon', 'orange', [292, 354, 8], ...oval(322, 84, 34, 34), 12),
    ...fill('crayon', 'green', [14, 386, 9], (x) => 398 - 8 * Math.sin(x / 40), () => 454, 13),
    ...fill('marker', 'red', [84, 316, 9], (x) => 132 + Math.abs(x - 200) * 0.86, () => 232, 18),
    ...fill('marker', 'pink', [104, 298, 8], () => 254, (x) => (x > 160 && x < 242 ? 294 : 382), 18),
    ...fill('marker', 'blue', [184, 218, 8], () => 316, () => 382, 16),
    ...graphite('M94 240 L94 392 L308 392 L308 240 M60 244 L200 110 L340 244 L60 244 M174 392 L174 306 L228 306 L228 392 M116 270 L152 270 L152 308 L116 308 L116 270 M134 270 L134 308 M116 289 L152 289 M250 270 L286 270 L286 308 L250 308 L250 270 M268 270 L268 308 M250 289 L286 289 M256 160 L256 116 L282 116 L282 184 M268 104 C256 90 282 82 270 66 C260 54 280 48 276 34', 4.6),
  ],
  fish: () => [
    ...paint('brush', 'blue', 'M86 232 C130 170 220 160 276 222 M76 252 C130 206 220 200 290 246 M80 274 C140 252 220 252 288 266 M96 298 C140 296 220 306 270 284', 40),
    ...paint('brush', 'orange', 'M286 248 C316 232 336 204 350 178 M288 262 C318 276 338 300 350 332 M288 254 L330 254', 34),
    ...paint('brush', 'orange', 'M170 178 C186 150 214 142 238 146 M176 312 C186 332 206 340 222 338', 26),
    ...pen(BLACK, 'M66 254 C104 160 226 150 292 246 C232 344 106 342 66 254 M292 246 C326 226 344 196 358 160 C370 220 370 292 358 346 C342 306 322 276 292 246 M150 196 C172 226 172 280 150 310 M190 226 C200 236 200 248 190 258 M216 214 C226 224 226 236 216 246 M216 258 C226 268 226 280 216 290 M72 268 C84 274 94 272 102 264'),
    ...pen(BLACK, 'M112 230 L112 236', 13),
    ...graphite('M52 200 A9 9 0 1 1 51.9 200 M36 158 A13 13 0 1 1 35.9 158 M58 104 A17 17 0 1 1 57.9 104', 3.4),
  ],
};

/** The fish in pen, which can also be drawn with mixed ink. */
export const penFish = () => [
  ...hatch(BLUE, [84, 282, 9], ...oval(180, 252, 112, 74), 2.6, 10),
  ...pen(BLUE, 'M66 254 C104 160 226 150 292 246 C232 344 106 342 66 254 M150 196 C172 226 172 280 150 310 M190 226 C200 236 200 248 190 258 M216 214 C226 224 226 236 216 246 M216 258 C226 268 226 280 216 290', 4.4),
  ...pen(RED, 'M292 246 C326 226 344 196 358 160 C370 220 370 292 358 346 C342 306 322 276 292 246 M310 248 L350 200 M312 250 L356 252 M310 256 L350 306 M150 178 C164 142 210 132 246 160 M170 172 L176 150 M194 172 L202 146 M218 176 L228 154 M166 322 C176 348 206 356 226 334', 4.2),
  ...pen(BLACK, 'M72 268 C84 274 94 272 102 264 M52 200 A9 9 0 1 1 51.9 200 M36 158 A13 13 0 1 1 35.9 158 M58 104 A17 17 0 1 1 57.9 104', 3.6),
  ...pen(BLACK, 'M112 230 L112 236', 13),
];

/** What waits on the dark sheet for the UV lamp, 760 units wide. */
export function drawNight(ctx) {
  const lines = 'M176 250 C122 262 84 316 98 372 C112 428 178 452 226 424 C180 420 146 386 146 340 C146 304 156 272 176 250 M300 120 L310 150 L342 150 L316 170 L326 200 L300 182 L274 200 L284 170 L258 150 L290 150 L300 120 M470 92 L476 112 L496 112 L480 124 L486 144 L470 132 L454 144 L460 124 L444 112 L464 112 L470 92 M120 130 L120 158 M106 144 L134 144 M620 150 L620 182 M604 166 L636 166 M540 210 L540 228 M531 219 L549 219 M430 470 L430 360 L466 300 L480 330 L540 330 L554 300 L590 360 L590 470 L430 470 M480 390 L480 402 M540 390 L540 402 M500 420 L510 428 L520 420 M590 460 C650 460 676 410 652 376 M470 424 L420 416 M470 434 L422 442 M550 424 L600 416 M550 434 L598 442';
  drawStrokes(ctx, pen(GLOW, lines, 5));
}

const END = '126 290';
const CURL = `M22 92 C46 34 92 40 78 100 C66 152 20 146 40 112 C64 76 104 126 86 184 C72 232 84 290 ${END}`;

/** Fades a colour out downwards, as smudged ink does. */
function smear(ctx, x, top, length, stops) {
  const gradient = ctx.createLinearGradient(0, top, 0, top + length);
  for (const [offset, opacity] of stops) gradient.addColorStop(offset, `rgb(23 34 230 / ${opacity})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(x, top, 1.4, length);
}

/** What each kind of tool leaves behind, 300 units wide. The lines end at the tip of the pen in the picture. */
export const MARKS = {
  pens(ctx) {
    [GREEN, BLUE, BLACK].forEach((color, i) => {
      const y = 230 + i * 20;
      drawStrokes(ctx, pen(color, `M18 ${y} C40 ${y - 28} 58 ${y + 28} 80 ${y} S112 ${y - 8} 124 ${y}`, 4.4));
    });
    drawStrokes(ctx, pen(RED, `M18 290 C40 262 58 318 80 290 S112 282 ${END}`, 4.4));
  },
  speed(ctx) {
    const [points] = pointsAlong(CURL, 2);
    for (let i = 1; i < points.length; i++) {
      const slowness = 0.5 + 0.5 * Math.cos((i / points.length) * 9.4);
      drawPiece(ctx, BLACK, points[i - 1], points[i], 1.4 + 9 * slowness ** 1.6);
    }
  },
  wet(ctx) {
    drawStrokes(ctx, pen(BLUE, 'M20 214 C44 206 92 222 128 212', 6));
    for (let x = 34; x < 62; x++) {
      const length = 74 * (1 - ((x - 48) / 14) ** 2);
      smear(ctx, x, 212, length + 2, [[0, 0.72], [1, 0]]);
    }
    for (let x = 78; x < 122; x++) {
      const length = 40 * (1 - ((x - 100) / 22) ** 4) ** 0.7;
      smear(ctx, x, 213, length + 3, [[0, 0.66], [0.7, 0.4], [1, 0]]);
    }
    drawStrokes(ctx, pen('rgb(255 255 255 / 0.75)', 'M24 211.5 C46 204 92 219.5 124 210', 1.4));
    drawStrokes(ctx, pen(BLUE, `M20 290 C50 280 90 300 ${END}`, 6));
    drawStrokes(ctx, pen('rgb(255 255 255 / 0.8)', 'M24 287.5 C50 278 90 297.5 122 288', 1.4));
  },
  pencil(ctx) {
    drawStrokes(ctx, [
      ...fill('pencil', 'black', [30, 176, 7], () => 96, () => 190, 14).map((stroke) => ({ ...stroke, speed: 9 })),
      ...graphite(`M18 248 C40 220 58 276 80 248 S112 240 124 248 M18 290 C40 262 58 318 80 290 S112 282 ${END}`, 4),
    ]);
  },
  brush(ctx) {
    drawStrokes(ctx, paint('brush', 'blue', 'M24 120 C70 84 130 100 118 150 C104 200 34 176 30 214', 36));
    drawStrokes(ctx, paint('brush', 'blue', `M20 296 C50 262 90 312 ${END}`, 15));
  },
  marker(ctx) {
    drawStrokes(ctx, pen(BLACK, 'M26 118 C60 90 88 150 122 118 S170 104 186 118'));
    drawStrokes(ctx, fill('marker', 'pink', [30, 176, 18], () => 92, () => 200, 26));
    drawStrokes(ctx, paint('marker', 'pink', `M24 284 C56 266 92 300 ${END}`, 22));
  },
  crayon(ctx) {
    drawStrokes(ctx, fill('crayon', 'orange', [26, 176, 13], () => 92, () => 204, 17));
    drawStrokes(ctx, paint('crayon', 'orange', `M20 286 C50 262 90 308 ${END}`, 17));
  },
  /** What the ruler and the compass lead is exact, and only the rest has a hand's wobble. 1000 units wide. */
  bicycle(ctx) {
    const line = ([x0, y0], [x1, y1]) => Array.from({ length: 41 }, (_, i) => [x0 + ((x1 - x0) * i) / 40, y0 + ((y1 - y0) * i) / 40]);
    const circle = ([x, y], radius) => Array.from({ length: 121 }, (_, i) => [x + Math.cos((i / 60) * Math.PI) * radius, y + Math.sin((i / 60) * Math.PI) * radius]);
    const [rear, front, pedals, seat, head] = [[290, 385], [710, 385], [465, 385], [420, 200], [645, 200]];
    const black = (points, width) => ({ color: BLACK, points, width });
    const frame = (from, to) => ({ kind: 'marker', color: PALETTE.red, points: line(from, to), width: 15 });
    for (const wheel of [rear, front]) {
      const spokes = Array.from({ length: 12 }, (_, i) => [wheel[0] + Math.cos((i / 6) * Math.PI) * 134, wheel[1] + Math.sin((i / 6) * Math.PI) * 134]);
      drawStrokes(ctx, [...spokes.map((end) => black(line(wheel, end), 1.6)), black(circle(wheel, 150), 8), black(circle(wheel, 134), 2.5)]);
    }
    drawStrokes(ctx, [
      ...[[rear, pedals], [rear, seat], [pedals, seat], [seat, head], [pedals, head], [head, front]].map(([from, to]) => frame(from, to)),
      black(circle(pedals, 34), 4),
      ...[rear, front].map((hub) => black(circle(hub, 9), 6)),
      black(line([110, 540], [890, 540]), 4.5),
      ...pen(BLACK, 'M465 385 L492 448 M474 450 L512 446 M420 200 L408 164', 6),
      ...pen(BLACK, 'M368 160 C392 150 430 154 456 166 M645 200 L632 146 C640 128 672 128 694 138 C712 148 706 172 688 172', 10),
    ]);
  },
  eraser(ctx) {
    drawStrokes(ctx, hatch(BLACK, [14, 206, 7], () => 112, () => 304, 2.6, 26));
    const [points] = pointsAlong('M24 150 C70 120 120 140 96 186 C76 224 40 220 60 256 C74 282 104 288 140 284', 2);
    // Several passes, so the edge of the rubbed path is soft.
    for (const [width, pressure] of [[30, 0.12], [24, 0.2], [18, 0.5]]) {
      for (let i = 1; i < points.length; i++) drawPiece(ctx, BLACK, points[i - 1], points[i], width, pressure);
    }
  },
};
