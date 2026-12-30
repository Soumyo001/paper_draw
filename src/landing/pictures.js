import { drawPiece, drawStrokes, GLOW, hatch, INKS, oval, pen, pointsAlong } from './ink.js';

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

/**
 * The boat for the sheet on the desk, 1000 units wide: the strokes that are there from the
 * start, the hills, and the ones that the pens still draw.
 */
export function unfinishedBoat() {
  const strokes = boat(0).map(({ color, width, points }) => ({
    color,
    width: width * 1.45,
    points: points.map(([x, y]) => [x * 1.3 + 6, y * 1.3]),
  }));
  const hills = strokes.findIndex(({ color }) => color === RED);
  return { drawn: strokes.slice(0, hills), missing: strokes.slice(hills) };
}

/** One petal of the flower, pointing in a direction. */
function petal(angle) {
  const at = (along, across) =>
    `${200 + Math.cos(angle) * along - Math.sin(angle) * across} ${150 + Math.sin(angle) * along + Math.cos(angle) * across}`;
  const outline = `M${at(28, -7)} C${at(52, -40)} ${at(100, -34)} ${at(106, 0)} C${at(100, 34)} ${at(52, 40)} ${at(28, 7)}`;
  return pen(RED, `${outline} M${at(42, 0)} L${at(84, 0)} M${at(46, -9)} L${at(76, -14)} M${at(46, 9)} L${at(76, 14)}`);
}

/** Drawings of 400 by 480 units. */
export const PICTURES = {
  cat: () => [
    ...hatch(RED, [146, 256, 9], ...oval(200, 172, 60, 62), 2.6, 8),
    ...hatch(RED, [122, 280, 9], ...oval(200, 336, 84, 92), 2.6, 8),
    ...pen(BLACK, 'M138 152 L146 64 L186 100 Q200 96 214 100 L254 64 L262 152 C272 204 240 238 200 238 C160 238 128 204 138 152 M152 226 C106 292 100 398 124 430 L276 430 C300 398 294 292 248 226 M180 350 L178 429 M220 350 L222 429 M280 428 C352 428 378 350 344 312 C332 298 314 306 320 322 M193 190 L207 190 L200 198 L193 190 M200 198 C198 212 186 212 180 206 M200 198 C202 212 214 212 220 206 M158 190 L104 180 M158 198 L106 204 M242 190 L296 180 M242 198 L294 204'),
    ...pen(BLACK, 'M172 160 L172 172 M228 160 L228 172', 12),
  ],
  flower: () => [
    ...pen(GREEN, 'M200 196 C208 250 194 300 200 354 M200 324 C236 320 276 292 292 248 C248 250 210 284 200 324 M198 338 C164 332 130 306 114 268 C156 268 188 298 198 338 M200 324 L262 276 M198 338 L144 294', 4.6),
    ...Array.from({ length: 8 }, (_, i) => petal((i / 8) * TURN)).flat(),
    ...pen(BLACK, 'M200 124 A26 26 0 1 1 199.8 124 M190 142 L192 146 M206 138 L208 142 M198 156 L200 160 M212 154 L214 158'),
    ...hatch(BLACK, [150, 254, 10], () => 388, () => 444, 2.4, 6),
    ...pen(BLACK, 'M130 356 L270 356 L270 384 L130 384 L130 356 M142 384 L156 448 L244 448 L258 384'),
  ],
  house: () => [
    ...hatch(RED, [78, 326, 10], (x) => 120 + Math.abs(x - 200) * 0.9, () => 240, 2.6, 10),
    ...pen(RED, 'M60 244 L200 108 L340 244 L60 244 M330 62 A28 28 0 1 1 329.8 62 M330 46 L330 30 M364 90 L380 90 M296 90 L280 90 M354 66 L366 54'),
    ...pen(BLACK, 'M94 246 L94 394 L308 394 L308 246 M174 394 L174 306 L228 306 L228 394 M114 270 L152 270 L152 308 L114 308 L114 270 M133 270 L133 308 M114 289 L152 289 M250 270 L288 270 L288 308 L250 308 L250 270 M269 270 L269 308 M250 289 L288 289 M256 156 L256 112 L284 112 L284 184 M268 100 C256 86 282 78 270 62 C260 50 280 44 276 30'),
    ...hatch(BLUE, [180, 224, 7], () => 312, () => 390, 2.4),
    ...hatch(GREEN, [20, 384, 9], (x) => 398 + 7 * Math.sin(x / 9), () => 424, 3, 6),
    ...pen(GREEN, 'M14 426 C100 416 180 434 260 424 S350 418 388 428'),
  ],
  fish: () => [
    ...hatch(BLUE, [84, 282, 9], ...oval(180, 252, 112, 74), 2.6, 10),
    ...pen(BLUE, 'M66 254 C104 160 226 150 292 246 C232 344 106 342 66 254 M150 196 C172 226 172 280 150 310 M190 226 C200 236 200 248 190 258 M216 214 C226 224 226 236 216 246 M216 258 C226 268 226 280 216 290', 4.4),
    ...pen(RED, 'M292 246 C326 226 344 196 358 160 C370 220 370 292 358 346 C342 306 322 276 292 246 M310 248 L350 200 M312 250 L356 252 M310 256 L350 306 M150 178 C164 142 210 132 246 160 M170 172 L176 150 M194 172 L202 146 M218 176 L228 154 M166 322 C176 348 206 356 226 334', 4.2),
    ...pen(BLACK, 'M72 268 C84 274 94 272 102 264 M52 200 A9 9 0 1 1 51.9 200 M36 158 A13 13 0 1 1 35.9 158 M58 104 A17 17 0 1 1 57.9 104', 3.6),
    ...pen(BLACK, 'M112 230 L112 236', 13),
  ],
};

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
  eraser(ctx) {
    drawStrokes(ctx, hatch(BLACK, [14, 206, 7], () => 112, () => 304, 2.6, 26));
    const [points] = pointsAlong('M24 150 C70 120 120 140 96 186 C76 224 40 220 60 256 C74 282 104 288 140 284', 2);
    // Several passes, so the edge of the rubbed path is soft.
    for (const [width, pressure] of [[30, 0.12], [24, 0.2], [18, 0.5]]) {
      for (let i = 1; i < points.length; i++) drawPiece(ctx, BLACK, points[i - 1], points[i], width, pressure);
    }
  },
};
