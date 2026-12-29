import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';
import { SHEET } from './paper.js';

const BIN = { bottom: 0.46, top: 0.62, height: 0.95 };
const BIN_POSITION = new THREE.Vector3(-6.35, DESK_Y, 2.2);
/** Every sheet in the bin keeps its layer in memory, so the oldest ones are given up. */
const CAPACITY = 8;
const BALL_RADIUS = 0.36;
const FOLDS = { columns: 44, rows: 31 };
const PICTURE = { width: 1024, height: 717 };

function createBin() {
  const { bottom, top, height } = BIN;
  const wall = 0.03;
  const outline = [
    [0, 0],
    [bottom, 0],
    [top, height],
    [top + 0.03, height + 0.02],
    [top, height + 0.04],
    [top - wall, height],
    [bottom - wall, wall],
    [0, wall],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const material = new THREE.MeshStandardMaterial({ color: 0x2d2d2d, roughness: 0.5, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(outline, 48), material);
  mesh.position.copy(BIN_POSITION);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A smooth random function of two coordinates, between about -1 and 1. */
function createNoise(frequency) {
  const waves = Array.from({ length: 4 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const scale = frequency * (0.6 + Math.random() * 0.8);
    return [Math.cos(angle) * scale, Math.sin(angle) * scale, Math.random() * Math.PI * 2];
  });
  return (x, y) => waves.reduce((sum, [a, b, c]) => sum + Math.sin(x * a + y * b + c), 0) / 2;
}

/** A sheet of paper that can be anything from flat, 0, to crumpled into a ball, 1. */
class CrumpledSheet {
  #flat;
  #ball;
  #ridges;
  #texture;
  #crumple = 0;

  constructor(picture) {
    const geometry = new THREE.PlaneGeometry(SHEET.width, SHEET.height, FOLDS.columns, FOLDS.rows);
    geometry.rotateX(-Math.PI / 2);
    this.#flat = geometry.attributes.position.clone();
    this.#ball = new Float32Array(this.#flat.array.length);
    this.#ridges = new Float32Array(this.#flat.count);

    const wander = [createNoise(1.1), createNoise(1.1), createNoise(1.1)];
    const ridge = createNoise(2.2);
    const point = new THREE.Vector3();
    for (let i = 0; i < this.#flat.count; i++) {
      const x = this.#flat.getX(i);
      const z = this.#flat.getZ(i);
      // The sheet wanders through a small ball, which folds it over itself many times.
      point.set(...wander.map((noise) => noise(x, z)));
      point.multiplyScalar(BALL_RADIUS / Math.max(point.length(), 0.8)).toArray(this.#ball, i * 3);
      this.#ridges[i] = Math.abs(ridge(x, z));
    }

    this.#texture = new THREE.CanvasTexture(picture);
    this.#texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshStandardMaterial({
      map: this.#texture,
      roughness: 0.95,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // Its size changes all the time, and it is always in view anyway.
    this.mesh.frustumCulled = false;
  }

  get crumple() {
    return this.#crumple;
  }

  set crumple(amount) {
    this.#crumple = amount;
    const { position } = this.mesh.geometry.attributes;
    const height = Math.sin(Math.min(amount * 1.4, 1) * Math.PI) * 0.7;
    for (let i = 0; i < position.count; i++) {
      const x = THREE.MathUtils.lerp(this.#flat.getX(i), this.#ball[i * 3], amount);
      const y = this.#ball[i * 3 + 1] * amount + this.#ridges[i] * height;
      const z = THREE.MathUtils.lerp(this.#flat.getZ(i), this.#ball[i * 3 + 2], amount);
      position.setXYZ(i, x, y, z);
    }
    position.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.#texture.dispose();
  }
}

/**
 * The waste bin. Deleted layers are crumpled up and thrown in, and can be taken out again.
 * Dispatches `change` when its contents change.
 */
export class Bin extends EventTarget {
  #layers;
  #paper;
  #bin = createBin();
  /** `{ layer, index, sheet }` from oldest to newest. */
  #contents = [];
  #moving = new Set();
  #reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  group = new THREE.Group().add(this.#bin);

  constructor(layers, paper) {
    super();
    this.#layers = layers;
    this.#paper = paper;
    layers.addEventListener('remove', ({ layer, index }) => this.#throwAway(layer, index));
  }

  /** The layer that `takeOut` would bring back, if any. */
  get newest() {
    return this.#contents.at(-1)?.layer ?? null;
  }

  /** Whether sheets are in motion. */
  get busy() {
    return this.#moving.size > 0;
  }

  /** Takes a sheet out if the ray hits the bin. Returns whether it was hit. */
  handleClick(raycaster) {
    if (raycaster.intersectObject(this.group).length === 0) return false;
    this.takeOut();
    return true;
  }

  /** Unfolds the sheet that was thrown away last and puts its layer back in its place. */
  takeOut() {
    const item = this.#contents.pop();
    if (!item) return;
    this.dispatchEvent(new Event('change'));

    const { layer, index, sheet } = item;
    const finish = () => {
      sheet.dispose();
      this.#layers.restore(layer, index);
    };
    const { position, rotation } = sheet.mesh;
    this.#animate(sheet, finish, (timeline) =>
      timeline
        .to(position, { x: 0, z: 0, duration: 0.6, ease: 'power1.inOut' }, 0)
        .to(position, { y: 2.6, duration: 0.3, ease: 'power2.out' }, 0)
        .to(position, { y: 0.6, duration: 0.3, ease: 'power1.in' }, 0.3)
        .to(rotation, { x: 0, y: 0, z: 0, duration: 0.6 }, 0)
        .to(sheet, { crumple: 0, duration: 0.7, ease: 'power2.inOut' }, 0.5)
        .to(position, { y: 0.02, duration: 0.6, ease: 'power2.inOut' }, 0.6),
    );
  }

  #throwAway(layer, index) {
    const picture = Object.assign(document.createElement('canvas'), PICTURE);
    this.#paper.drawPage(picture.getContext('2d'), layer, picture.width, picture.height);
    const sheet = new CrumpledSheet(picture);
    this.group.add(sheet.mesh);

    if (this.#contents.length === CAPACITY) this.#contents.shift().sheet.dispose();
    this.#contents.push({ layer, index, sheet });
    this.dispatchEvent(new Event('change'));

    const { position, rotation } = sheet.mesh;
    const rest = this.#restingPlace(this.#contents.length - 1);
    const settle = () => {
      sheet.crumple = 1;
      position.copy(rest);
    };
    position.y = 0.02;
    this.#animate(sheet, settle, (timeline) =>
      timeline
        .to(sheet, { crumple: 1, duration: 0.75, ease: 'power2.inOut' }, 0)
        .to(position, { y: 1, duration: 0.6, ease: 'power2.inOut' }, 0.1)
        .to(position, { x: rest.x, z: rest.z, duration: 0.6, ease: 'none' }, 0.75)
        .to(position, { y: 2.8, duration: 0.26, ease: 'power2.out' }, 0.75)
        .to(position, { y: rest.y, duration: 0.34, ease: 'power2.in' }, 1.01)
        .to(rotation, { x: 5, z: 7, duration: 0.6, ease: 'none' }, 0.75),
    );
  }

  #restingPlace(position) {
    const angle = position * 2.4;
    const radius = position === 0 ? 0 : 0.2;
    return BIN_POSITION.clone().add({
      x: Math.cos(angle) * radius,
      y: 0.74 + position * 0.13,
      z: Math.sin(angle) * radius,
    });
  }

  /** Plays a movement, replacing the one the sheet is in, and calls `finish` at the end. */
  #animate(sheet, finish, build) {
    gsap.killTweensOf([sheet, sheet.mesh.position, sheet.mesh.rotation]);
    this.#moving.add(sheet);
    const complete = () => {
      finish();
      // One more frame, to draw the shadow where the sheet ended up.
      requestAnimationFrame(() => this.#moving.delete(sheet));
    };
    if (this.#reducedMotion.matches) complete();
    else build(gsap.timeline({ onComplete: complete }));
  }
}
