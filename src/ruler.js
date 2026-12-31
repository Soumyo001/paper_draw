import * as THREE from 'three';
import { CM } from './instruments.js';
import { SHEET } from './paper.js';

const CENTIMETRES = 20;
/** The scale starts a bit after the end. */
const END = 0.5 * CM;
const SIZE = { length: CENTIMETRES * CM + END * 2, height: 0.05, width: 3 * CM };
const PIXELS_PER_CM = 100;
/** How far from an edge a stroke may start to run along it: inside of it, and beside it. */
const EDGE = { inside: 0.22, outside: 0.35 };
/** Whoever takes the ruler this close to an end turns it. */
const GRIP = 1.3;
/** It comes to rest at multiples of this angle if it is nearly there. */
const NOTCH = Math.PI / 12;
const NOTCH_REACH = 0.03;

function createScale() {
  const width = Math.round((SIZE.length / CM) * PIXELS_PER_CM);
  const height = Math.round((SIZE.width / CM) * PIXELS_PER_CM);
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(255 190 70 / 0.5)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#33230c';
  ctx.font = '600 38px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  for (let mm = 0; mm <= CENTIMETRES * 10; mm++) {
    const x = (END / CM + mm / 10) * PIXELS_PER_CM;
    const length = mm % 10 === 0 ? 62 : mm % 5 === 0 ? 46 : 30;
    const thickness = mm % 10 === 0 ? 5 : 3;
    ctx.fillRect(x - thickness / 2, 0, thickness, length);
    ctx.fillRect(x - thickness / 2, height - length, thickness, length);
    if (mm % 10 === 0) ctx.fillText(String(mm / 10), x, 104);
  }
  // Arrows at both ends show where to take it to turn it.
  for (const x of [130, width - 130]) {
    ctx.fillStyle = 'rgb(51 35 12 / 0.85)';
    ctx.beginPath();
    ctx.arc(x, 176, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = 'white';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(x, 176, 23, -0.4, Math.PI * 1.35);
    ctx.stroke();
    ctx.beginPath();
    for (const [dx, dy] of [[36, -12], [8, -8], [27, -34]]) ctx.lineTo(x + dx, 176 + dy);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A see-through ruler of 20 cm, if the sheet is as large as A4. */
export class Ruler {
  name = 'ruler';
  home = { x: 1.5, y: 0, z: 4.35, angle: 0.03 };
  /** Where it lies when it's laid on the paper. */
  start = { x: 0, y: 0.03, z: 1.6, angle: 0 };
  state = { ...this.home };
  mesh;
  #grip = null;

  constructor() {
    const plastic = { transparent: true, roughness: 0.25 };
    const side = new THREE.MeshStandardMaterial({ ...plastic, color: 0xe59a2c, opacity: 0.75 });
    const top = new THREE.MeshStandardMaterial({ ...plastic, map: createScale() });
    const box = new THREE.BoxGeometry(SIZE.length, SIZE.height, SIZE.width);
    this.mesh = new THREE.Mesh(box, [side, side, top, side, side, side]);
    this.pose();
  }

  pose() {
    const { x, y, z, angle } = this.state;
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = -angle;
  }

  /** How far along the ruler and across it a point is, from its middle. */
  #toRuler(point) {
    const { x, z, angle } = this.state;
    const [dx, dz] = [point.x - x, point.z - z];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return { along: dx * cos + dz * sin, across: dz * cos - dx * sin };
  }

  #toScene({ along, across }) {
    const { x, z, angle } = this.state;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return new THREE.Vector3(x + along * cos - across * sin, 0, z + along * sin + across * cos);
  }

  /** Takes it where the ray hits it. With something to draw with in hand, its edges are for drawing. */
  grab(raycaster, draws, point) {
    if (raycaster.intersectObject(this.mesh).length === 0) return false;
    const { along, across } = this.#toRuler(point);
    if (draws && Math.abs(across) > SIZE.width / 2 - EDGE.inside) return false;
    const { x, z, angle } = this.state;
    const turns = Math.abs(along) > SIZE.length / 2 - GRIP;
    this.#grip = { turns, x: point.x - x, z: point.z - z, angle };
    return true;
  }

  /** Follows a point on the paper with the place it was taken at. */
  drag(point) {
    const { turns, x, z, angle } = this.#grip;
    if (turns) {
      const { state } = this;
      const turned = angle + Math.atan2(point.z - state.z, point.x - state.x) - Math.atan2(z, x);
      const notch = Math.round(turned / NOTCH) * NOTCH;
      state.angle = Math.abs(turned - notch) < NOTCH_REACH ? notch : turned;
    } else {
      this.state.x = THREE.MathUtils.clamp(point.x - x, -SHEET.width / 2, SHEET.width / 2);
      this.state.z = THREE.MathUtils.clamp(point.z - z, -SHEET.height / 2, SHEET.height / 2);
    }
    this.pose();
  }

  /** What there is to read while it's dragged: its angle to the edge of the sheet. */
  get reading() {
    const degrees = Math.round(THREE.MathUtils.radToDeg(-this.state.angle));
    return this.#grip.turns ? `${((degrees % 180) + 180) % 180}°` : null;
  }

  /**
   * What a stroke that starts at a point has to follow, or null if that's too far away. The
   * middle of the stroke stays as far from the edge as the tool reaches.
   */
  guideAt(point, reach) {
    const { along, across } = this.#toRuler(point);
    const beside = Math.abs(across) - SIZE.width / 2;
    if (Math.abs(along) > SIZE.length / 2 || beside < -EDGE.inside || beside > EDGE.outside) return null;

    const line = Math.sign(across) * (SIZE.width / 2 + reach);
    const project = (place) => {
      const limited = THREE.MathUtils.clamp(this.#toRuler(place).along, -SIZE.length / 2, SIZE.length / 2);
      return this.#toScene({ along: limited, across: line });
    };
    const start = project(point);
    let end = start;
    return {
      distance: Math.abs(beside),
      project,
      /** The way from where the stroke is to where it goes next. */
      follow: (place) => [(end = project(place))],
      get reading() {
        return `${(start.distanceTo(end) / CM).toFixed(1)} cm`;
      },
    };
  }
}
