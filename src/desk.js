import * as THREE from 'three';

/** Height of the desk's surface; the top sheet of paper lies at 0. */
export const DESK_Y = -0.03;

const SIZE = 200;
/** World units covered by one repeat of the wood texture. */
const GRAIN_SIZE = 14;

/** The wooden desk. It fades into the background before its edges show. */
export function createDesk({ color, normal, roughness }) {
  for (const texture of [color, normal, roughness]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.setScalar(SIZE / GRAIN_SIZE);
    texture.rotation = Math.PI / 2;
    texture.anisotropy = 8;
  }
  color.colorSpace = THREE.SRGBColorSpace;

  const desk = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE, SIZE),
    new THREE.MeshStandardMaterial({ map: color, normalMap: normal, roughnessMap: roughness }),
  );
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = DESK_Y;
  desk.receiveShadow = true;
  return desk;
}
