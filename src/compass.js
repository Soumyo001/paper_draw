import * as THREE from 'three';
import { CM } from './instruments.js';
import { SHEET } from './paper.js';

const LEG = 2.7;
const RADIUS = { least: CM, most: 12 * CM };
/** How far from the circle a stroke may start to follow it. */
const REACH = 0.35;
/** Below this height, its leg isn't in the way of a pen that starts there. */
const LOW = 0.6;
const UP = new THREE.Vector3(0, 1, 0);

const metal = (color, roughness = 0.3) => new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness });
const rod = (material, bottom, top, from, to) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, to - from, 16), material);
  mesh.position.y = (from + to) / 2;
  return mesh;
};

/** A pair of compasses. Its needle stands in the middle, and whatever draws goes round it. */
export class Compass {
  name = 'compass';
  home = { x: -0.4, y: 0.1, z: 5.2, angle: Math.PI / 2, radius: 0.3, lying: 1 };
  start = { x: 0, y: 0, z: -0.8, angle: 0.5, radius: 5 * CM, lying: 0 };
  state = { ...this.home };
  mesh = new THREE.Group();
  #needleLeg = new THREE.Group();
  #penLeg = new THREE.Group();
  #head = new THREE.Group();
  #circle;
  #grip = null;

  constructor() {
    const [steel, brass, dark] = [metal(0xc3c9d1), metal(0xe0b050), metal(0x2e3138, 0.5)];
    this.#needleLeg.add(rod(steel, 0.004, 0.022, 0, 0.4), rod(brass, 0.05, 0.05, 0.36, 0.5), rod(steel, 0.045, 0.065, 0.5, LEG));
    this.#penLeg.add(rod(dark, 0.006, 0.03, 0, 0.22), rod(brass, 0.05, 0.05, 0.2, 0.5), rod(steel, 0.045, 0.065, 0.5, LEG));
    // The legs are too thin for a finger, so there is more to take them at than can be seen.
    for (const leg of [this.#needleLeg, this.#penLeg]) {
      const grip = rod(steel, 0.14, 0.14, 0.1, LEG);
      grip.visible = false;
      leg.add(grip);
    }
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.17, 28).rotateX(Math.PI / 2), brass);
    this.#head.add(hinge, rod(dark, 0.06, 0.06, 0.12, 0.55));

    // Shows on the paper where it would draw.
    const points = Array.from({ length: 160 }, (_, i) => new THREE.Vector3().setFromCylindricalCoords(1, (i / 160) * Math.PI * 2, 0));
    this.#circle = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x2f6bff, transparent: true, opacity: 0.5 }),
    );
    this.mesh.add(this.#needleLeg, this.#penLeg, this.#head, this.#circle);
    this.mesh.rotation.order = 'YXZ';
    this.pose();
  }

  pose() {
    const { x, y, z, angle, radius, lying } = this.state;
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.set((-lying * Math.PI) / 2, -angle, 0);
    const half = radius / 2;
    const height = Math.sqrt(LEG ** 2 - half ** 2);
    this.#needleLeg.quaternion.setFromUnitVectors(UP, new THREE.Vector3(half, height, 0).normalize());
    this.#penLeg.quaternion.setFromUnitVectors(UP, new THREE.Vector3(-half, height, 0).normalize());
    this.#penLeg.position.x = radius;
    this.#head.position.set(half, height, 0);
    this.#circle.visible = lying === 0;
    this.#circle.position.y = 0.012;
    this.#circle.scale.set(radius, 1, radius);
  }

  /** Where a point is, seen from the needle. */
  #polar({ x, z }) {
    const [dx, dz] = [x - this.state.x, z - this.state.z];
    return { angle: Math.atan2(dz, dx), distance: Math.hypot(dx, dz) };
  }

  #onCircle(angle) {
    const { x, z, radius } = this.state;
    return new THREE.Vector3(x + Math.cos(angle) * radius, 0, z + Math.sin(angle) * radius);
  }

  /** Takes it where the ray hits it. With something to draw with in hand, the foot of its leg is for drawing. */
  grab(raycaster, draws, point) {
    const [hit] = raycaster.intersectObjects([this.#needleLeg, this.#penLeg, this.#head]);
    if (!hit) return false;
    const opens = hit.object.parent === this.#penLeg;
    if (opens && draws && hit.point.y < LOW) return false;
    const { x, z, angle, radius } = this.state;
    const polar = this.#polar(point);
    this.#grip = { opens, x: point.x - x, z: point.z - z, angle: angle - polar.angle, radius: radius - polar.distance };
    return true;
  }

  drag(point) {
    const { opens, x, z, angle, radius } = this.#grip;
    const { state } = this;
    if (opens) {
      const polar = this.#polar(point);
      state.angle = polar.angle + angle;
      // Whole millimetres can be set again.
      const millimetres = Math.round(((polar.distance + radius) / CM) * 10);
      state.radius = THREE.MathUtils.clamp((millimetres / 10) * CM, RADIUS.least, RADIUS.most);
    } else {
      state.x = THREE.MathUtils.clamp(point.x - x, -SHEET.width / 2, SHEET.width / 2);
      state.z = THREE.MathUtils.clamp(point.z - z, -SHEET.height / 2, SHEET.height / 2);
    }
    this.pose();
  }

  get #radiusText() {
    return `Radius ${(this.state.radius / CM).toFixed(1)} cm`;
  }

  get reading() {
    return this.#grip.opens ? this.#radiusText : null;
  }

  /** What a stroke that starts at a point has to follow, or null if that's too far from the circle. */
  guideAt(point) {
    const distance = Math.abs(this.#polar(point).distance - this.state.radius);
    if (distance > REACH) return null;
    /** Its leg goes along with the pen. */
    const turn = (angle) => {
      this.state.angle = angle;
      this.pose();
      return this.#onCircle(angle);
    };
    const text = this.#radiusText;
    let last = this.#polar(point).angle;
    return {
      distance,
      project: (place) => turn(this.#polar(place).angle),
      follow: (place) => {
        // Around the circle, whichever way is shorter.
        const { angle } = this.#polar(place);
        const way = Math.atan2(Math.sin(angle - last), Math.cos(angle - last));
        const from = last;
        last = angle;
        const steps = Math.max(1, Math.ceil(Math.abs(way) / 0.04));
        const path = Array.from({ length: steps }, (_, i) => this.#onCircle(from + (way * (i + 1)) / steps));
        turn(angle);
        return path;
      },
      reading: text,
    };
  }
}
