import * as THREE from 'three';
import { DESK_Y } from './desk.js';

/*
 * The yellow cup, and what stands in it. The tools are in the size of the pens' model, with
 * their tips `TIP` above their origin, as the pens'.
 */
const CUP = { radius: 0.56, height: 0.92, wall: 0.06 };

const round = (outline, options, smooth = 48) =>
  new THREE.Mesh(
    new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), smooth),
    new THREE.MeshStandardMaterial(options),
  );
const lift = (tip, ...parts) => {
  const group = new THREE.Group().add(...parts);
  for (const part of parts) part.position.y += tip;
  return group;
};

export function createCup({ x, z }) {
  const { radius, height, wall } = CUP;
  const cup = round(
    [
      [0, 0],
      [radius * 0.86, 0],
      [radius * 0.93, 0.05],
      [radius, height - 0.03],
      [radius - wall / 2, height],
      [radius - wall, height - 0.03],
      [radius * 0.86, wall],
      [0, wall],
    ],
    { color: 0xf2bd3a, roughness: 0.4, side: THREE.DoubleSide },
  );
  cup.position.set(x, DESK_Y, z);
  return cup;
}

/** A round paint brush. Its hair takes on the colour of the paint towards the tip. */
export function createBrush(tip) {
  const hair = round([[0, 0], [0.05, 0.12], [0.16, 0.42], [0.21, 0.72], [0.18, 1.02]], { vertexColors: true, roughness: 0.85 });
  const { position } = hair.geometry.attributes;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  hair.geometry.setAttribute('color', colors);
  const brown = new THREE.Color(0x7d4f2b);

  const mesh = lift(
    tip,
    hair,
    round([[0.18, 1], [0.2, 1.04], [0.2, 1.12], [0.17, 1.15], [0.19, 1.2], [0.17, 1.26], [0.16, 1.78]], { color: 0xc4c9cf, metalness: 0.75, roughness: 0.3 }),
    round([[0.16, 1.76], [0.2, 1.95], [0.25, 2.5], [0.2, 3.3], [0.11, 4.6], [0.08, 5.4], [0.1, 5.7], [0.06, 5.85], [0, 5.9]], { color: 0xe8402a, roughness: 0.25 }),
  );
  function tint(color) {
    const paint = new THREE.Color(color);
    const mixed = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      mixed.copy(paint).lerp(brown, THREE.MathUtils.smoothstep(position.getY(i), 0.4, 0.75));
      colors.setXYZ(i, mixed.r, mixed.g, mixed.b);
    }
    colors.needsUpdate = true;
  }
  return { mesh, tint };
}

export function createMarker(tip) {
  const white = { color: 0xeff1f3, roughness: 0.35 };
  const nib = round([[0, 0], [0.06, 0.01], [0.13, 0.12], [0.15, 0.45]], { roughness: 0.7 });
  const body = round([[0.42, 1.08], [0.42, 3.55]], { roughness: 0.4 });
  const mesh = lift(
    tip,
    nib,
    round([[0.15, 0.4], [0.22, 0.4], [0.24, 0.75]], { color: 0x23262b, roughness: 0.5 }),
    round([[0.24, 0.72], [0.36, 0.78], [0.43, 0.98], [0.43, 1.1]], white),
    body,
    round([[0.43, 3.53], [0.45, 3.55], [0.44, 4.75], [0.4, 4.85], [0, 4.87]], white),
  );
  return { mesh, tint: (color) => [nib, body].forEach(({ material }) => material.color.set(color)) };
}

/** A wax crayon in its paper, which has the same colour, only darker. */
export function createCrayon(tip) {
  const wax = [
    round([[0, 0], [0.1, 0.01], [0.13, 0.06], [0.3, 0.9], [0.3, 1.0]], { roughness: 0.55 }),
    round([[0.3, 4.15], [0.3, 4.5], [0.25, 4.58], [0, 4.6]], { roughness: 0.55 }),
  ];
  const paper = round([[0.3, 0.98], [0.345, 1], [0.345, 4.15], [0.3, 4.17]], { roughness: 0.8 });
  const stripes = [1.18, 3.85].map((y) => round([[0.35, y], [0.35, y + 0.13]], { roughness: 0.8 }));
  const mesh = lift(tip, ...wax, paper, ...stripes);
  function tint(color) {
    for (const { material } of wax) material.color.set(color);
    paper.material.color.set(color).multiplyScalar(0.86);
    for (const { material } of stripes) material.color.set(color).multiplyScalar(0.3);
  }
  return { mesh, tint };
}

/** How long the tools are, from tip to end. */
export const LENGTHS = { brush: 5.9, marker: 4.87, crayon: 4.6 };
