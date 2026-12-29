import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

const LEAN_STEP = 1;

/** The floating "Pen & Paper" text. The left and right arrow keys tilt it. */
export class FloatingTitle {
  #lean = 0;

  constructor(font) {
    const geometry = new TextGeometry('Pen & Paper', {
      font,
      size: 1.2,
      depth: 0.5,
      curveSegments: 12,
      bevelEnabled: true,
      bevelThickness: 0.0003,
      bevelSize: 0.02,
      bevelSegments: 5,
    });
    const material = new THREE.MeshStandardMaterial({ color: 0xd9d9d9, metalness: 1, roughness: 0.52 });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.scale.x = -1;
    this.#leanTo(10);

    window.addEventListener('keydown', ({ key, target }) => {
      if (target.closest?.('input, select')) return;
      if (key === 'ArrowLeft') this.#leanTo(this.#lean - LEAN_STEP);
      if (key === 'ArrowRight') this.#leanTo(this.#lean + LEAN_STEP);
    });
  }

  #leanTo(degrees) {
    // Shears add up, so only the difference with the current one is applied.
    const slope = (angle) => Math.tan(THREE.MathUtils.degToRad(angle));
    const shear = new THREE.Matrix4();
    shear.elements[1] = slope(degrees) - slope(this.#lean);
    this.mesh.geometry.applyMatrix4(shear);
    this.#lean = degrees;
  }

  update(seconds) {
    this.mesh.position.set(
      -7 + Math.sin(seconds * 0.5) * 0.5,
      7 + Math.sin(seconds * 0.8) * 0.3,
      4 + Math.cos(seconds * 0.5) * 0.5,
    );
    this.mesh.rotation.y = -1.5 + Math.sin(seconds * 0.3) * 0.1;
  }
}
