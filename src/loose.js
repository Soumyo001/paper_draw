import * as THREE from 'three';
import gsap from 'gsap';
import { paintMark } from './brush.js';
import { say } from './message.js';
import { pointToUv, RESOLUTION, SHEET, uvToPoint } from './paper.js';
import { largestPrint, printPhoto, USUAL_SIZE } from './print.js';
import { boundsOf, cutInk, cutOut, outlineOf, scrapInk, scrapNamed } from './scrap.js';

const UNIT = SHEET.width / RESOLUTION.width;
/** It lies on the paper, and is lifted a little while it's dragged. */
const HEIGHT = { lying: 0.035, held: 0.16 };
/** The line that the scissors follow has room for this many points. */
const MAX_POINTS = 4000;

/** Keeps the middle of a piece on the sheet. */
const onSheet = (value, length) => THREE.MathUtils.clamp(value, -length / 2, length / 2);
const clamp = (value) => Math.min(Math.max(value, 0), 1);
const toPixels = ({ x, y }) => [x * RESOLUTION.width, (1 - y) * RESOLUTION.height];
const toUv = ([x, y]) => new THREE.Vector2(clamp(x / RESOLUTION.width), clamp(1 - y / RESOLUTION.height));

/**
 * The piece of paper that was cut out last, or a photo. It lies on top of whichever sheet is shown, where it can
 * be dragged and turned, until it's glued down. Dispatches `change` when there is one, or none anymore.
 */
export class LoosePiece extends EventTarget {
  #layers;
  #history;
  #paper;
  /**
   * `{ name, x, z, angle, cut }`, with the angle in degrees and the stroke that made the hole. A photo
   * has no `cut`, but the `photo` itself and its `size` in centimetres, to print it again.
   */
  #piece = null;
  #mesh = null;
  #grip = null;
  /** What was loose before a stroke glued it down, or after a stroke cut it out, to undo and redo that. */
  #glued = new WeakMap();
  #cuts = new WeakMap();
  #line;
  #lastPose = '';

  group = new THREE.Group();

  constructor(layers, history, paper) {
    super();
    this.#layers = layers;
    this.#history = history;
    this.#paper = paper;
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3));
    this.#line = new THREE.Line(points, new THREE.LineBasicMaterial({ color: 0xc8102e }));
    this.#line.frustumCulled = false;
    this.#line.visible = false;
    this.group.add(this.#line);

    history.addEventListener('undo', ({ stroke }) => {
      if (this.#piece?.cut === stroke) this.#set(null);
      else if (this.#glued.has(stroke) && !this.#piece) this.#set(this.#glued.get(stroke));
    });
    history.addEventListener('redo', ({ stroke }) => {
      if (this.#cuts.has(stroke)) this.#set(this.#cuts.get(stroke));
      else if (this.#glued.has(stroke) && this.#glued.get(stroke).name === this.#piece?.name) this.#set(null);
    });
  }

  get exists() {
    return this.#piece !== null;
  }

  get angle() {
    return this.#piece.angle;
  }

  /** Shows where the scissors have been, as UVs. */
  showCut(path) {
    const { position } = this.#line.geometry.attributes;
    path.slice(-MAX_POINTS).forEach((uv, i) => {
      const { x, z } = uvToPoint(uv);
      position.setXYZ(i, x, 0.015, z);
    });
    position.needsUpdate = true;
    this.#line.geometry.setDrawRange(0, Math.min(path.length, MAX_POINTS));
    this.#line.visible = path.length > 0;
  }

  /** Cuts out what a path of UVs goes around. Returns whether there was anything to hold. */
  async cut(path) {
    const layer = this.#layers.active;
    const outline = path.length > 2 && outlineOf(path.map(toPixels));
    if (!outline) {
      this.showCut([]);
      return false;
    }
    const { canvas, secret, strokes } = layer;
    const { length } = strokes;
    const { width, height } = RESOLUTION;
    const name = await cutOut(
      outline,
      (ctx) => this.#paper.drawPage(ctx, { canvas }, width, height),
      secret && ((ctx) => ctx.drawImage(secret.canvas, 0, 0)),
    );
    this.showCut([]);
    // Someone may have been quicker than the picture.
    if (layer.strokes !== strokes || strokes.length !== length || this.#layers.active !== layer) return false;

    // There is only one pair of hands: what is still loose stays where it lies.
    this.glue();
    const cut = this.#paint(layer, cutInk(outline), boundsOf(outline));
    layer.wet = layer.wet.filter(({ mark }) => !isInside(toPixels(mark.to), outline));
    const { left, top, width: wide, height: high } = boundsOf(outline);
    const { x, z } = uvToPoint({ x: (left + wide / 2) / width, y: 1 - (top + high / 2) / height });
    const piece = { name, x, z, angle: 0, cut };
    this.#cuts.set(cut, piece);
    this.#set(piece);
    return true;
  }

  /** Lays a photo on the paper, as a print. What is still loose stays where it lies. */
  async layPhoto(photo, { x, z, angle }) {
    const size = Math.min(USUAL_SIZE, largestPrint(photo));
    const name = await printPhoto(photo, size);
    this.glue();
    this.#set({ name, x: onSheet(x, SHEET.width), z: onSheet(z, SHEET.height), angle, cut: null, photo, size });
  }

  /** The size of a photo, and how large it can be, in centimetres. Null for other pieces. */
  get size() {
    const { photo, size } = this.#piece;
    return photo ? { now: size, largest: largestPrint(photo) } : null;
  }

  /** Shows a photo in another size, until `print` makes it so. */
  resize(size) {
    this.#mesh.scale.setScalar(size / this.#piece.size);
  }

  async print(size) {
    const piece = this.#piece;
    const name = await printPhoto(piece.photo, size);
    // It may have been glued down in the meantime.
    if (this.#piece === piece) this.#set({ ...piece, name, size });
  }

  /** Paints a stroke of a single mark that covers an area in pixels, and remembers it. */
  #paint(layer, tool, { left, top, width, height }) {
    const mark = { from: toUv([left, top]), to: toUv([left + width, top + height]), speed: 1, seconds: 0.5 };
    const stroke = { tool, marks: [] };
    layer.strokes.push(stroke);
    this.#history.beginStroke(layer, stroke);
    this.#history.beforeMark(mark);
    stroke.marks.push(mark);
    paintMark(layer, tool, mark);
    this.#history.endStroke();
    this.#layers.markPainted(mark);
    return stroke;
  }

  /** What gluing it down here would paint, and where. */
  #place() {
    const { name, x, z, angle } = this.#piece;
    const { width, height } = scrapNamed(name);
    const [middleX, middleY] = toPixels(pointToUv({ x, z })).map(Math.round);
    const turn = (angle * Math.PI) / 180;
    const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
    const [wide, high] = [width * cos + height * sin, width * sin + height * cos];
    return {
      ink: scrapInk({ name, x: middleX, y: middleY, angle: Math.round(((angle + 360) % 360) * 10) }),
      area: { left: middleX - wide / 2, top: middleY - high / 2, width: wide, height: high },
    };
  }

  /** Glues it onto the active layer. With `keep`, it's a copy, and the piece stays loose. */
  glue({ keep = false } = {}) {
    if (!this.#piece) return false;
    const layer = this.#layers.active;
    const { ink, area } = this.#place();
    if (scrapNamed(this.#piece.name).secret) this.#layers.addSecret(layer);
    const piece = { ...this.#piece };
    const stroke = this.#paint(layer, ink, area);
    if (keep) return true;
    this.#glued.set(stroke, piece);
    this.#set(null);
    return true;
  }

  /** Throws it away. Undoing the cut still gives the sheet back as it was. */
  discard() {
    this.#set(null);
  }

  turn(degrees) {
    this.#piece.angle = degrees;
    this.#pose();
    this.#remember();
  }

  #set(piece) {
    if (this.#mesh) {
      gsap.killTweensOf(this.#mesh.position);
      this.group.remove(this.#mesh);
      this.#mesh.material.map.dispose();
      this.#mesh.material.dispose();
      this.#mesh.geometry.dispose();
    }
    this.#piece = piece && { ...piece };
    this.#mesh = piece && createMesh(scrapNamed(piece.name));
    if (piece) {
      this.group.add(this.#mesh);
      this.#pose();
      this.#lift(false);
    }
    this.#remember();
    this.dispatchEvent(new Event('change'));
  }

  #pose() {
    const { x, z, angle } = this.#piece;
    Object.assign(this.#mesh.position, { x, z });
    this.#mesh.rotation.y = (-angle * Math.PI) / 180;
  }

  #lift(held) {
    gsap.to(this.#mesh.position, { y: held ? HEIGHT.held : HEIGHT.lying, duration: 0.15, overwrite: true });
  }

  /** Lets the storage save it as if it were glued down already, so it can't get lost. */
  #remember() {
    if (!this.#piece) {
      this.#layers.setLoose(null);
      return;
    }
    const { ink, area } = this.#place();
    const [from, to] = [toUv([area.left, area.top]), toUv([area.left + area.width, area.top + area.height])];
    this.#layers.setLoose({ tool: ink, marks: [{ from, to, speed: 1, seconds: 0.5 }] });
  }

  /** Whether the ray hits it. */
  isHit(raycaster) {
    return this.group.visible && this.#mesh !== null && raycaster.intersectObject(this.#mesh).length > 0;
  }

  /** The same as with the ruler and the compass; see `instruments.js`. */
  findGrip(raycaster) {
    return this.isHit(raycaster) ? this : null;
  }

  grab(raycaster, draws, point) {
    if (!this.isHit(raycaster)) return false;
    this.#grip = { x: point.x - this.#piece.x, z: point.z - this.#piece.z };
    this.#lift(true);
    return true;
  }

  drag({ x, z }) {
    // It may have been glued down under the hand.
    if (!this.#piece) return;
    this.#piece.x = onSheet(x - this.#grip.x, SHEET.width);
    this.#piece.z = onSheet(z - this.#grip.z, SHEET.height);
    this.#pose();
  }

  drop() {
    if (!this.#piece) return;
    this.#lift(false);
    this.#remember();
  }

  /** What `hints.js` should know about. */
  get things() {
    return [{ isHit: (raycaster) => this.isHit(raycaster), text: () => 'Loose piece: drag it where you want it, then click the glue stick' }];
  }

  /** Whether it has moved since the last call. */
  moved() {
    const { position, rotation } = this.#mesh ?? this.group;
    const pose = [this.#piece?.name, this.group.visible, ...position, rotation.y].join();
    const moved = pose !== this.#lastPose;
    this.#lastPose = pose;
    return moved;
  }

  /** Clicking the glue stick. */
  useGlue() {
    if (!this.glue()) say('Glue: cut something out with the scissors first, or lay down a photo.');
  }
}

/** Whether a point is inside of an outline: a line from there crosses it an odd number of times. */
function isInside([x, y], outline) {
  return outline.reduce((inside, [x0, y0], i) => {
    const [x1, y1] = outline[(i + 1) % outline.length];
    return y0 > y !== y1 > y && x < x0 + ((y - y0) / (y1 - y0)) * (x1 - x0) ? !inside : inside;
  }, false);
}

function createMesh({ width, height, outline, picture }) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x - width / 2, height / 2 - y)));
  const geometry = new THREE.ShapeGeometry(shape);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  geometry.scale(UNIT, UNIT, UNIT).rotateX(-Math.PI / 2);

  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d').drawImage(picture, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
