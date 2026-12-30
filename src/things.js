import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';
import { RESOLUTION, SHEET } from './paper.js';
import { heightsOf, THINGS } from './relief.js';

const THICKNESS = 0.05;
const HOVER_HEIGHT = 0.35;

/** Where they lie, in front of the paper, and what they are made of. */
const LOOKS = {
  coin: { x: -4.7, z: 5, color: 0xffcf70, metalness: 0.6, roughness: 0.35, label: 'Coin' },
  leaf: { x: -2.2, z: 4.95, turn: 1.35, color: 0x8fae4a, metalness: 0, roughness: 0.75, label: 'Leaf' },
  key: { x: 0.95, z: 5, turn: 1.75, color: 0xc79a5e, metalness: 0.6, roughness: 0.4, label: 'Key' },
  lace: { x: 3.9, z: 5.1, color: 0xfffaf0, metalness: 0, roughness: 1, label: 'Lace' },
};

/** Something flat that can be slipped under the paper. It is held like a tool. */
export class Thing {
  #turn;

  constructor(name) {
    const { x, z, turn = 0, color, metalness, roughness, label } = LOOKS[name];
    this.name = name;
    this.label = label;
    this.home = new THREE.Vector3(x, DESK_Y + THICKNESS, z);
    this.#turn = turn;
    /** The pixel of the drawing above its middle while it lies under the paper, or null. */
    this.under = null;

    // High parts are also brighter, as they get polished.
    const heights = new THREE.CanvasTexture(heightsOf(name));
    heights.anisotropy = 8;
    const { size } = THINGS[name];
    this.mesh = new THREE.Mesh(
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
    this.place(this.home);

    /** Its place on the desk, which can be clicked while it's empty. */
    this.spot = new THREE.Mesh(this.mesh.geometry);
    this.spot.position.copy(this.home);
    this.spot.rotation.y = turn;
    this.spot.visible = false;
  }

  pickUp() {
    this.under = null;
    this.mesh.visible = true;
    gsap.killTweensOf([this.mesh.position, this.mesh.rotation]);
    gsap.to(this.mesh.position, { y: 1, duration: 0.3, ease: 'power2.out' });
    gsap.to(this.mesh.rotation, { y: 0, duration: 0.3 });
  }

  putBack() {
    const { x, y, z } = this.home;
    gsap.to(this.mesh.position, { x, y, z, duration: 0.5, ease: 'power2.inOut', overwrite: true });
    gsap.to(this.mesh.rotation, { y: this.#turn, duration: 0.5, overwrite: true });
  }

  /** Follows the pointer above the paper. */
  hover({ x, y, z }) {
    gsap.killTweensOf([this.mesh.position, this.mesh.rotation]);
    this.mesh.position.set(x, y + HOVER_HEIGHT, z);
    this.mesh.rotation.y = 0;
  }

  /** Slips under the paper at a UV coordinate. Its place on the desk stays empty. */
  slipUnder({ x, y }) {
    this.under = { name: this.name, x: Math.round(x * RESOLUTION.width), y: Math.round((1 - y) * RESOLUTION.height) };
    this.mesh.visible = false;
    this.place(this.home);
  }

  /** Whether it lies under a UV coordinate of the paper. */
  isUnder({ x, y }) {
    if (!this.under) return false;
    const radius = (THINGS[this.name].size / SHEET.width / 2) * RESOLUTION.width;
    return Math.hypot(x * RESOLUTION.width - this.under.x, (1 - y) * RESOLUTION.height - this.under.y) < radius;
  }

  /** Puts it somewhere at once. */
  place(position) {
    gsap.killTweensOf([this.mesh.position, this.mesh.rotation]);
    this.mesh.position.copy(position);
    this.mesh.rotation.y = this.#turn;
  }
}
