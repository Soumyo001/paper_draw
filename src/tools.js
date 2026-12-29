import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';

const PEN_COLORS = ['red', 'green', 'blue', 'black'];
const PEN_SCALE = 0.3;
const PEN_WOBBLE = 0.05;
const PEN_COMPRESSION = 0.05;
const HOLDER_POSITION = new THREE.Vector3(-6, DESK_Y, 0);
const HOLDER_RADIUS = 0.3;
const TRAY = { width: 1.1, depth: 0.9, height: 0.14, wall: 0.06, floor: 0.03 };
const TRAY_POSITION = new THREE.Vector3(-6, DESK_Y, -3);
/** Distance from the eraser model's origin down to its underside. */
const ERASER_BASE = 0.263;
/** Distance from a pen's origin up to its tip. */
const PEN_TIP = 0.09;

/** Tweens a vector, replacing any tween already running on it. */
const glide = (target, { x, y, z }, duration, ease = 'power2.out') =>
  gsap.to(target, { x, y, z, duration, ease, overwrite: true });

const wobble = () => (Math.random() - 0.5) * PEN_WOBBLE;

function roundedRectangle(width, height, radius) {
  const [x, y] = [width / 2 - radius, height / 2 - radius];
  return new THREE.Shape()
    .absarc(x, y, radius, 0, Math.PI / 2)
    .absarc(-x, y, radius, Math.PI / 2, Math.PI)
    .absarc(-x, -y, radius, Math.PI, Math.PI * 1.5)
    .absarc(x, -y, radius, Math.PI * 1.5, Math.PI * 2);
}

/** A shallow dish with rounded corners for the eraser. */
function createTray() {
  const { width, depth, height, wall, floor } = TRAY;
  const material = new THREE.MeshStandardMaterial({ color: 0x2d2d2d, roughness: 0.55 });
  const rim = roundedRectangle(width, depth, 0.16);
  rim.holes.push(roundedRectangle(width - wall * 2, depth - wall * 2, 0.1));

  const bevel = { bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 16 };
  const tray = new THREE.Group().add(
    new THREE.Mesh(new THREE.ExtrudeGeometry(rim, { depth: height, ...bevel }), material),
    new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectangle(width - wall, depth - wall, 0.12), {
        depth: floor,
        bevelEnabled: false,
      }),
      material,
    ),
  );
  tray.rotation.x = -Math.PI / 2;
  tray.position.copy(TRAY_POSITION);
  return tray;
}

class Pen {
  #tip = new THREE.Vector3();
  #delta = new THREE.Vector3();

  constructor(model, color, slot) {
    this.name = color;
    this.home = slot;
    this.mesh = model.clone(true);
    const material = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 });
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
    glide(this.mesh.position, this.home, 0.5, 'power2.inOut');
    glide(this.mesh.rotation, { x: 0, y: 0, z: 0 }, 0.5, 'power2.inOut');
  }

  press(point) {
    this.#tip.copy(point);
  }

  /** Follows the pointer to a point on the paper and returns its speed. */
  move(point, seconds) {
    // The pen trails slightly behind the pointer, which smooths its motion.
    const previous = this.#delta.copy(this.#tip);
    this.#tip.lerp(point, 0.2);
    const delta = previous.subVectors(this.#tip, previous);

    const speed = delta.length() / seconds;

    const { position, rotation, scale } = this.mesh;
    glide(position, this.onPaper(this.#tip), 0.05);
    gsap.killTweensOf(rotation);
    this.mesh.lookAt(0, 0, 0);
    rotation.x = 0.1 + delta.z * 0.2 + wobble();
    rotation.z = -delta.x * 0.2 + wobble();

    const bulge = PEN_SCALE + PEN_COMPRESSION / 2;
    glide(scale, { x: bulge, y: PEN_SCALE - PEN_COMPRESSION, z: bulge }, 0.1);
    return speed;
  }

  /** Where the pen is when its tip touches a point on the paper. */
  onPaper({ x, y, z }) {
    return new THREE.Vector3(x, y - PEN_TIP + 0.01, z);
  }

  /** Puts the pen somewhere at once; `lean` goes from 0, upright, to 1, writing. */
  place(position, lean, time = 0) {
    gsap.killTweensOf([this.mesh.position, this.mesh.rotation]);
    this.mesh.position.copy(position);
    const sway = Math.sin(time * 9) * 0.03;
    this.mesh.rotation.set((0.16 + sway) * lean, 0, (-0.22 + sway) * lean);
  }

  release() {
    glide(this.mesh.scale, { x: PEN_SCALE, y: PEN_SCALE, z: PEN_SCALE }, 0.2);
  }
}

class Eraser {
  name = 'eraser';
  home = TRAY_POSITION.clone().add({ x: 0, y: TRAY.floor + ERASER_BASE, z: -0.17 });
  #previous = new THREE.Vector3();

  constructor(model) {
    this.mesh = model;
    this.mesh.scale.set(0.008, 0.006, 0.02);
    this.mesh.position.copy(this.home);
  }

  pickUp() {}

  putBack() {
    glide(this.mesh.position, this.home, 0.5, 'power2.inOut');
  }

  press(point) {
    this.#previous.copy(point);
  }

  /** Follows the pointer to a point on the paper and returns its speed. */
  move(point, seconds) {
    const speed = this.#previous.distanceTo(point) / seconds;
    this.#previous.copy(point);
    const position = this.onPaper(point);
    position.y += Math.sin(performance.now() * 0.01) * 0.01;
    glide(this.mesh.position, position, 0.02);
    return speed;
  }

  /** Where the eraser is when it lies on a point on the paper. */
  onPaper({ x, y, z }) {
    return new THREE.Vector3(x, y + ERASER_BASE + 0.01, z);
  }

  /** Puts the eraser somewhere at once. */
  place(position) {
    gsap.killTweensOf(this.mesh.position);
    this.mesh.position.copy(position);
  }

  release() {}
}

/** The user's own finger: there is nothing to see, but it can rub wet ink. */
class Finger {
  name = 'finger';
  home = HOLDER_POSITION;

  press() {}
  move() {
    return 0;
  }
  release() {}
  onPaper(point) {
    return point.clone();
  }
  place() {}
}

/**
 * The pens, their holder and the eraser, plus which of them is in hand.
 * Dispatches `change` when a tool is picked up or put back.
 */
export class Toolbox extends EventTarget {
  #pens;
  #eraser;
  #holder;
  #tray;

  group = new THREE.Group();
  /** The pen or eraser in hand, if any. */
  active = null;
  /** What touches the paper when no tool is in hand. */
  finger = new Finger();

  constructor({ holder, pen, eraser }) {
    super();
    this.#holder = holder;
    holder.position.copy(HOLDER_POSITION);
    holder.scale.setScalar(8);

    this.#pens = PEN_COLORS.map((color, i) => {
      const angle = (i / PEN_COLORS.length) * Math.PI * 2;
      const offset = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(HOLDER_RADIUS);
      return new Pen(pen, color, offset.add(HOLDER_POSITION));
    });

    this.#eraser = new Eraser(eraser);
    this.#tray = createTray();

    this.group.add(holder, ...this.#pens.map(({ mesh }) => mesh), eraser, this.#tray);
    this.group.traverse((child) => {
      child.castShadow = child.receiveShadow = child.isMesh === true;
    });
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

    if (target === this.#eraser.mesh || target === this.#tray) return this.#toggle(this.#eraser);
    if (target === this.#holder) return this.active instanceof Pen && this.#toggle(this.active);
    const pen = this.#pens.find(({ mesh }) => mesh === target);
    return !this.active && pen !== undefined && this.#toggle(pen);
  }

  toolNamed(name) {
    return [...this.#pens, this.#eraser, this.finger].find((tool) => tool.name === name);
  }

  /** Swaps the tool in hand for another one, or puts it back if it's the same. */
  take(tool) {
    const wasActive = this.active === tool;
    this.putAway();
    if (!wasActive) this.#toggle(tool);
  }

  /** Puts back the tool in hand, if any. */
  putAway() {
    if (this.active) this.#toggle(this.active);
  }

  /** Returns every tool to its place at once. */
  rest() {
    for (const tool of [...this.#pens, this.#eraser]) tool.place(tool.home, 0);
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
    this.dispatchEvent(new Event('change'));
    return true;
  }
}
