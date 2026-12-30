import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';
import { RESOLUTION, SHEET } from './paper.js';
import { isPlate } from './plates.js';
import { drawHeights, heightsOf, sizeOf } from './relief.js';

const HOVER_HEIGHT = 0.35;
/** The chest they are kept in. */
export const DRAWER = { x: -3.7, z: 4.75, turn: 0.3 };
/** They grow when they come out of the drawer, which would have to be huge otherwise. */
const SMALL = 0.3;

const metal = { metalness: 0.6, roughness: 0.4 };
const LOOKS = {
  coin: { label: 'Coin', color: '#ffcf70', ...metal },
  leaf: { label: 'Leaf', color: '#8fae4a' },
  key: { label: 'Key', color: '#c79a5e', ...metal },
  lace: { label: 'Lace', color: '#fffaf0' },
  feather: { label: 'Feather', color: '#a9c4dc' },
  fern: { label: 'Fern', color: '#6fa052' },
  snowflake: { label: 'Snowflake', color: '#d8ecf7', ...metal },
  gear: { label: 'Gear', color: '#b9bec6', ...metal },
  shell: { label: 'Shell', color: '#f6c9ae' },
  stamp: { label: 'Stamp', color: '#e88b7d' },
  butterfly: { label: 'Butterfly', color: '#f0a03c' },
  wood: { label: 'Slice of wood', color: '#d9a869' },
  ammonite: { label: 'Ammonite', color: '#c9b08a' },
  sun: { label: 'Sun', color: '#ffc94d', ...metal },
  weave: { label: 'Woven mat', color: '#e0c084' },
  button: { label: 'Button', color: '#7fb0b5' },
};
const PLATE = { label: 'Your picture', color: '#cfd3d8', ...metal };

const lookOf = (name) => (isPlate(name) ? PLATE : LOOKS[name]);
export const labelOf = (name) => lookOf(name).label;

/** A coloured picture of a thing, for a button. */
export function drawThing(name, pixels) {
  const heights = drawHeights(name, pixels);
  const canvas = Object.assign(document.createElement('canvas'), { width: pixels, height: pixels });
  const ctx = canvas.getContext('2d');
  // High parts are brighter, as they get polished. The low ones shouldn't be black, though.
  ctx.fillStyle = lookOf(name).color;
  ctx.fillRect(0, 0, pixels, pixels);
  ctx.globalAlpha = 0.7;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(heights, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(heights, 0, 0);
  return canvas;
}

/** A thing as an object that lies flat, with its details in this many pixels. */
export function createMesh(name, pixels) {
  const heights = new THREE.CanvasTexture(pixels ? drawHeights(name, pixels) : heightsOf(name));
  heights.anisotropy = 8;
  const { color, metalness = 0, roughness = 0.8 } = lookOf(name);
  const size = sizeOf(name);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      map: heights,
      bumpMap: heights,
      bumpScale: 6,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    }),
  );
}

/** Something flat that can be slipped under the paper. It is held like a tool. */
export class Thing {
  home = new THREE.Vector3(DRAWER.x, DESK_Y + 0.3, DRAWER.z);
  /** What lies under the paper, as `{ name, x, y }` with the pixel of the drawing above its middle, or null. */
  under = null;

  constructor(name) {
    this.name = name;
    this.label = labelOf(name);
    this.mesh = createMesh(name);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.place(this.home);
  }

  pickUp() {
    this.under = null;
    this.place(this.home);
    this.mesh.visible = true;
    gsap.to(this.mesh.position, { y: 1.3, duration: 0.3, ease: 'power2.out' });
    gsap.to(this.mesh.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: 'power2.out' });
  }

  putBack() {
    const { x, y, z } = this.home;
    gsap.to(this.mesh.scale, { x: SMALL, y: SMALL, z: SMALL, duration: 0.4, ease: 'power2.in', overwrite: true });
    gsap.to(this.mesh.position, {
      x,
      y,
      z,
      duration: 0.4,
      ease: 'power2.inOut',
      overwrite: true,
      onComplete: () => (this.mesh.visible = false),
    });
  }

  /** Follows the pointer above the paper. */
  hover({ x, y, z }) {
    this.#stop();
    this.mesh.position.set(x, y + HOVER_HEIGHT, z);
    this.mesh.scale.setScalar(1);
  }

  /** Slips under the paper at a UV coordinate. */
  slipUnder({ x, y }) {
    this.under = { name: this.name, x: Math.round(x * RESOLUTION.width), y: Math.round((1 - y) * RESOLUTION.height) };
    this.place(this.home);
  }

  /** Whether it lies under a UV coordinate of the paper. */
  isUnder({ x, y }) {
    if (!this.under) return false;
    const radius = (sizeOf(this.name) / SHEET.width / 2) * RESOLUTION.width;
    return Math.hypot(x * RESOLUTION.width - this.under.x, (1 - y) * RESOLUTION.height - this.under.y) < radius;
  }

  /** Puts it back into the drawer at once, where it can't be seen. */
  place(position) {
    this.#stop();
    this.mesh.position.copy(position);
    this.mesh.scale.setScalar(SMALL);
    this.mesh.visible = false;
  }

  #stop() {
    gsap.killTweensOf([this.mesh.position, this.mesh.scale]);
  }
}
