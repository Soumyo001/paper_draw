import * as THREE from 'three';
import gsap from 'gsap';
import { SHEET } from './paper.js';

/** The sheet is as large as A4, so this is a centimetre in the scene. */
export const CM = SHEET.width / 29.7;

/**
 * The ruler and the compass. A click lays them on the paper and takes them away again. There,
 * they can be dragged, and strokes that start beside them follow them, whatever draws.
 * Dispatches `change` when one is laid down or put away, with its name as `laid` in the first case.
 */
export class Instruments extends EventTarget {
  #all;
  /** Those on the paper. */
  #out = new Set();
  #held = null;
  #poses = '';
  #reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  group = new THREE.Group();

  constructor(...instruments) {
    super();
    this.#all = instruments;
    this.group.add(...instruments.map(({ mesh }) => mesh));
    this.group.traverse((child) => {
      child.castShadow = child.receiveShadow = child.isMesh === true;
    });
  }

  #at(raycaster) {
    return this.#all.find(({ mesh }) => raycaster.intersectObject(mesh).some(({ object }) => object.isMesh));
  }

  isOut(name) {
    return [...this.#out].some((instrument) => instrument.name === name);
  }

  /** Lays an instrument on the paper, or puts it away. */
  toggle(name) {
    const instrument = this.#all.find((one) => one.name === name);
    const isOut = this.#out.delete(instrument);
    if (!isOut) this.#out.add(instrument);
    gsap.to(instrument.state, {
      ...(isOut ? instrument.home : instrument.start),
      duration: this.#reducedMotion.matches ? 0 : 0.6,
      ease: 'power2.inOut',
      overwrite: true,
      onUpdate: () => instrument.pose(),
    });
    this.dispatchEvent(Object.assign(new Event('change'), { laid: isOut ? null : name }));
  }

  putAway() {
    for (const { name } of this.#out) this.toggle(name);
  }

  /** Lays down the one that the ray hits, if it isn't on the paper yet. */
  handleClick(raycaster) {
    const instrument = this.#at(raycaster);
    if (!instrument || this.#out.has(instrument)) return false;
    this.toggle(instrument.name);
    return true;
  }

  /**
   * The instrument on the paper that would be taken where the ray hits. `draws` tells whether there
   * is something in hand that could draw along it instead, and `point` is where the ray meets the paper.
   */
  findGrip(raycaster, draws, point) {
    return [...this.#out].find((instrument) => instrument.grab(raycaster, draws, point)) ?? null;
  }

  /** Takes hold of it. Returns whether there was one. */
  grab(raycaster, draws, point) {
    this.#held = this.findGrip(raycaster, draws, point);
    if (this.#held) gsap.killTweensOf(this.#held.state);
    return this.#held !== null;
  }

  drag(point) {
    this.#held.drag(point);
  }

  /** Lets go of it. After a mere click, it's put away. */
  drop(wasClick) {
    const { name } = this.#held;
    this.#held = null;
    if (wasClick) this.toggle(name);
  }

  get isHeld() {
    return this.#held !== null;
  }

  /** What can be read while one is dragged, if anything. */
  get reading() {
    return this.#held?.reading;
  }

  /** What a stroke of a tool that starts at a point should follow, if anything. The nearest one counts. */
  guideAt(point, reach) {
    const guides = [...this.#out].map((instrument) => instrument.guideAt(point, reach)).filter(Boolean);
    return guides.sort((a, b) => a.distance - b.distance)[0] ?? null;
  }

  /** What `hints.js` should know about. */
  get things() {
    const texts = {
      ruler: ['Ruler: click to lay it on the paper', 'Ruler: drag its middle to move it, and the arrows at its ends to turn it. Draw along its edge. Click to put it away'],
      compass: ['Compass: click to put it on the paper', 'Compass: drag it, or open it at its leg. Draw along the circle. Click to put it away'],
    };
    return this.#all.map((instrument) => ({
      isHit: (raycaster) => this.#at(raycaster) === instrument,
      text: () => texts[instrument.name][Number(this.#out.has(instrument))],
    }));
  }

  /** Whether any of them has moved since the last call. */
  moved() {
    const poses = this.#all.flatMap(({ home, state }) => Object.keys(home).map((key) => state[key])).join();
    const moved = poses !== this.#poses;
    this.#poses = poses;
    return moved;
  }
}
