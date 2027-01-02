import * as THREE from 'three';
import gsap from 'gsap';
import { SHEET } from './paper.js';

const GRID = { columns: 100, rows: 70 };
const PICTURE = { width: 1024, height: 717 };
const NOSE = SHEET.width / 2;
/** Half the height of the plane's body, which hangs below its wings. */
const KEEL = 0.9;
const FOLD_SECONDS = 2.2;
const FLIGHT_SECONDS = 1.9;
/** The size of the folded plane in the air. */
const FLYING_SIZE = 0.42;

/** Where planes go when they are sent, and where they come from. */
const DEPARTURE = [
  [0, 0.6, 0],
  [2.6, 1.6, 0.6],
  [5.2, 3.6, -2.4],
  [1.5, 5.6, -7],
  [-9, 8, -13],
];
const ARRIVAL = [
  [13, 8, -12],
  [4, 5.2, -7],
  [-5, 3.4, -2.5],
  [-3.2, 1.7, 1.2],
  [0, 0.6, 0],
];

const smooth = (t, from, to) => THREE.MathUtils.smoothstep(t, from, to);

/** The first two folds: the angle of the crease at the nose, and how high the paper then lies. */
const FOLDS = [
  { angle: Math.PI / 4, height: 0.012 },
  { angle: Math.PI / 8, height: 0.03 },
];
/** Where these creases run on the flat sheet. The second one also crosses the folded corners. */
const CREASES = [Math.PI / 8, Math.PI / 4, (Math.PI * 3) / 8];

/** A flat sheet with corners of its triangles along all creases, so they fold sharply. */
function createSheet() {
  const { columns, rows } = GRID;
  const geometry = new THREE.PlaneGeometry(SHEET.width, SHEET.height, columns, rows).rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  const spacing = SHEET.height / rows;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    for (const angle of CREASES) {
      const crease = Math.sign(z) * (NOSE - position.getX(i)) * Math.tan(angle);
      if (Math.abs(z - crease) > spacing / 2 || Math.abs(crease) > SHEET.height / 2) continue;
      position.setZ(i, crease);
      uv.setY(i, 0.5 - crease / SHEET.height);
    }
  }

  // Squares are cut into triangles from corner to corner, on both sides in the direction
  // of the creases there.
  const index = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      const [b, c, d] = [a + columns + 1, a + columns + 2, a + 1];
      if (row < rows / 2) index.push(a, b, c, a, c, d);
      else index.push(a, b, d, b, c, d);
    }
  }
  geometry.setIndex(index);
  return geometry;
}

/** Turns a point around a line through the nose. All folds of a dart but the last go there. */
function foldCorner(point, angle, turn, side, thickness) {
  const axis = new THREE.Vector3(-Math.cos(angle), 0, side * Math.sin(angle));
  point.x -= NOSE;
  point.applyAxisAngle(axis, side * turn);
  point.x += NOSE;
  point.y += thickness;
}

/**
 * Where a point of the flat sheet goes when it's folded into a dart. `amount` runs from
 * 0, flat, to 1, finished: first the corners to the middle, then the new edges, then the
 * body down and the wings out.
 */
function fold(x, z, amount, point) {
  const side = z < 0 ? -1 : 1;
  point.set(x, 0, z);

  // Whether a point takes part in a fold depends on where the finished folds before it
  // have put it, not on where it is right now.
  const settled = new THREE.Vector3(x, 0, z);
  FOLDS.forEach(({ angle, height }, i) => {
    const turn = smooth(amount, i * 0.27, i * 0.27 + 0.3) * Math.PI;
    if (Math.abs(settled.z) <= (NOSE - settled.x) * Math.tan(angle) + 1e-4) return;
    foldCorner(settled, angle, Math.PI, side, 0);
    foldCorner(point, angle, turn, side, (turn / Math.PI) * height);
  });

  const closing = smooth(amount, 0.58, 1);
  if (closing === 0) return point;
  const steep = closing * Math.PI * 0.46;
  const dihedral = closing * 0.14;
  const width = Math.abs(point.z);
  const lift = point.y;
  const body = Math.min(width, KEEL);
  const wing = Math.max(width - KEEL, 0);
  // The paper's layers lie on the inside of the body and on top of the wings.
  const inside = lift * Math.sin(steep);
  point.z = side * Math.max(body * Math.cos(steep) + wing * Math.cos(dihedral) - (wing > 0 ? 0 : inside), 0);
  point.y = body * Math.sin(steep) - KEEL * Math.sin(steep) + wing * Math.sin(dihedral) + lift * (wing > 0 ? 1 : Math.cos(steep));
  return point;
}

function textureOf(picture) {
  const texture = new THREE.CanvasTexture(picture);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A layer's sheet as a picture that is small enough to be folded. */
export function pictureOf(paper, layer) {
  const picture = Object.assign(document.createElement('canvas'), PICTURE);
  paper.drawPage(picture.getContext('2d'), layer, picture.width, picture.height);
  return picture;
}

/**
 * A sheet that can be folded, with pictures on its front and its back, if there are any. `fold` tells where
 * a point of its flat `geometry` goes.
 */
export class FoldingSheet {
  #flat;
  #amount = 0;
  #geometry;
  #fold;
  #materials;

  constructor({ front, back, geometry, fold }) {
    this.#geometry = geometry;
    this.#fold = fold;
    this.#flat = geometry.attributes.position.clone();
    const paper = { roughness: 0.95, flatShading: true };
    this.#materials = [
      new THREE.MeshStandardMaterial({ ...paper, map: front ? textureOf(front) : null }),
      new THREE.MeshStandardMaterial({ ...paper, map: back ? textureOf(back) : null, color: back ? 0xffffff : 0xe9e6df, side: THREE.BackSide }),
    ];
    this.object = new THREE.Group().add(...this.#materials.map((material) => new THREE.Mesh(this.#geometry, material)));
    for (const mesh of this.object.children) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
  }

  get amount() {
    return this.#amount;
  }

  set amount(amount) {
    this.#amount = amount;
    const { position } = this.#geometry.attributes;
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      this.#fold(this.#flat.getX(i), this.#flat.getZ(i), amount, point).toArray(position.array, i * 3);
    }
    position.needsUpdate = true;
    // Shadows start a bit away from the paper, and have to know which side that is.
    this.#geometry.computeVertexNormals();
  }

  /** Call this when the picture on its back has changed. */
  repaint() {
    this.#materials[1].map.needsUpdate = true;
  }

  dispose() {
    this.object.removeFromParent();
    this.#geometry.dispose();
    for (const material of this.#materials) {
      material.map?.dispose();
      material.dispose();
    }
  }
}

/**
 * Folds drawings into paper planes that fly off, and unfolds the ones that arrive.
 * Dispatches `change` when a plane starts or is done.
 */
export class PaperPlane extends EventTarget {
  #paper;
  #sheet = null;
  #reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  group = new THREE.Group();

  constructor(paper) {
    super();
    this.#paper = paper;
  }

  /** Whether a plane is being folded or is in the air. */
  get busy() {
    return this.#sheet !== null;
  }

  /** Folds a copy of a layer's sheet and lets it fly away. Calls `onFold` when it starts. */
  async depart(layer, onFold) {
    if (this.busy || this.#reducedMotion.matches) return;
    const sheet = this.#addSheet(layer);
    onFold();
    await gsap
      .timeline()
      .to(sheet, { amount: 1, duration: FOLD_SECONDS, ease: 'none' }, 0)
      .to(sheet.object.position, { y: 0.9, duration: FOLD_SECONDS, ease: 'power1.inOut' }, 0)
      .add(this.#fly(DEPARTURE, 'power2.in'), FOLD_SECONDS)
      .to(sheet.object.scale, { ...this.#size(FLYING_SIZE), duration: 0.8, ease: 'power1.out' }, FOLD_SECONDS);
    this.#removeSheet();
  }

  /** Lets a plane with a layer's drawing land and unfold. Calls `onUnfold` when it has landed. */
  async arrive(layer, onUnfold) {
    if (this.busy || this.#reducedMotion.matches) return;
    const sheet = this.#addSheet(layer);
    sheet.amount = 1;
    sheet.object.scale.setScalar(FLYING_SIZE);
    const landed = FLIGHT_SECONDS;
    await gsap
      .timeline()
      .add(this.#fly(ARRIVAL, 'power2.out'), 0)
      .call(onUnfold, [], landed + 0.2)
      .to(sheet.object.scale, { ...this.#size(1), duration: 0.6, ease: 'power1.in' }, landed - 0.6)
      .to(sheet.object.rotation, { x: 0, y: 0, z: 0, duration: 0.5, ease: 'power1.inOut' }, landed)
      .to(sheet, { amount: 0, duration: FOLD_SECONDS, ease: 'none' }, landed + 0.2)
      .to(sheet.object.position, { y: 0.02, duration: FOLD_SECONDS, ease: 'power1.inOut' }, landed + 0.2);
    this.#removeSheet();
  }

  #size(size) {
    return { x: size, y: size, z: size };
  }

  #fly(points, ease) {
    const { object } = this.#sheet;
    const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    const flight = { progress: 0 };
    return gsap.to(flight, {
      progress: 1,
      duration: FLIGHT_SECONDS,
      ease,
      onUpdate: () => {
        const { progress } = flight;
        path.getPointAt(progress, object.position);
        if (points === DEPARTURE) object.position.y += 0.3 * (1 - progress);
        const direction = path.getTangentAt(progress);
        // The plane's nose points along x. It leans into its turns.
        const ahead = path.getTangentAt(Math.min(progress + 0.05, 1));
        const turn = direction.x * ahead.z - direction.z * ahead.x;
        const heading = Math.atan2(-direction.z, direction.x);
        const climb = Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1));
        const settled = points === DEPARTURE ? smooth(progress, 0, 0.15) : 1 - smooth(progress, 0.85, 1);
        object.rotation.set(turn * 3 * settled, heading * (points === DEPARTURE ? settled : 1), climb * settled, 'YZX');
      },
    });
  }

  #addSheet(layer) {
    this.#sheet = new FoldingSheet({ front: pictureOf(this.#paper, layer), geometry: createSheet(), fold });
    this.#sheet.object.position.y = 0.02;
    this.group.add(this.#sheet.object);
    this.dispatchEvent(new Event('change'));
    return this.#sheet;
  }

  #removeSheet() {
    this.#sheet.dispose();
    // One more frame, so its shadow goes too.
    requestAnimationFrame(() => {
      this.#sheet = null;
      this.dispatchEvent(new Event('change'));
    });
  }
}
