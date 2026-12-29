import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';

const LENGTH = 1.5;
/** How far the lamp is held from the paper, and at what angle. */
const DISTANCE = 1;
const HELD = new THREE.Euler(-0.4, 0, -0.55);
const LYING = new THREE.Euler(0, 0, -Math.PI / 2);

/** Radius of the circle of light, in world units. */
export const LAMP_RADIUS = 1.5;

/** A torch that points down, with its lens at the origin. */
function createTorch() {
  const metal = new THREE.MeshStandardMaterial({ color: 0x2f2b3a, roughness: 0.35, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x5b2bd6, emissive: 0x6a35ff, emissiveIntensity: 0.6 });
  const part = (geometry, material, y) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    return mesh;
  };
  const torch = new THREE.Group().add(
    part(new THREE.CylinderGeometry(0.115, 0.2, 0.36, 32), metal, 0.18),
    part(new THREE.CylinderGeometry(0.115, 0.115, LENGTH - 0.36, 32), metal, 0.36 + (LENGTH - 0.36) / 2),
    part(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 32), glass, -0.005),
  );
  torch.lens = glass;
  return torch;
}

/** The light that falls beside the paper. On the paper itself, `paper.js` takes care of it. */
function createGlow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 30, 64, 64, 64);
  gradient.addColorStop(0, '#4a1fc0ff');
  gradient.addColorStop(1, '#4a1fc000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(LAMP_RADIUS, 48), material);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = DESK_Y + 0.003;
  // It's only light: clicks go through it.
  glow.raycast = () => {};
  return glow;
}

/** The UV lamp. It is held like a pen, but shows secret ink instead of drawing. */
export class Lamp {
  name = 'lamp';
  mesh = createTorch();
  glow = createGlow();
  home;
  /** Where the light falls. */
  point = new THREE.Vector3();
  /** Brightness, from 0 to 1. */
  #power = 0;

  constructor(home) {
    this.home = home.clone().add({ x: -LENGTH / 2, y: 0, z: 0 });
    this.place(this.home);
    this.power = 0;
  }

  get power() {
    return this.#power;
  }

  set power(power) {
    this.#power = power;
    this.glow.material.opacity = power * 0.6;
    this.glow.visible = power > 0;
    this.mesh.lens.emissiveIntensity = 0.6 + power * 2;
  }

  pickUp() {
    this.#stop();
    const move = { duration: 0.5, ease: 'power2.out' };
    const { x, y, z } = HELD;
    gsap.to(this.mesh.position, { ...this.#above(new THREE.Vector3()), ...move });
    gsap.to(this.mesh.rotation, { x, y, z, ...move });
    gsap.to(this, { power: 1, duration: 0.4 });
    this.#shineOn(new THREE.Vector3());
  }

  putBack() {
    this.#stop();
    const move = { duration: 0.5, ease: 'power2.inOut' };
    const { x, y, z } = LYING;
    gsap.to(this.mesh.position, { x: this.home.x, y: this.home.y, z: this.home.z, ...move });
    gsap.to(this.mesh.rotation, { x, y, z, ...move });
    gsap.to(this, { power: 0, duration: 0.25 });
  }

  /** Points the light at a place on the paper. */
  hover(point) {
    this.#stop();
    this.power = 1;
    this.mesh.position.copy(this.#above(point));
    this.mesh.rotation.copy(HELD);
    this.#shineOn(point);
  }

  press(point) {
    this.hover(point);
  }

  move(point) {
    this.hover(point);
    return 0;
  }

  release() {}

  /** Puts the lamp down somewhere at once, switched off. */
  place(position) {
    this.#stop();
    this.power = 0;
    this.mesh.position.copy(position);
    this.mesh.rotation.copy(LYING);
  }

  #above(point) {
    const { x, y, z } = new THREE.Vector3(0, DISTANCE, 0).applyEuler(HELD).add(point);
    return { x, y, z };
  }

  #shineOn({ x, y, z }) {
    this.point.set(x, y, z);
    this.glow.position.x = x;
    this.glow.position.z = z;
  }

  #stop() {
    gsap.killTweensOf([this, this.mesh.position, this.mesh.rotation]);
  }
}
