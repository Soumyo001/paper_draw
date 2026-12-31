import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';

const LENGTH = 2.1;
/** Where the blades are held together, seen from the tip. */
const PIVOT = 1.05;
const HOME = new THREE.Vector3(3.1, DESK_Y + 0.07, 5.15);
const HOVER_HEIGHT = 0.12;
/** The way they point at home, and in a right hand. */
const DIRECTION = { home: 0, hand: -0.7 };

const steel = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.25 });
const plastic = new THREE.MeshStandardMaterial({ color: 0xd8342a, roughness: 0.4 });

/** One half, with its tip at the origin and its ring to the right. `side` is 1 or -1. */
function createHalf(side) {
  const blade = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(PIVOT + 0.15, 0.11),
    new THREE.Vector2(PIVOT + 0.3, 0),
    new THREE.Vector2(PIVOT + 0.1, -0.05),
  ]);
  const metal = new THREE.Mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.02, bevelEnabled: false }), steel);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 12, 32).scale(1.25, 1, 1), plastic);
  ring.position.set(LENGTH - 0.27, -0.27, 0.01);
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 6, 12), plastic);
  arm.position.set(PIVOT + 0.36, -0.1, 0.01);
  arm.rotation.z = Math.PI / 2 - 0.33;
  const half = new THREE.Group().add(metal, ring, arm);
  // Both turn around the screw.
  for (const part of half.children) part.position.x -= PIVOT;
  half.position.x = PIVOT;
  half.scale.y = side;
  return half;
}

/** The scissors. In hand, they are a tool that draws the line to cut along. */
export class Scissors {
  name = 'cut';
  ink = 'cut';
  home = HOME;
  mesh = new THREE.Group();
  #halves = [createHalf(1), createHalf(-1)];
  #previous = new THREE.Vector3();
  #travelled = 0;

  constructor() {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 16).rotateX(Math.PI / 2), steel);
    screw.position.set(PIVOT, 0, 0.01);
    const flat = new THREE.Group().add(...this.#halves, screw);
    flat.rotation.x = -Math.PI / 2;
    this.mesh.add(flat);
    this.mesh.position.copy(HOME);
    this.#open(0.12);
  }

  #open(angle) {
    const [one, other] = this.#halves;
    one.rotation.z = angle;
    other.rotation.z = -angle;
  }

  pickUp() {
    gsap.to(this.mesh.position, { x: 0, y: 1.5, z: 0, duration: 0.5, overwrite: true });
    gsap.to(this.mesh.rotation, { y: DIRECTION.hand, duration: 0.5, overwrite: true });
  }

  putBack() {
    gsap.to(this.mesh.position, { ...HOME, duration: 0.5, ease: 'power2.inOut', overwrite: true });
    gsap.to(this.mesh.rotation, { y: DIRECTION.home, duration: 0.5, ease: 'power2.inOut', overwrite: true });
    this.#open(0.12);
  }

  press(point) {
    this.#previous.copy(point);
    this.place(this.onPaper(point), 1);
  }

  hover(point) {
    const position = this.onPaper(point);
    position.y += HOVER_HEIGHT;
    this.place(position, 1);
  }

  /** Follows the pointer to a point on the paper and returns its speed. The blades snip on the way. */
  move(point, seconds) {
    const length = this.#previous.distanceTo(point);
    this.#previous.copy(point);
    this.#travelled += length;
    this.mesh.position.copy(this.onPaper(point));
    this.#open(0.05 + 0.13 * Math.abs(Math.sin(this.#travelled * 5)));
    return length / seconds;
  }

  onPaper({ x, y, z }) {
    return new THREE.Vector3(x, y + 0.06, z);
  }

  /** Puts them somewhere at once; `lean` goes from 0, at home, to 1, in hand. */
  place(position, lean) {
    gsap.killTweensOf([this.mesh.position, this.mesh.rotation]);
    this.mesh.position.copy(position);
    this.mesh.rotation.y = DIRECTION.hand * lean;
  }

  release() {
    this.#open(0.12);
  }
}

/** The glue stick. It's never in hand, but a click on it glues down what is loose, and a replay uses it. */
export class GlueStick {
  name = 'scrap';
  ink = 'scrap';
  home = new THREE.Vector3(-1.55, DESK_Y, 5.2);
  mesh = new THREE.Group();

  constructor() {
    const part = (radius, height, y, color, roughness = 0.4) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 32), new THREE.MeshStandardMaterial({ color, roughness }));
      mesh.position.y = y + height / 2;
      return mesh;
    };
    this.mesh.add(part(0.2, 0.1, 0, 0x2b6cd4), part(0.19, 0.6, 0.1, 0xf6f4ee), part(0.193, 0.22, 0.28, 0xffc62e), part(0.2, 0.32, 0.7, 0x2b6cd4));
    this.mesh.scale.setScalar(0.72);
    this.mesh.position.copy(this.home);
  }

  onPaper(point) {
    return point.clone();
  }

  place(position) {
    this.mesh.position.copy(position);
  }
}
