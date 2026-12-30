import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';
import { createMesh, DRAWER } from './things.js';

const CASE = { width: 2.5, height: 0.62, depth: 1.3, wall: 0.07 };
const SLIDE = 0.85;
/** What can be seen in the open drawer, as `[name, x, z, turn, scale]`. */
const CONTENTS = [
  ['leaf', -0.75, 0.14, 0.7, 0.26],
  ['key', 0.02, 0.2, 2, 0.26],
  ['coin', 0.72, 0.22, 0.2, 0.34],
];

/** A box between two corners. */
function board(material, [x0, y0, z0], [x1, y1, z1]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return mesh;
}

/**
 * The little chest with the things that can be slipped under the paper. Its drawer slides open,
 * and what is in it can then be chosen from a panel. Dispatches `change` when it opens or closes.
 */
export class Drawer extends EventTarget {
  #toolbox;
  #tray = new THREE.Group();
  #slid = 0;
  #reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  group = new THREE.Group();
  isOpen = false;

  constructor(toolbox, wood) {
    super();
    this.#toolbox = toolbox;
    // The desk's texture is repeated far too often for something this small.
    const map = wood.clone();
    map.repeat.setScalar(0.3);
    const outside = new THREE.MeshStandardMaterial({ map, color: 0x8a5c42, roughness: 0.6 });
    const inside = new THREE.MeshStandardMaterial({ color: 0x4d3322, roughness: 1 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xffcf70, metalness: 0.6, roughness: 0.35 });

    const { width, height, depth, wall } = CASE;
    const [x, z] = [width / 2, depth / 2];
    this.group.add(
      board(outside, [-x - 0.05, height - wall, -z - 0.05], [x + 0.05, height, z + 0.05]),
      board(outside, [-x, 0, -z], [x, wall, z]),
      board(outside, [-x, 0, -z], [-x + wall, height - wall, z]),
      board(outside, [x - wall, 0, -z], [x, height - wall, z]),
      board(outside, [-x, 0, -z], [x, height - wall, -z + wall]),
      this.#tray,
    );
    const side = x - wall - 0.02;
    const [bottom, top] = [wall + 0.02, height - wall - 0.12];
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), brass);
    knob.position.set(0, height / 2, z + 0.08);
    this.#tray.add(
      board(outside, [-side, bottom, z - 0.05], [side, height - wall - 0.02, z + 0.03]),
      board(inside, [-side, bottom, -z + 0.1], [side, bottom + 0.03, z - 0.05]),
      board(outside, [-side, bottom, -z + 0.1], [-side + 0.05, top, z - 0.05]),
      board(outside, [side - 0.05, bottom, -z + 0.1], [side, top, z - 0.05]),
      knob,
      ...CONTENTS.map(([name, left, front, turn, scale]) => {
        const mesh = createMesh(name, 160);
        mesh.position.set(left, bottom + 0.06, front);
        mesh.rotation.y = turn;
        mesh.scale.setScalar(scale);
        return mesh;
      }),
    );
    this.group.traverse((child) => {
      child.castShadow = child.receiveShadow = child.isMesh === true;
    });
    this.group.position.set(DRAWER.x, DESK_Y, DRAWER.z);
    this.group.rotation.y = DRAWER.turn;
    this.group.scale.setScalar(0.85);
  }

  /** What `hints.js` should know about. */
  get things() {
    return [
      {
        object: this.group,
        text: () => {
          if (this.#toolbox.holdsThing) return 'Drawer: click to put it back';
          return this.isOpen ? 'Drawer: click to close it' : 'Drawer: click to find things to slip under the paper';
        },
      },
    ];
  }

  /** Opens or closes if the ray hits the chest. Clicking anything else closes it. */
  handleClick(raycaster) {
    if (raycaster.intersectObject(this.group).length === 0) {
      this.toggle(false);
      return false;
    }
    if (this.#toolbox.holdsThing) this.#toolbox.putAway();
    else this.toggle();
    return true;
  }

  toggle(isOpen = !this.isOpen) {
    if (isOpen === this.isOpen) return;
    this.isOpen = isOpen;
    gsap.to(this.#tray.position, {
      z: isOpen ? SLIDE : 0,
      duration: this.#reducedMotion.matches ? 0 : 0.45,
      ease: 'power2.out',
      overwrite: true,
    });
    this.dispatchEvent(new Event('change'));
  }

  /** Whether the drawer has moved since the last call. */
  moved() {
    const { z } = this.#tray.position;
    const moved = z !== this.#slid;
    this.#slid = z;
    return moved;
  }
}
