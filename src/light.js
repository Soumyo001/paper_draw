import * as THREE from 'three';
import gsap from 'gsap';
import { chooseLight, chosenLight, clockHour, DAY, isDark, LAMP_BACKDROP } from './daylight.js';
import { DESK_Y } from './desk.js';

const MINUTE = 60_000;

const LAMP_FOOT = new THREE.Vector3(4.6, DESK_Y, -5.2);
const LAMP_JOINT = new THREE.Vector3(5, 2.9, -5.6);
const LAMP_HEAD = new THREE.Vector3(2.7, 4.3, -3.7);
/** What the lamp and the sun point at. */
const TARGET = new THREE.Vector3(-0.4, 0, 0.4);
/** The sun is far away, so its rays are nearly parallel. */
const SUN_DISTANCE = 45;

/** The settings of the light at an hour of the day, with the lamp off. */
function daylight(hour) {
  const next = Math.max(DAY.findIndex((entry) => entry.hour > hour), 1);
  const [a, b] = [DAY[next - 1], DAY[next]];
  const t = (hour - a.hour) / (b.hour - a.hour);
  const blend = (key) => THREE.MathUtils.lerp(a[key], b[key], t);
  const blendColor = (key) => new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), t);
  const position = new THREE.Vector3(-11, blend('height'), -5).setLength(SUN_DISTANCE).add(TARGET);
  return {
    ...flatten({ position, color: blendColor('color'), backdrop: blendColor('backdrop') }),
    strength: blend('strength'),
    ambient: blend('ambient'),
    angle: 0.8,
    softness: 0,
    bulb: 0,
  };
}

function lamplight() {
  return {
    ...flatten({
      position: LAMP_HEAD,
      color: new THREE.Color('#ffd7a3'),
      backdrop: new THREE.Color(LAMP_BACKDROP),
    }),
    strength: 2.5,
    ambient: 0.17,
    angle: 1.02,
    softness: 0.75,
    bulb: 1,
  };
}

/** Plain numbers, so that everything can be animated together. */
function flatten({ position: { x, y, z }, color, backdrop }) {
  return { x, y, z, r: color.r, g: color.g, b: color.b, br: backdrop.r, bg: backdrop.g, bb: backdrop.b };
}

function createLamp() {
  const enamel = new THREE.MeshStandardMaterial({ color: 0x2f5d50, roughness: 0.35, side: THREE.DoubleSide });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb58b45, roughness: 0.3, metalness: 0.8 });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xffd9a0, emissiveIntensity: 0 });

  const rod = (from, to) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, from.distanceTo(to), 16), brass);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    return mesh;
  };

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.14, 48), enamel);
  foot.position.copy(LAMP_FOOT).add({ x: 0, y: 0.07, z: 0 });
  const joint = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), brass);
  joint.position.copy(LAMP_JOINT);

  const outline = [
    [0, 0.62],
    [0.16, 0.6],
    [0.24, 0.42],
    [0.5, 0.1],
    [0.68, -0.22],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const shade = new THREE.Mesh(new THREE.LatheGeometry(outline, 48), enamel);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), bulb);
  const head = new THREE.Group().add(shade, glass);
  head.position.copy(LAMP_HEAD);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), TARGET.clone().sub(LAMP_HEAD).normalize());

  const group = new THREE.Group().add(foot, joint, rod(LAMP_FOOT, LAMP_JOINT), rod(LAMP_JOINT, LAMP_HEAD), head);
  foot.castShadow = foot.receiveShadow = true;
  return { group, bulb, parts: [foot, shade] };
}

/**
 * The light on the desk: daylight that follows the user's clock, and a desk lamp.
 *
 * Both are the same light source, which moves from the window to the lamp when it's
 * switched on. A second one would cost every pixel more, and need its own shadows.
 *
 * Dispatches `change` when the lamp is switched on or off.
 */
export class Light extends EventTarget {
  #scene;
  #castShadows;
  #source = new THREE.SpotLight();
  #lamp = createLamp();
  #state;
  /** What was chosen by hand, here or on the landing page. */
  #chosen = chosenLight();
  #reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  group = this.#lamp.group;
  /** Whether the desk lamp is on. */
  on = false;

  constructor({ scene, castShadows }) {
    super();
    this.#scene = scene;
    this.#castShadows = castShadows;

    const source = this.#source;
    source.decay = 0;
    source.castShadow = true;
    source.shadow.mapSize.set(2048, 2048);
    source.shadow.radius = 5;
    source.shadow.normalBias = 0.02;
    source.target.position.copy(TARGET);
    scene.add(source, source.target);

    this.on = this.#chosen.lamp ?? isDark(this.#hour);
    this.#state = this.#wanted();
    this.#apply();
    setInterval(() => this.#followClock(), MINUTE);
  }

  /** What `hints.js` should know about. The arm is left out: around it is mostly air. */
  get things() {
    const text = () => `Desk lamp: click to switch it ${this.on ? 'off' : 'on'}`;
    return this.#lamp.parts.map((object) => ({ object, text }));
  }

  /** Switches the lamp. After this, it no longer switches by itself. */
  toggle() {
    chooseLight({ lamp: !this.on });
    this.#chosen = chosenLight();
    this.#switch(this.#chosen.lamp);
  }

  /** Switches the lamp if the ray hits it. Returns whether it did. */
  handleClick(raycaster) {
    if (raycaster.intersectObject(this.group).length === 0) return false;
    this.toggle();
    return true;
  }

  get #hour() {
    return this.#chosen.hour ?? clockHour();
  }

  #wanted() {
    return this.on ? lamplight() : daylight(this.#hour);
  }

  #followClock() {
    if (this.#chosen.lamp === null && this.on !== isDark(this.#hour)) this.#switch(!this.on);
    else if (!this.on) this.#moveTo(this.#wanted(), 5);
  }

  #switch(on) {
    this.on = on;
    this.dispatchEvent(new Event('change'));
    const wanted = this.#wanted();
    if (this.#reducedMotion.matches) return this.#moveTo(wanted, 0);

    // The light goes out for a moment, so it isn't seen flying across the room.
    const { x, y, z, angle, softness } = wanted;
    gsap.killTweensOf(this.#state);
    gsap
      .timeline({ onUpdate: () => this.#apply() })
      .to(this.#state, { strength: 0, duration: 0.2, ease: 'power1.in' })
      .set(this.#state, { x, y, z, angle, softness })
      .to(this.#state, { ...wanted, duration: 0.7, ease: 'power2.out' });
  }

  #moveTo(wanted, duration) {
    gsap.to(this.#state, { ...wanted, duration, ease: 'none', overwrite: true, onUpdate: () => this.#apply() });
  }

  #apply() {
    const { x, y, z, r, g, b, br, bg, bb, strength, ambient, angle, softness, bulb } = this.#state;
    const source = this.#source;
    source.position.set(x, y, z);
    source.color.setRGB(r, g, b);
    source.intensity = strength;
    source.angle = angle;
    source.penumbra = softness;

    // Only the area around the paper gets shadows, which keeps them sharp.
    const distance = source.position.distanceTo(TARGET);
    const { shadow } = source;
    shadow.focus = Math.min(Math.atan(11 / distance) / angle, 1);
    shadow.camera.near = Math.max(distance - 16, 0.4);
    shadow.camera.far = distance + 16;
    shadow.camera.updateProjectionMatrix();

    const backdrop = new THREE.Color(br, bg, bb);
    this.#scene.background.copy(backdrop);
    this.#scene.fog.color.copy(backdrop);
    this.#scene.environmentIntensity = ambient;
    this.#lamp.bulb.emissiveIntensity = bulb * 2.5;
    document.documentElement.style.setProperty('--backdrop', backdrop.getStyle());
    document.body.classList.toggle('dark', backdrop.getHSL({}).l < 0.45);
    this.#castShadows();
  }
}
