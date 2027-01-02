import * as THREE from 'three';
import { SHEET } from './paper.js';
import { FoldingSheet } from './plane.js';

/** The colours of wax. Links contain the names, so they have to stay. */
export const WAXES = { red: 0xa8121f, blue: 0x1f3f8f, green: 0x1d5c3a, gold: 0xb07a1c };
/** What the stamps show, as paths in a square of 24. Any letter of an alphabet is one too. */
export const STAMPS = {
  heart: 'M12 20.5C5 15.5 2.5 12 2.5 8.4A4.9 4.9 0 0 1 12 6.6a4.9 4.9 0 0 1 9.5 1.8c0 3.6-2.5 7.1-9.5 12.1z',
  star: 'M12 1.8l3 6.9 7.5.7-5.7 5 1.7 7.3L12 17.8l-6.5 3.9 1.7-7.3-5.7-5 7.5-.7z',
  leaf: 'M20.5 3C9 3 3.5 8 3.5 14c0 1.6.5 3.1 1.3 4.3C8 13.500 11.500 10.500 15.500 9 11.500 11.800 8 15.800 6.300 20.700l1.500.6.9-2.400c1 .4 2 .6 3.300.6C18 19.500 21 13 20.500 3z',
};

/** It's folded into thirds first, and then its ends meet in the middle, where the seal goes. */
const ACROSS = SHEET.height / 6;
const ALONG = SHEET.width / 4;
/** How high a layer of paper lies above the next one, and all of them together. */
const LAYER = 0.014;
export const THICKNESS = LAYER * 5;
/** The creases are this wide, so that the layers have room between them. */
const CREASE = 0.004;
const LABEL = { width: 1024, height: 717, font: '700 66px "Caveat Variable"' };

export const SEAL_RADIUS = 0.62;
/** What the stamp presses down, as a share of the seal, and what it pushes up around it. */
const STAMPED = 0.68;
const WAX_HEIGHT = { middle: 0.06, rim: 0.14 };

const { smoothstep: smooth, clamp } = THREE.MathUtils;

/** A flat sheet with corners on both sides of every crease, and nowhere else. */
function createSheet() {
  const geometry = new THREE.PlaneGeometry(SHEET.width, SHEET.height, 5, 5).rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  const lines = (crease, edge) => [-edge, -crease - CREASE, -crease + CREASE, crease - CREASE, crease + CREASE, edge];
  const [columns, rows] = [lines(ALONG, SHEET.width / 2), lines(ACROSS, SHEET.height / 2)];
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [columns[i % 6], rows[Math.floor(i / 6)]];
    position.setXYZ(i, x, 0, z);
    uv.setXY(i, x / SHEET.width + 0.5, 0.5 - z / SHEET.height);
  }
  return geometry;
}

/** How far the ends are folded over, as an angle. */
const turnOfEnds = (amount) => smooth(amount, 0.55, 1) * Math.PI;

/** Turns what lies beyond a crease around it. `height` is that of the axis. Returns the new place and height. */
function turn(place, y, crease, height, angle) {
  const side = Math.sign(place);
  const [away, above] = [Math.abs(place) - crease, y - height];
  if (away <= 0) return [place, y];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [side * (crease + away * cos - above * sin), height + away * sin + above * cos];
}

/** Where a point of the flat sheet goes: `amount` runs from 0, flat, to 1, a closed letter. */
function fold(x, z, amount, point) {
  const isTop = z < 0;
  const angle = (isTop ? smooth(amount, 0.25, 0.55) : smooth(amount, 0, 0.3)) * Math.PI;
  const [foldedZ, lifted] = turn(z, 0, ACROSS, isTop ? LAYER : LAYER / 2, angle);
  const [foldedX, y] = turn(x, lifted, ALONG, THICKNESS / 2, turnOfEnds(amount));
  return point.set(foldedX, y, foldedZ);
}

/** Writes on the back of the sheet, where it's outside once it's folded, when it may be opened. */
function drawBack(ctx, opens) {
  const { width, height, font } = LABEL;
  ctx.resetTransform();
  ctx.fillStyle = '#e9e6df';
  ctx.fillRect(0, 0, width, height);
  // The ends are seen from behind.
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  Object.assign(ctx, { font, fillStyle: '#3a3d48', textAlign: 'center', textBaseline: 'middle' });
  const date = new Date(opens * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  // Each end is a quarter of the sheet, and the seal covers its edge.
  const room = width * 0.16;
  ctx.fillText('not before', width * 0.84, height / 2, room);
  ctx.fillText(date, width * 0.16, height / 2, room);
}

/** The outline of a seal isn't quite round, as the wax runs where it wants. */
const outline = (angle) => SEAL_RADIUS * (1 + 0.035 * Math.sin(angle * 3) + 0.03 * Math.sin(angle * 5 + 1) + 0.018 * Math.sin(angle * 9 + 4));

function waxHeight(x, z) {
  const out = Math.hypot(x, z) / outline(Math.atan2(z, x));
  const surface = WAX_HEIGHT.middle + (WAX_HEIGHT.rim - WAX_HEIGHT.middle) * smooth(out, STAMPED, STAMPED + 0.1);
  return surface * Math.sqrt(Math.max(1 - Math.max((out - 0.8) / 0.2, 0) ** 2, 0));
}

/** Where it will break: a jagged line, strongest in the middle. */
const jag = (z) => 0.045 * Math.sin(z * 11) + 0.03 * Math.sin(z * 23 + 1);

/** One half of a seal. `side` is -1 for the left one and 1 for the right. */
function createHalf(side) {
  const [around, outwards] = [40, 24];
  const [position, normal, uv, index] = [[], [], [], []];
  // The first and the last column are the broken edge, which goes down to the paper.
  for (let column = -1; column <= around + 1; column++) {
    const angle = (clamp(column / around, 0, 1) - 0.5) * Math.PI;
    for (let ring = 0; ring <= outwards; ring++) {
      const direction = Math.atan2(Math.sin(angle), side * Math.cos(angle));
      const radius = (outline(direction) * ring) / outwards;
      const z = Math.sin(angle) * radius;
      const straight = side * Math.cos(angle) * radius;
      const x = straight + jag(z) * (1 - ring / outwards) * (1 - Math.abs(straight) / SEAL_RADIUS);
      const isEdge = column < 0 || column > around;
      position.push(x, isEdge ? 0 : waxHeight(x, z), z);
      const step = 0.004;
      const slope = new THREE.Vector3(waxHeight(x - step, z) - waxHeight(x + step, z), 2 * step, waxHeight(x, z - step) - waxHeight(x, z + step));
      normal.push(...(isEdge ? [-side, 0, 0] : slope.normalize().toArray()));
      uv.push(0.5 + x / SEAL_RADIUS / 2, 0.5 - z / SEAL_RADIUS / 2);
    }
  }
  const row = outwards + 1;
  for (let i = 0; i < (around + 2) * row; i++) {
    if (i % row === outwards) continue;
    const [a, b, c, d] = [i, i + 1, i + row, i + row + 1];
    index.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry.setIndex(index);
}

/** What the stamp leaves in the wax, as heights. */
function createRelief(stamp) {
  const size = 256;
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  // Soft edges catch the light from every side.
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  const path = STAMPS[stamp];
  if (path) {
    ctx.scale(4.6, 4.6);
    ctx.translate(-12, -12);
    ctx.fill(new Path2D(path));
  } else {
    Object.assign(ctx, { font: '700 104px Georgia, serif', textAlign: 'center', textBaseline: 'alphabetic' });
    const { actualBoundingBoxAscent: above, actualBoundingBoxDescent: below } = ctx.measureText(stamp);
    ctx.fillText(stamp, 0, (above - below) / 2, size * 0.5);
  }
  return new THREE.CanvasTexture(canvas);
}

/** Anything may be in a link. */
export const waxNamed = (wax) => (Object.hasOwn(WAXES, wax) ? WAXES[wax] : WAXES.red);
const stampNamed = (stamp) => (Object.hasOwn(STAMPS, stamp) ? stamp : [...stamp].length === 1 ? stamp : 'heart');

export const createWax = (wax) => new THREE.MeshStandardMaterial({ color: waxNamed(wax), roughness: 0.34 });

/** A sheet that is folded into a letter with a seal of wax, whose halves stay on the two ends when it's broken. */
export class Letter {
  object = new THREE.Group();
  #sheet;
  #wax;
  #ends;

  /** `picture` is what is drawn on it, if that is known already. */
  constructor({ opens, wax, stamp }, picture = null) {
    const back = Object.assign(document.createElement('canvas'), { width: LABEL.width, height: LABEL.height });
    const ctx = back.getContext('2d');
    drawBack(ctx, opens);
    this.#sheet = new FoldingSheet({ front: picture, back, geometry: createSheet(), fold });
    // Right after the page was loaded, the handwriting may not be there yet.
    document.fonts.load(LABEL.font).then(() => {
      drawBack(ctx, opens);
      this.#sheet.repaint();
    });
    this.#wax = createWax(wax);
    this.#wax.bumpMap = createRelief(stampNamed(stamp));
    this.#wax.bumpScale = 5;
    this.#ends = [-1, 1].map((side) => {
      const half = new THREE.Mesh(createHalf(side), this.#wax);
      half.castShadow = half.receiveShadow = true;
      // It lies on the outside of the end, which turns around the crease.
      half.position.set(side * ALONG, -THICKNESS / 2, 0);
      half.rotation.z = -side * Math.PI;
      const end = new THREE.Group().add(half);
      end.position.set(side * ALONG, THICKNESS / 2, 0);
      return { side, half, end };
    });
    this.object.add(this.#sheet.object, ...this.#ends.map(({ end }) => end));
    this.amount = 1;
  }

  get amount() {
    return this.#sheet.amount;
  }

  set amount(amount) {
    this.#sheet.amount = amount;
    for (const { side, end } of this.#ends) end.rotation.z = side * turnOfEnds(amount);
  }

  set sealed(sealed) {
    for (const { half } of this.#ends) half.visible = sealed;
  }

  /** How far the halves of the seal have moved apart. */
  set broken(distance) {
    for (const { side, half } of this.#ends) half.position.x = side * (ALONG - distance);
  }

  dispose() {
    this.object.removeFromParent();
    this.#sheet.dispose();
    for (const { half } of this.#ends) half.geometry.dispose();
    this.#wax.bumpMap.dispose();
    this.#wax.dispose();
  }
}
