import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';
import { createWax, Letter, SEAL_RADIUS, THICKNESS } from './letter.js';
import { pictureOf } from './plane.js';

/** Where letters wait: behind the ink, where every screen shows them. */
const PLACE = { x: -0.2, z: -7.6 };
const BASE_HEIGHT = 0.34;
/** They stand in it, leaning back. */
const LEAN = 1.2;
const SIZE = 0.8;
const FLAT = { x: 0, y: 0, z: 0 };
const ON_PAPER = { x: 0, y: 0.03, z: 0 };
const FROM_AFAR = { x: 5, y: 8, z: -14 };
const AWAY = { x: -4, y: 9, z: -15 };

const FOLD_SECONDS = 2.1;
const DROPS = 4;
const CRUMBS = 9;

/** A stick of wax, melting at its lower end, and the stamp, whose handle is made of wood. */
function createStick(wax) {
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.2, 24).translate(0, 1.1, 0), wax);
  const end = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), wax);
  const group = new THREE.Group().add(stick, end);
  group.rotation.set(0.25, 0, -0.5);
  return group;
}

function createStamp() {
  const brass = new THREE.MeshStandardMaterial({ color: 0xc79a3f, metalness: 0.9, roughness: 0.3 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a2f1b, roughness: 0.45 });
  const turned = (points, material) => new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 40), material);
  const radius = SEAL_RADIUS * 0.68;
  return new THREE.Group().add(
    turned([[0, 0], [radius, 0], [radius, 0.14], [radius * 0.8, 0.2], [0.16, 0.28], [0.13, 0.55], [0, 0.55]], brass),
    turned([[0, 0.5], [0.17, 0.5], [0.15, 0.65], [0.2, 0.95], [0.27, 1.3], [0.25, 1.55], [0.14, 1.7], [0, 1.73]], wood),
  );
}

function createStand() {
  const wood = new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 0.6 });
  const board = (height, depth, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, height, depth), wood);
    mesh.position.set(0, height / 2, z);
    return mesh;
  };
  return new THREE.Group().add(board(BASE_HEIGHT - 0.14, 1.3, -0.25), board(BASE_HEIGHT + 0.06, 0.1, 0.35), board(1, 0.1, -0.85));
}

function enableShadows(group) {
  group.traverse((child) => {
    child.castShadow = child.receiveShadow = child.isMesh === true;
  });
  return group;
}

const sizeOf = (size) => ({ x: size, y: size, z: size });

/**
 * Letters on the desk: the one that is being sealed, and those that wait in a rack until they
 * may be opened. Dispatches `change` when one starts to move or is done.
 */
export class Rack extends EventTarget {
  group = new THREE.Group();
  #paper;
  #stand = enableShadows(createStand());
  /** The letters that wait, as `{ info, model }`. The one that may be opened first stands in front. */
  #waiting = [];
  #pointed = null;
  #busy = false;
  #moved = false;
  #onClick = null;
  #reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(paper) {
    super();
    this.#paper = paper;
    this.#stand.position.set(PLACE.x, DESK_Y, PLACE.z);
    this.#stand.visible = false;
    this.group.add(this.#stand);
  }

  /** Whether a letter is being sealed or opened. */
  get busy() {
    return this.#busy;
  }

  /** The letters that wait, the one that may be opened first in front. */
  get letters() {
    return this.#waiting.map(({ info }) => info);
  }

  /** `onClick` gets the letter that was clicked. */
  set onClick(onClick) {
    this.#onClick = onClick;
  }

  /** Whether something has moved since the last call. */
  moved() {
    const moved = this.#moved;
    this.#moved = false;
    return moved;
  }

  #isHit(raycaster) {
    this.#pointed = this.#waiting.find(({ model }) => raycaster.intersectObject(model.object).length > 0)?.info ?? null;
    return this.#pointed !== null;
  }

  handleClick(raycaster) {
    if (!this.#isHit(raycaster)) return false;
    this.#onClick(this.#pointed);
    return true;
  }

  /** What `hints.js` should know about. `describe` tells what there is to say about a letter. */
  thingsWith(describe) {
    return [{ isHit: (raycaster) => this.#isHit(raycaster), text: () => describe(this.#pointed) }];
  }

  /** Lets a letter wait here. `comes` tells whether it arrives just now, to be seen from close up first. */
  async add(info, { comes = false, stays = false } = {}) {
    const model = new Letter(info);
    this.#waiting.push({ info, model });
    this.#waiting.sort((a, b) => a.info.opens - b.info.opens);
    this.group.add(model.object);
    if (!comes) return this.#arrange(null, 0);
    await this.#play((timeline) => {
      model.object.position.copy(FROM_AFAR);
      model.object.rotation.set(0.5, -1.2, 0.4);
      timeline
        .to(model.object.position, { ...ON_PAPER, duration: 1.5, ease: 'power2.out' }, 0)
        .to(model.object.rotation, { ...FLAT, duration: 1.5, ease: 'power2.out' }, 0)
        .to({}, { duration: stays ? 0.3 : 1.5 });
    });
    // One that is opened right away doesn't need to go there.
    this.#arrange(stays ? model : null);
  }

  /** Takes a letter away without opening it. */
  remove({ hash }) {
    const i = this.#waiting.findIndex(({ info }) => info.hash === hash);
    if (i < 0) return;
    const [{ model }] = this.#waiting.splice(i, 1);
    gsap.killTweensOf([model.object.position, model.object.rotation, model.object.scale]);
    model.dispose();
    this.#arrange();
  }

  /** Puts all letters where they belong, except for one. */
  #arrange(except, seconds = 0.7) {
    this.#stand.visible = this.#waiting.some(({ model }) => model !== except);
    this.#moved = true;
    const duration = this.#reducedMotion.matches ? 0 : seconds;
    this.#waiting.forEach(({ model: { object } }, i) => {
      if (object === except?.object) return;
      const tween = { duration, ease: 'power2.inOut', overwrite: true, onUpdate: () => (this.#moved = true) };
      const place = { x: PLACE.x + (i % 2) * 0.35 - 0.1, y: DESK_Y + BASE_HEIGHT + 0.72 + i * 0.3, z: PLACE.z + 0.1 - i * 0.26 };
      gsap.to(object.position, { ...place, ...tween });
      gsap.to(object.rotation, { x: LEAN, y: 0, z: 0, ...tween });
      gsap.to(object.scale, { ...sizeOf(SIZE), ...tween });
    });
  }

  /** Lets letters hop, as they may be opened now. */
  nudge(hashes) {
    if (this.#reducedMotion.matches) return;
    for (const { info, model } of this.#waiting) {
      if (!hashes.includes(info.hash)) continue;
      gsap.to(model.object.position, { y: '+=0.3', duration: 0.18, ease: 'power2.out', yoyo: true, repeat: 5, onUpdate: () => (this.#moved = true) });
    }
  }

  /** Breaks a letter's seal and unfolds the drawing of a layer. Calls `onBreak` when it breaks and `onUnfold` after that. */
  async open(info, layer, { onBreak, onUnfold }) {
    const closed = this.#waiting.find(({ info: { hash } }) => hash === info.hash)?.model;
    if (closed && !this.#reducedMotion.matches && !this.#busy) {
      const model = new Letter(info, pictureOf(this.#paper, layer));
      for (const property of ['position', 'rotation', 'scale']) model.object[property].copy(closed.object[property]);
      this.remove(info);
      this.group.add(model.object);
      await this.#play((timeline) => {
        const seal = { broken: 0 };
        const crumbs = this.#createCrumbs(info.wax);
        timeline
          .to(model.object.position, { ...ON_PAPER, duration: 0.9, ease: 'power2.inOut' }, 0)
          .to(model.object.rotation, { ...FLAT, duration: 0.9, ease: 'power2.inOut' }, 0)
          .to(model.object.scale, { ...sizeOf(1), duration: 0.9, ease: 'power2.inOut' }, 0)
          // It gives way with a start.
          .to(model.object.rotation, { z: 0.03, duration: 0.05, yoyo: true, repeat: 5 }, 1.1)
          .call(onBreak, [], 1.4)
          .to(seal, { broken: 0.05, duration: 0.08, ease: 'power3.out', onUpdate: () => (model.broken = seal.broken) }, 1.4)
          .add(this.#scatter(crumbs), 1.4)
          .call(onUnfold, [], 1.8)
          .to(model, { amount: 0, duration: FOLD_SECONDS, ease: 'none' }, 1.8);
      });
      model.dispose();
    }
    this.remove(info);
    this.#moved = true;
  }

  /** Folds a copy of a layer's sheet, seals it and sends it off. */
  async seal(layer, info, { onFold, onDrop, onPress }) {
    if (this.#reducedMotion.matches || this.#busy) return;
    const model = new Letter(info, pictureOf(this.#paper, layer));
    const wax = createWax(info.wax);
    const stick = createStick(wax);
    const stamp = createStamp();
    const pool = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), wax);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), wax);
    const tools = enableShadows(new THREE.Group().add(stick, stamp, pool, drop));
    model.object.position.copy(ON_PAPER);
    model.amount = 0;
    model.sealed = false;
    const surface = ON_PAPER.y + THICKNESS;
    stick.position.set(2, 6, 1);
    stamp.position.set(-1, 8, 1);
    pool.position.y = surface;
    pool.scale.setScalar(0);
    drop.visible = stick.visible = stamp.visible = false;
    this.group.add(model.object, tools);
    onFold();

    await this.#play((timeline) => {
      const melts = FOLD_SECONDS + 0.45;
      timeline
        .to(model, { amount: 1, duration: FOLD_SECONDS, ease: 'none' }, 0)
        .set(stick, { visible: true }, FOLD_SECONDS - 0.2)
        .to(stick.position, { x: 0, y: 1.2, z: 0, duration: 0.6, ease: 'power2.out' }, FOLD_SECONDS - 0.2);
      for (let i = 0; i < DROPS; i++) {
        const falls = melts + i * 0.26;
        const size = SEAL_RADIUS * (0.42 + (0.42 * i) / (DROPS - 1));
        timeline
          .set(drop, { visible: true }, falls)
          .fromTo(drop.position, { y: 1.05 }, { y: surface, duration: 0.17, ease: 'power2.in', immediateRender: false }, falls)
          .set(drop, { visible: false }, falls + 0.17)
          .call(onDrop, [], falls + 0.17)
          .to(pool.scale, { x: size, y: 0.07 + i * 0.02, z: size, duration: 0.2, ease: 'power2.out' }, falls + 0.17);
      }
      const pressed = melts + DROPS * 0.26 + 0.75;
      timeline
        .to(stick.position, { x: 3, y: 7, z: 1, duration: 0.6, ease: 'power2.in' }, pressed - 0.7)
        .set(stick, { visible: false }, pressed - 0.1)
        .set(stamp, { visible: true }, pressed - 0.6)
        .to(stamp.position, { x: 0, y: surface + 0.06, z: 0, duration: 0.6, ease: 'power2.in' }, pressed - 0.6)
        .call(onPress, [], pressed)
        .set(pool, { visible: false }, pressed)
        .set(model, { sealed: true }, pressed)
        .to(stamp.rotation, { y: 0.06, duration: 0.15, yoyo: true, repeat: 1 }, pressed + 0.1)
        .to(stamp.position, { x: -2, y: 8, z: 2, duration: 0.7, ease: 'power2.in' }, pressed + 0.5)
        .set(stamp, { visible: false }, pressed + 1.2)
        // Time to look at it.
        .to(model.object.position, { ...AWAY, duration: 1.2, ease: 'power2.in' }, pressed + 1.6)
        .to(model.object.rotation, { x: 0.7, y: 0.9, z: -0.3, duration: 1.2, ease: 'power2.in' }, pressed + 1.6);
    });
    model.dispose();
    tools.removeFromParent();
    tools.traverse(({ geometry, material }) => {
      geometry?.dispose();
      material?.dispose();
    });
    this.#moved = true;
  }

  #createCrumbs(wax) {
    const crumbs = new THREE.Group();
    const [geometry, material] = [new THREE.TetrahedronGeometry(0.05), createWax(wax)];
    for (let i = 0; i < CRUMBS; i++) {
      const crumb = new THREE.Mesh(geometry, material);
      crumb.position.set(0, ON_PAPER.y + THICKNESS + 0.08, (i / (CRUMBS - 1) - 0.5) * SEAL_RADIUS * 1.5);
      crumb.rotation.set(i, i * 2, i * 3);
      crumb.visible = false;
      crumbs.add(crumb);
    }
    return crumbs;
  }

  /** Lets crumbs of wax jump away, and then vanish. */
  #scatter(crumbs) {
    const timeline = gsap.timeline({
      onStart: () => this.group.add(crumbs),
      onComplete: () => {
        crumbs.removeFromParent();
        crumbs.children[0].geometry.dispose();
        crumbs.children[0].material.dispose();
      },
    });
    crumbs.children.forEach((crumb, i) => {
      const side = i % 2 ? 1 : -1;
      const reach = 0.5 + ((i * 7) % 5) * 0.16;
      timeline
        .set(crumb, { visible: true }, 0)
        .to(crumb.position, { x: side * reach, z: `+=${(((i * 3) % 5) - 2) * 0.12}`, duration: 0.5, ease: 'power1.out' }, 0)
        .to(crumb.position, { y: '+=0.35', duration: 0.2, ease: 'power2.out' }, 0)
        .to(crumb.position, { y: ON_PAPER.y + THICKNESS + 0.03, duration: 0.3, ease: 'power2.in' }, 0.2)
        .to(crumb.scale, { ...sizeOf(0), duration: 0.3 }, 0.6);
    });
    return timeline;
  }

  /** Plays a timeline that `build` fills, unless less motion is wanted. */
  async #play(build) {
    if (this.#reducedMotion.matches || this.#busy) return;
    this.#busy = true;
    this.dispatchEvent(new Event('change'));
    const timeline = gsap.timeline({ onUpdate: () => (this.#moved = true) });
    build(timeline);
    await timeline;
    this.#busy = false;
    this.dispatchEvent(new Event('change'));
  }
}
