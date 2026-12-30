import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';
import { colorOf, INK_NAMES } from './mixture.js';

const ROW = -4.6;
const BOTTLES = { left: -0.85, gap: 0.72 };
const WELL_POSITION = new THREE.Vector3(3.05, DESK_Y, ROW);
const SPONGE_POSITION = new THREE.Vector3(-1.65, DESK_Y, ROW);
const WELL = { radius: 0.4, height: 0.42, wall: 0.06 };
/** From where a bottle drips, seen from the inkwell. */
const POURING = { x: -0.72, y: 1.15, z: 0.12 };
const TILT = -2.1;
const WATER = '#cfe6ee';

const lathe = (outline, material) =>
  new THREE.Mesh(new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 40), material);

function createBottle(color) {
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, transparent: true, opacity: 0.16 });
  const ink = new THREE.MeshStandardMaterial({ color, roughness: 0.25 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x2d2d2d, roughness: 0.6 });
  const outline = [
    [0, 0],
    [0.24, 0],
    [0.26, 0.03],
    [0.26, 0.42],
    [0.1, 0.56],
    [0.1, 0.66],
  ];
  const cap = lathe(
    [
      [0.12, 0.6],
      [0.12, 0.72],
      [0.06, 0.76],
      [0.06, 0.94],
      [0, 0.98],
    ],
    rubber,
  );
  const content = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 40), ink);
  content.position.y = 0.2;
  return new THREE.Group().add(content, lathe(outline, glass), cap);
}

function createWell() {
  const { radius, height, wall } = WELL;
  const china = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.25, side: THREE.DoubleSide });
  const outline = [
    [0, 0],
    [radius * 0.8, 0],
    [radius, height * 0.4],
    [radius, height],
    [radius - wall, height],
    [radius - wall, wall],
    [0, wall],
  ];
  const surface = new THREE.Mesh(
    new THREE.CircleGeometry(radius - wall, 40),
    new THREE.MeshStandardMaterial({ roughness: 0.12 }),
  );
  surface.rotation.x = -Math.PI / 2;
  const well = new THREE.Group().add(lathe(outline, china), surface);
  well.position.copy(WELL_POSITION);
  return { well, surface };
}

function createSponge() {
  const material = new THREE.MeshStandardMaterial({ color: 0xe9c46a, roughness: 1 });
  const corner = 0.08;
  const [x, y] = [0.38 - corner, 0.24 - corner];
  const shape = new THREE.Shape()
    .absarc(x, y, corner, 0, Math.PI / 2)
    .absarc(-x, y, corner, Math.PI / 2, Math.PI)
    .absarc(-x, -y, corner, Math.PI, Math.PI * 1.5)
    .absarc(x, -y, corner, Math.PI * 1.5, Math.PI * 2);
  const bevel = { bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4 };
  const sponge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.2, ...bevel }), material);
  sponge.rotation.x = -Math.PI / 2;
  sponge.position.copy(SPONGE_POSITION).add({ x: 0, y: 0.03, z: 0 });
  return sponge;
}

/**
 * The bottles of ink behind the paper, the inkwell they drip into, and a sponge that empties it.
 * Dispatches `drop` when something falls into the inkwell.
 */
export class Shelf extends EventTarget {
  #mixture;
  #bottles;
  #sponge = createSponge();
  #surface;
  /** The movements that bottles are in. */
  #moving = new Set();
  #reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  group = new THREE.Group();
  /** The inkwell belongs to the pen that stands in it, so `tools.js` puts it on the desk. */
  well;

  constructor(mixture) {
    super();
    this.#mixture = mixture;
    const { well, surface } = createWell();
    this.well = well;
    this.#surface = surface;

    this.#bottles = INK_NAMES.map((name, i) => {
      const color = colorOf({ [name]: 1 }) ?? WATER;
      const home = new THREE.Vector3(BOTTLES.left + i * BOTTLES.gap, DESK_Y, ROW);
      const mesh = createBottle(color);
      mesh.position.copy(home);
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 20, 14),
        new THREE.MeshStandardMaterial({ color, roughness: 0.15 }),
      );
      drop.visible = false;
      return { name, mesh, home, drop };
    });

    this.group.add(...this.#bottles.map(({ mesh }) => mesh), this.#sponge);
    this.group.traverse((child) => {
      child.castShadow = child.receiveShadow = child.isMesh === true;
    });
    this.group.add(...this.#bottles.map(({ drop }) => drop));

    mixture.addEventListener('change', () => {
      // While a bottle is on its way, the inkwell changes when the drop falls.
      if (!this.busy) this.#showMixture(0.3);
    });
    this.#showMixture(0);
  }

  /** Whether bottles are in motion. */
  get busy() {
    return this.#moving.size > 0;
  }

  /** What `hints.js` should know about. */
  get things() {
    return [
      ...this.#bottles.map(({ name, mesh }) => ({
        object: mesh,
        text: () => (name === 'water' ? 'Water: click to make the ink lighter' : `Bottle of ${name} ink: click to add a drop`),
      })),
      { object: this.#sponge, text: () => 'Sponge: click to empty the inkwell' },
    ];
  }

  /** Adds a drop or empties the inkwell if the ray hits something. Returns whether it did. */
  handleClick(raycaster) {
    const bottle = this.#bottles.find(({ mesh }) => raycaster.intersectObject(mesh).length > 0);
    if (bottle) this.add(bottle.name);
    else if (raycaster.intersectObject(this.#sponge).length > 0) this.#mixture.pour();
    else return false;
    return true;
  }

  /** Lets a drop fall from a bottle. */
  add(name) {
    const { level } = this.#mixture;
    const bottle = this.#bottles.find((other) => other.name === name);
    // It's under way before the mixture changes, so the inkwell waits for it.
    if (level < 1) this.#drip(bottle);
    this.#mixture.add(name);
  }

  #drip(bottle) {
    const { mesh, home, drop } = bottle;
    bottle.movement?.kill();
    this.#moving.delete(bottle.movement);
    const land = () => {
      drop.visible = false;
      this.#showMixture(0.35);
      this.dispatchEvent(new Event('drop'));
    };
    if (this.#reducedMotion.matches) {
      queueMicrotask(land);
      return;
    }

    const above = WELL_POSITION.clone().add(POURING);
    const timeline = gsap.timeline({
      // One more frame, to draw the shadow where it ended up.
      onComplete: () => requestAnimationFrame(() => this.#moving.delete(timeline)),
    });
    bottle.movement = timeline;
    this.#moving.add(timeline);
    timeline
      .to(mesh.position, { y: above.y, duration: 0.22, ease: 'power2.out' }, 0)
      .to(mesh.position, { x: above.x, z: above.z, duration: 0.34, ease: 'power2.inOut' }, 0.05)
      .to(mesh.rotation, { z: TILT, duration: 0.24, ease: 'power1.inOut' }, 0.2)
      .call(() => {
        drop.position.set(WELL_POSITION.x - 0.04, above.y - 0.35, above.z);
        drop.visible = true;
      })
      .to(drop.position, { y: DESK_Y + 0.1, duration: 0.2, ease: 'power2.in' })
      .call(land)
      .to(mesh.rotation, { z: 0, duration: 0.24, ease: 'power1.inOut' })
      .to(mesh.position, { x: home.x, z: home.z, duration: 0.36, ease: 'power2.inOut' }, '<')
      .to(mesh.position, { y: home.y, duration: 0.22, ease: 'power2.in' }, '-=0.16');
  }

  #showMixture(duration) {
    const { color, level } = this.#mixture;
    const { r, g, b } = new THREE.Color(color ?? WATER);
    const { position, material } = this.#surface;
    this.#surface.visible = level > 0;
    gsap.to(material.color, { r, g, b, duration, overwrite: true });
    // It's never low, or the rim would hide it.
    gsap.to(position, { y: WELL.height * (0.62 + level * 0.3), duration, overwrite: true });
  }
}
