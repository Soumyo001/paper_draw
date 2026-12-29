import * as THREE from 'three';
import gsap from 'gsap';
import { drawInk, eraseInk } from './brush.js';

const PEN_COLORS = ['red', 'green', 'blue', 'black'];
const PEN_SCALE = 0.3;
const PEN_WOBBLE = 0.05;
const PEN_COMPRESSION = 0.05;
const HOLDER_POSITION = new THREE.Vector3(-6, 0, 0);
const HOLDER_RADIUS = 0.3;
const ERASER_MAT_POSITION = new THREE.Vector3(-6, 0.01, -3);

/** Tweens a vector, replacing any tween already running on it. */
const glide = (target, { x, y, z }, duration, ease = 'power2.out') =>
  gsap.to(target, { x, y, z, duration, ease, overwrite: true });

const wobble = () => (Math.random() - 0.5) * PEN_WOBBLE;

class Pen {
  #tip = new THREE.Vector3();
  #delta = new THREE.Vector3();

  constructor(model, color, slot) {
    this.color = color;
    this.slot = slot;
    this.mesh = model.clone(true);
    const material = new THREE.MeshStandardMaterial({ color });
    this.mesh.traverse((child) => {
      if (child.isMesh) child.material = material;
    });
    this.mesh.scale.setScalar(PEN_SCALE);
    this.mesh.position.copy(slot);
  }

  pickUp() {
    glide(this.mesh.position, { x: 0, y: 2, z: 0 }, 0.5);
  }

  putBack() {
    glide(this.mesh.position, this.slot, 0.5, 'power2.inOut');
    glide(this.mesh.rotation, { x: 0, y: 0, z: 0 }, 0.5, 'power2.inOut');
  }

  press(point) {
    this.#tip.copy(point);
  }

  /** `path` holds the UVs to draw through, starting at the previous position. */
  move(layer, path, point, seconds) {
    // The pen trails slightly behind the pointer, which smooths its motion.
    const previous = this.#delta.copy(this.#tip);
    this.#tip.lerp(point, 0.2);
    const delta = previous.subVectors(this.#tip, previous);

    const speed = delta.length() / seconds;
    for (let i = 1; i < path.length; i++) {
      drawInk(layer, path[i - 1], path[i], { color: this.color, speed });
    }

    const { position, rotation, scale } = this.mesh;
    glide(position, { x: this.#tip.x, y: this.#tip.y + 0.1, z: this.#tip.z }, 0.05);
    gsap.killTweensOf(rotation);
    this.mesh.lookAt(0, 0, 0);
    rotation.x = 0.1 + delta.z * 0.2 + wobble();
    rotation.z = -delta.x * 0.2 + wobble();

    const bulge = PEN_SCALE + PEN_COMPRESSION / 2;
    glide(scale, { x: bulge, y: PEN_SCALE - PEN_COMPRESSION, z: bulge }, 0.1);
  }

  release() {
    glide(this.mesh.scale, { x: PEN_SCALE, y: PEN_SCALE, z: PEN_SCALE }, 0.2);
  }
}

class Eraser {
  #home = ERASER_MAT_POSITION.clone().add({ x: 0, y: 0.19, z: -0.15 });
  #previous = new THREE.Vector3();

  constructor(model) {
    this.mesh = model;
    this.mesh.scale.set(0.008, 0.006, 0.02);
    this.mesh.position.copy(this.#home);
  }

  pickUp() {}

  putBack() {
    glide(this.mesh.position, this.#home, 0.5, 'power2.inOut');
  }

  press(point) {
    this.#previous.copy(point);
  }

  move(layer, path, point, seconds) {
    const speed = this.#previous.distanceTo(point) / seconds;
    this.#previous.copy(point);
    for (let i = 1; i < path.length; i++) {
      eraseInk(layer, path[i - 1], path[i], { speed });
    }

    const bob = Math.sin(performance.now() * 0.01) * 0.01;
    glide(this.mesh.position, { x: point.x, y: point.y + 0.25 + bob, z: point.z }, 0.02);
  }

  release() {}
}

/** The pens, their holder and the eraser, plus which of them is in hand. */
export class Toolbox {
  #pens;
  #eraser;
  #holder;
  #mat;

  group = new THREE.Group();
  /** The pen or eraser in hand, if any. */
  active = null;

  constructor({ holder, pen, eraser }) {
    this.#holder = holder;
    holder.position.copy(HOLDER_POSITION);
    holder.scale.setScalar(8);

    this.#pens = PEN_COLORS.map((color, i) => {
      const angle = (i / PEN_COLORS.length) * Math.PI * 2;
      const offset = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(HOLDER_RADIUS);
      return new Pen(pen, color, offset.add(HOLDER_POSITION));
    });

    this.#eraser = new Eraser(eraser);
    this.#mat = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xff0000, side: THREE.DoubleSide }),
    );
    this.#mat.rotation.x = -Math.PI / 2;
    this.#mat.position.copy(ERASER_MAT_POSITION);

    this.group.add(holder, ...this.#pens.map(({ mesh }) => mesh), eraser, this.#mat);
  }

  /**
   * Picks up or puts back a tool if the ray hits one.
   * Returns whether it did, so the caller knows not to draw.
   */
  handleClick(raycaster) {
    const targets = raycaster.intersectObject(this.group).map(({ object }) => {
      while (object.parent !== this.group) object = object.parent;
      return object;
    });
    let [target] = targets;
    if (!target) return false;

    // Pens can be picked through the wires of the holder.
    if (target === this.#holder && !this.active) target = targets.find((object) => object !== this.#holder);

    if (target === this.#eraser.mesh || target === this.#mat) return this.#toggle(this.#eraser);
    if (target === this.#holder) return this.active instanceof Pen && this.#toggle(this.active);
    const pen = this.#pens.find(({ mesh }) => mesh === target);
    return !this.active && pen !== undefined && this.#toggle(pen);
  }

  #toggle(tool) {
    if (this.active && this.active !== tool) return false;
    if (this.active) {
      this.active = null;
      tool.putBack();
    } else {
      this.active = tool;
      tool.pickUp();
    }
    return true;
  }
}
