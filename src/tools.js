import * as THREE from 'three';
import gsap from 'gsap';
import { DESK_Y } from './desk.js';
import { Lamp } from './lamp.js';
import { PALETTE, paintInk, partsOf } from './paint.js';
import { pencilInk } from './pencil.js';
import { GlueStick, Scissors } from './scissors.js';
import { createBrush, createCrayon, createCup, createMarker, LENGTHS } from './supplies.js';
import { Thing } from './things.js';

/** The pens by name, with the colour of their body. The names of the others are their ink. */
const PENS = { red: 'red', green: 'green', blue: 'blue', black: 'black', secret: '#efe9ff', pencil: '#e0a526' };
const PEN_SCALE = 0.3;
/** How far a pen leans while writing. */
const PEN_LEAN = { x: 0.16, z: -0.22 };
const PEN_COMPRESSION = 0.05;
const HOLDER_POSITION = new THREE.Vector3(-6, DESK_Y, 0);
/** Where the mixing pen stands in the inkwell, seen from its middle. */
const PEN_IN_WELL = new THREE.Vector3(0.12, 0.1, -0.1);
/** The mixing pen has the colour of its ink, or this one if there is none. */
const NO_INK = '#d9d5cc';
const HOLDER_RADIUS = 0.3;
/** The cup with the art supplies, and where they lean in it. */
const CUP_POSITION = new THREE.Vector3(-4.75, DESK_Y, -5.9);
const SUPPLIES = [
  { name: 'brush', create: createBrush, color: PALETTE.blue, x: -0.12, z: -0.2, lean: 0.1 },
  { name: 'marker', create: createMarker, color: PALETTE.pink, x: 0.24, z: 0.05, lean: -0.12 },
  { name: 'crayon', create: createCrayon, color: PALETTE.orange, x: -0.22, z: 0.2, lean: 0.16 },
];
const TRAY = { width: 1.1, depth: 0.9, height: 0.14, wall: 0.06, floor: 0.03 };
const TRAY_POSITION = new THREE.Vector3(-6, DESK_Y, -3);
const LAMP_TRAY = { width: 1.9, depth: 0.6 };
const LAMP_TRAY_POSITION = new THREE.Vector3(-3.4, DESK_Y, -4.5);
const LAMP_HEIGHT = 0.22;
/** Distance from the eraser model's origin down to its underside. */
const ERASER_BASE = 0.263;
/** Distance from a pen's origin up to its tip. */
const PEN_TIP = 0.09;
/** How far above the paper a tool is held between strokes. */
const HOVER_HEIGHT = 0.12;

/** Tweens a vector, replacing any tween already running on it. */
const glide = (target, { x, y, z }, duration, ease = 'power2.out') =>
  gsap.to(target, { x, y, z, duration, ease, overwrite: true });

function roundedRectangle(width, height, radius) {
  const [x, y] = [width / 2 - radius, height / 2 - radius];
  return new THREE.Shape()
    .absarc(x, y, radius, 0, Math.PI / 2)
    .absarc(-x, y, radius, Math.PI / 2, Math.PI)
    .absarc(-x, -y, radius, Math.PI, Math.PI * 1.5)
    .absarc(x, -y, radius, Math.PI * 1.5, Math.PI * 2);
}

/** A shallow dish with rounded corners. */
function createTray({ width, depth }, position) {
  const { height, wall, floor } = TRAY;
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
  tray.position.copy(position);
  return tray;
}

class Pen {
  /** Trails behind the pointer. It only sets the line's thickness, so that changes gradually. */
  #trail = new THREE.Vector3();
  #delta = new THREE.Vector3();
  #material;

  constructor(model, name, color, slot) {
    this.name = name;
    this.home = slot;
    this.mesh = model;
    this.#material = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    // The pencil comes with its own colours.
    if (color) {
      this.mesh.traverse((child) => {
        if (child.isMesh) child.material = this.#material;
      });
    }
    this.mesh.scale.setScalar(PEN_SCALE);
    this.mesh.position.copy(slot);
  }

  /** What it paints with; see `paintMark`. */
  get ink() {
    return this.name;
  }

  tint(color) {
    this.#material.color.set(color);
  }

  pickUp() {
    glide(this.mesh.position, { x: 0, y: 2, z: 0 }, 0.5);
  }

  putBack() {
    glide(this.mesh.position, this.home, 0.5, 'power2.inOut');
    glide(this.mesh.rotation, { x: 0, y: 0, z: 0 }, 0.5, 'power2.inOut');
  }

  press(point) {
    this.#trail.copy(point);
    this.place(this.onPaper(point), 1);
    const bulge = PEN_SCALE + PEN_COMPRESSION / 2;
    glide(this.mesh.scale, { x: bulge, y: PEN_SCALE - PEN_COMPRESSION, z: bulge }, 0.1);
  }

  /** Follows the pointer just above the paper. */
  hover(point) {
    const position = this.onPaper(point);
    position.y += HOVER_HEIGHT;
    this.place(position, 1);
  }

  /** Follows the pointer to a point on the paper and returns its speed. */
  move(point, seconds) {
    const previous = this.#delta.copy(this.#trail);
    this.#trail.lerp(point, 0.2);
    const delta = previous.subVectors(this.#trail, previous);
    const speed = delta.length() / seconds;

    // The tip is always exactly under the pointer; only the lean follows gradually.
    const { position, rotation } = this.mesh;
    position.copy(this.onPaper(point));
    rotation.x += (PEN_LEAN.x + THREE.MathUtils.clamp(delta.z * 0.6, -0.15, 0.15) - rotation.x) * 0.15;
    rotation.z += (PEN_LEAN.z - THREE.MathUtils.clamp(delta.x * 0.6, -0.15, 0.15) - rotation.z) * 0.15;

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
    this.mesh.rotation.set((PEN_LEAN.x + sway) * lean, 0, (PEN_LEAN.z + sway) * lean);
  }

  release() {
    glide(this.mesh.scale, { x: PEN_SCALE, y: PEN_SCALE, z: PEN_SCALE }, 0.2);
  }
}

/** The pen in the inkwell. It paints with what was mixed there. */
class MixingPen extends Pen {
  #mixture;

  constructor(model, mixture, slot) {
    super(model.clone(true), 'mixed', NO_INK, slot);
    this.#mixture = mixture;
    mixture.addEventListener('change', () => this.show());
    this.show();
  }

  /** Null if there is no ink in the well. */
  get ink() {
    return this.#mixture.color;
  }

  /** Shows an ink, by default its own. A replay shows the ones that were used. */
  show(ink = this.ink) {
    this.tint(ink ?? NO_INK);
  }

  press(point) {
    super.press(point);
    this.#mixture.use();
  }
}

/** A hexagonal pencil in the size of the pens' model, with its tip where theirs is. */
function createPencil() {
  const part = (geometry, y, color, roughness) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness, flatShading: true }));
    mesh.position.y = y;
    return mesh;
  };
  const tip = PEN_TIP / PEN_SCALE;
  return new THREE.Group().add(
    part(new THREE.CylinderGeometry(0.075, 0.012, 0.26, 12), tip + 0.13, 0x3a3a40, 0.5),
    part(new THREE.CylinderGeometry(0.24, 0.075, 0.6, 12), tip + 0.56, 0xe3bf8f, 0.8),
    part(new THREE.CylinderGeometry(0.25, 0.25, 4.3, 6), tip + 3.0, PENS.pencil, 0.4),
    part(new THREE.CylinderGeometry(0.25, 0.25, 0.42, 24), tip + 5.35, 0xb9bec6, 0.35),
    part(new THREE.CylinderGeometry(0.2, 0.23, 0.4, 24), tip + 5.74, 0xe98a95, 0.8),
  );
}

/** The pencil. It feels what lies under the paper. */
class Pencil extends Pen {
  #under;

  constructor(slot, under) {
    super(createPencil(), 'pencil', null, slot);
    this.#under = under;
  }

  /** Null is plain graphite. */
  color = null;

  get ink() {
    return this.color ? paintInk('pencil', this.color, this.#under()) : pencilInk(this.#under());
  }
}

/** Something from the cup, where it stands with its tip up. */
class ArtSupply extends Pen {
  #under;
  #model;
  #lean;
  #shown = null;

  constructor({ name, create, color, x, z, lean }, under) {
    const model = create(PEN_TIP / PEN_SCALE);
    const length = (LENGTHS[name] + 0.35) * PEN_SCALE;
    super(model.mesh, name, null, CUP_POSITION.clone().add({ x: x + Math.sin(lean) * length, y: 0.08 + length + PEN_TIP, z }));
    this.#model = model;
    this.#under = under;
    this.#lean = lean;
    this.color = color;
    this.show();
    this.place(this.home, 0);
  }

  get ink() {
    return paintInk(this.name, this.color, this.name === 'crayon' ? this.#under() : []);
  }

  /** Shows the colour of an ink, by default its own. A replay shows the ones that were used. */
  show(ink = this.ink) {
    const { color } = partsOf(ink);
    if (color === this.#shown) return;
    this.#shown = color;
    this.#model.tint(color);
  }

  pickUp() {
    super.pickUp();
    glide(this.mesh.rotation, { x: 0, y: 0, z: 0 }, 0.5);
  }

  putBack() {
    super.putBack();
    glide(this.mesh.rotation, { x: Math.PI, y: 0, z: this.#lean }, 0.5, 'power2.inOut');
  }

  /** Turns over on its way to the paper. */
  place(position, lean, time) {
    super.place(position, lean, time);
    const { rotation } = this.mesh;
    rotation.x += Math.PI * (1 - lean);
    rotation.z += this.#lean * (1 - lean);
  }
}

class Eraser {
  name = 'eraser';
  ink = 'eraser';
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
    this.place(this.onPaper(point));
  }

  hover(point) {
    const position = this.onPaper(point);
    position.y += HOVER_HEIGHT;
    this.place(position);
  }

  /** Follows the pointer to a point on the paper and returns its speed. */
  move(point, seconds) {
    const speed = this.#previous.distanceTo(point) / seconds;
    this.#previous.copy(point);
    this.mesh.position.copy(this.onPaper(point));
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
  ink = 'finger';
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
 * Dispatches `change` when a tool is picked up or put back, and `glue` when the glue stick is clicked.
 */
export class Toolbox extends EventTarget {
  #pens;
  #eraser;
  #holder;
  #tray;
  #lampTray;
  #well;
  #cup = createCup(CUP_POSITION);
  /** The things from the drawer that were used so far. */
  #things = [];
  #tools;
  #poses = '';
  #glueStick = new GlueStick();

  scissors = new Scissors();
  group = new THREE.Group();
  /** The pen, eraser or lamp in hand, if any. */
  active = null;
  /** What touches the paper when no tool is in hand. */
  finger = new Finger();
  /** The pen that paints with what is in the inkwell. */
  mixingPen;

  constructor({ holder, pen, eraser }, mixture, well) {
    super();
    this.#holder = holder;
    holder.position.copy(HOLDER_POSITION);
    holder.scale.setScalar(8);

    const pens = Object.entries(PENS);
    this.#pens = pens.map(([name, color], i) => {
      const angle = (i / pens.length) * Math.PI * 2;
      const offset = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(HOLDER_RADIUS);
      const slot = offset.add(HOLDER_POSITION);
      return name === 'pencil' ? new Pencil(slot, () => this.under) : new Pen(pen.clone(true), name, color, slot);
    });

    this.#eraser = new Eraser(eraser);
    this.#tray = createTray(TRAY, TRAY_POSITION);
    this.lamp = new Lamp(LAMP_TRAY_POSITION.clone().add({ x: 0, y: LAMP_HEIGHT, z: 0 }));
    this.#lampTray = createTray(LAMP_TRAY, LAMP_TRAY_POSITION);
    this.#well = well;
    this.mixingPen = new MixingPen(pen, mixture, PEN_IN_WELL.clone().add(well.position));
    const supplies = SUPPLIES.map((supply) => new ArtSupply(supply, () => this.under));
    this.#tools = [...this.#pens, ...supplies, this.mixingPen, this.#eraser, this.lamp, this.scissors, this.#glueStick];

    this.group.add(holder, ...this.#tools.map(({ mesh }) => mesh), this.#tray, this.#lampTray, this.#cup, well);
    this.group.traverse((child) => {
      child.castShadow = child.receiveShadow = child.isMesh === true;
    });
    this.group.add(this.lamp.glow);
  }

  /**
   * Picks up or puts back a tool if the ray hits one.
   * Returns whether it did, so the caller knows not to draw.
   */
  handleClick(raycaster) {
    const targets = raycaster
      .intersectObject(this.group)
      .map(({ object }) => {
        while (object.parent !== this.group) object = object.parent;
        return object;
      })
      // The tool in hand is always under the pointer, so it can't be what was meant. Nor can
      // things that are in the drawer or under the paper, or tools that are still on their way
      // back: a stroke that starts below one would take it instead.
      .filter((object) => object !== this.active?.mesh && object.visible && gsap.getTweensOf(object.position).length === 0);
    let [target] = targets;
    if (!target) return false;

    // Pens can be picked through the wires of the holder, unless one is being put back.
    const holdsPen = this.active instanceof Pen;
    if (target === this.#holder && !holdsPen) target = targets.find((object) => object !== this.#holder);
    if (!target) return false;

    if (target === this.#glueStick.mesh) this.dispatchEvent(new Event('glue'));
    else if (target === this.#holder) this.putAway();
    else if (target === this.#cup) this.active instanceof ArtSupply ? this.putAway() : this.take(this.toolNamed('brush'));
    else if (target === this.#tray) this.take(this.#eraser);
    else if (target === this.#lampTray) this.take(this.lamp);
    else if (target === this.#well) this.take(this.mixingPen);
    else this.take(this.#tools.find(({ mesh }) => mesh === target));
    return true;
  }

  /** The things that lie under the paper, as `{ name, x, y }`, with the pixel above their middle. */
  get under() {
    return this.#things.map(({ under }) => under).filter(Boolean);
  }

  /** The thing under a UV coordinate of the paper, if any. */
  thingUnder(uv) {
    return this.#things.find((thing) => thing.isUnder(uv));
  }

  /** Whether the tool in hand is something to slip under the paper. */
  get holdsThing() {
    return this.active instanceof Thing;
  }

  /** Slips the thing in hand under the paper. Returns whether there was one. */
  slipUnder(uv) {
    const thing = this.active;
    if (!this.holdsThing) return false;
    this.active = null;
    thing.slipUnder(uv);
    this.dispatchEvent(new Event('change'));
    return true;
  }

  /** What `hints.js` should know about: where tools are kept, and what to say about them. */
  get things() {
    const takeOrPutBack = (tool) => (this.active === tool ? 'click to put it back' : 'click to pick it up');
    return [
      {
        object: this.#holder,
        text: () => (this.active instanceof Pen ? 'Pens: click to put yours back' : 'Pens: click one to pick it up'),
      },
      {
        object: this.#cup,
        text: () =>
          this.active instanceof ArtSupply
            ? 'Cup: click to put it back'
            : 'Cup with a brush, a marker and a crayon: click one to pick it up',
      },
      { object: this.#tray, text: () => `Eraser: ${takeOrPutBack(this.#eraser)}` },
      { object: this.#well, text: () => `Inkwell with its own pen: ${takeOrPutBack(this.mixingPen)}` },
      { object: this.#glueStick.mesh, text: () => 'Glue stick: click to glue down what you cut out' },
      {
        isHit: (raycaster) => this.active !== this.scissors && raycaster.intersectObject(this.scissors.mesh).length > 0,
        text: () => 'Scissors: click to pick them up, then draw around what you want to cut out',
      },
      { object: this.#lampTray, text: () => `UV lamp, shows secret ink: ${takeOrPutBack(this.lamp)}` },
    ];
  }

  /** Whether any tool has moved since the last call. */
  moved() {
    const poses = this.#tools
      .flatMap(({ mesh: { position, rotation, scale } }) => [position, rotation, scale])
      .map(({ x, y, z }) => `${x},${y},${z}`)
      .concat(this.#tools.map(({ mesh }) => mesh.visible))
      .join();
    const moved = poses !== this.#poses;
    this.#poses = poses;
    return moved;
  }

  /** Whether the tool in hand comes in several colours. */
  get hasColors() {
    return this.active instanceof ArtSupply || this.active instanceof Pencil;
  }

  /** Gives the tool in hand another colour. For a pencil, null is graphite. */
  recolor(color) {
    this.active.color = color;
    this.active.show?.();
    this.dispatchEvent(new Event('change'));
  }

  isPen(tool) {
    return tool instanceof Pen;
  }

  /** The tool with a name, or the one that paints with an ink. */
  toolNamed(name) {
    if (name.startsWith('#')) return this.mixingPen;
    const [kind] = name.replace('graphite', 'pencil').split(/[:#]/);
    return [...this.#tools, this.finger].find((tool) => tool.name === kind) ?? this.#addThing(kind);
  }

  /** Things are only made when they are needed, as there are many and each has a large texture. */
  #addThing(name) {
    const thing = new Thing(name);
    this.#things.push(thing);
    this.#tools.push(thing);
    this.group.add(thing.mesh);
    return thing;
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
    for (const tool of this.#tools) tool.place(tool.home, 0);
    for (const tool of this.#tools) tool.show?.();
  }

  #toggle(tool) {
    if (this.active) {
      this.active = null;
      tool.putBack();
    } else {
      this.active = tool;
      tool.pickUp();
    }
    this.dispatchEvent(new Event('change'));
  }
}
