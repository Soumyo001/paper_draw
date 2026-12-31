/*
 * Pieces that were cut out of a sheet. Gluing one down is a stroke like any other, but what is on
 * it can't be drawn again from strokes, so it's kept as a picture: all of the paper, with the ink.
 * Secret ink has a picture of its own, on black.
 */

/** The most that a drawing from a stranger may use. */
export const MAX_SCRAPS = 60;
export const MAX_CORNERS = 400;
const QUALITY = 0.92;
/** Outlines are drawn again with straight lines, which stray no further than this, in pixels. */
const TOLERANCE = 1;
/** Smaller pieces than this, in square pixels, can't be held. */
const MIN_AREA = 900;

/** All pieces that were seen since the page was opened, by name. */
const known = new Map();
export const scrapNamed = (name) => known.get(name);

/*
 * What strokes are recorded as: `cut:x,y;x,y;…` with the corners of the hole, and
 * `scrap:name,x,y,angle` with the middle of the piece, in pixels, and tenths of a degree.
 */
export const cutInk = (outline) => `cut:${outline.map((corner) => corner.join()).join(';')}`;
export const scrapInk = ({ name, x, y, angle }) => `scrap:${name},${x},${y},${angle}`;
export const isCut = (ink) => ink.startsWith('cut:');
export const isScrap = (ink) => ink.startsWith('scrap:');
export const cornersOf = (ink) => ink.slice(4).split(';').map((corner) => corner.split(',').map(Number));
export function placeOf(ink) {
  const [name, x, y, angle] = ink.slice(6).split(',');
  return { name, x: Number(x), y: Number(y), angle: Number(angle) };
}

/** The names of the pieces that strokes have glued down. */
export const scrapsIn = (strokes) => [...new Set(strokes.filter(({ tool }) => isScrap(tool)).map(({ tool }) => placeOf(tool).name))];

/** Whether painting with an ink needs a surface for secret ink. */
export const usesSecret = (ink) => ink === 'secret' || (isScrap(ink) && scrapNamed(placeOf(ink).name).secret !== null);

/** The size of a JPEG, without decoding it: a stranger's could take up endless memory. */
export function sizeOfJpeg(bytes) {
  let i = 2;
  while (i + 9 < bytes.length && bytes[i] === 0xff) {
    const word = (at) => (bytes[at] << 8) | bytes[at + 1];
    if (bytes[i + 1] >= 0xc0 && bytes[i + 1] <= 0xc2) return { width: word(i + 7), height: word(i + 5) };
    i += 2 + word(i + 2);
  }
  throw new Error('Not a picture');
}

async function decode(bytes, { width, height }) {
  const size = sizeOfJpeg(bytes);
  if (size.width !== width || size.height !== height) throw new Error('Wrong size');
  return createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
}

/** Makes a piece known by a name that it already has. It must be, before it's painted. */
export async function rememberScrap({ name, width, height, outline, image, secret }) {
  if (known.has(name)) return;
  const [picture, hidden] = await Promise.all([image, secret].map((bytes) => bytes && decode(bytes, { width, height })));
  known.set(name, { width, height, outline, image, secret, picture, hidden });
}

/** Makes a piece known, and returns its name. That follows from what is on it, so it can't replace another one. */
export async function addScrap({ width, height, outline, image, secret }) {
  const parts = [new Uint16Array([width, height, ...outline.flat()]), image, secret ?? new Uint8Array()];
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await new Blob(parts).arrayBuffer()));
  const name = Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
  await rememberScrap({ name, width, height, outline, image, secret });
  return name;
}

function areaOf(corners) {
  const twice = corners.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = corners[(i + 1) % corners.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(twice / 2);
}

/** Leaves out points that a straight line would pass anyway. */
function straighten(points) {
  const [first, last] = [points[0], points.at(-1)];
  const [dx, dy] = [last[0] - first[0], last[1] - first[1]];
  const length = dx * dx + dy * dy || 1;
  let [farthest, distance] = [0, TOLERANCE];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = [points[i][0] - first[0], points[i][1] - first[1]];
    const t = Math.min(Math.max((x * dx + y * dy) / length, 0), 1);
    const away = Math.hypot(x - dx * t, y - dy * t);
    if (away > distance) [farthest, distance] = [i, away];
  }
  if (farthest === 0) return [first, last];
  return [...straighten(points.slice(0, farthest + 1)).slice(0, -1), ...straighten(points.slice(farthest))];
}

/** The outline of what a pair of scissors went around, in whole pixels. Null if that's next to nothing. */
export function outlineOf(path) {
  const all = straighten(path.map(([x, y]) => [Math.round(x), Math.round(y)]));
  const every = Math.ceil(all.length / MAX_CORNERS);
  const corners = all.filter((_, i) => i % every === 0);
  return corners.length > 2 && areaOf(corners) >= MIN_AREA ? corners : null;
}

/** The part of a drawing that a mark covers, as pixels: left, top, width and height. The size is even, so its middle is a pixel. */
export function boundsOf(outline) {
  const [xs, ys] = [0, 1].map((axis) => outline.map((corner) => corner[axis]));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const even = (length) => Math.max(Math.ceil(length / 2) * 2, 2);
  return { left, top, width: even(Math.max(...xs) - left), height: even(Math.max(...ys) - top) };
}

/** Cuts a piece out of the pictures of a sheet and of its secret ink, if any. Returns its name. */
export async function cutOut(outline, sheet, secret) {
  const { left, top, width, height } = boundsOf(outline);
  const picture = async (paint) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.translate(-left, -top);
    paint(ctx);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    return new Uint8Array(await blob.arrayBuffer());
  };
  return addScrap({
    width,
    height,
    outline: outline.map(([x, y]) => [x - left, y - top]),
    image: await picture(sheet),
    secret: secret && (await picture(secret)),
  });
}

function trace(ctx, corners) {
  ctx.beginPath();
  for (const [x, y] of corners) ctx.lineTo(x, y);
  ctx.closePath();
}

export function paintCut({ ctx }, ink) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  trace(ctx, cornersOf(ink));
  ctx.fill();
  ctx.restore();
}

/** Glues a piece onto a layer, with the secret ink on it, and over whatever was there. */
export function paintScrap({ ctx, secret }, ink) {
  const { name, x, y, angle } = placeOf(ink);
  const { width, height, outline, picture, hidden } = scrapNamed(name);
  const lay = (target, paint) => {
    target.save();
    target.translate(x, y);
    target.rotate((angle / 1800) * Math.PI);
    target.translate(-width / 2, -height / 2);
    paint();
    target.restore();
  };

  lay(ctx, () => {
    // Paper is thick enough to have a faint shadow at its edge.
    trace(ctx, outline);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgb(60 42 24 / 0.07)';
    for (const thickness of [10, 7, 4]) {
      ctx.lineWidth = thickness;
      ctx.stroke();
    }
    ctx.save();
    ctx.clip();
    ctx.drawImage(picture, 0, 0);
    ctx.restore();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgb(60 42 24 / 0.22)';
    ctx.stroke();
  });
  if (!secret) return;
  lay(secret.ctx, () => {
    trace(secret.ctx, outline);
    secret.ctx.clip();
    if (hidden) secret.ctx.drawImage(hidden, 0, 0);
    else secret.ctx.clearRect(0, 0, width, height);
  });
}
