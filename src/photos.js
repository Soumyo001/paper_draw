import * as THREE from 'three';
import { DESK_Y } from './desk.js';
import { say } from './message.js';
import { loadPicture } from './plates.js';
import { DRAWER } from './things.js';

/** The prints lie on the chest: how high that is, and each print's place and turn. */
const CHEST_HEIGHT = 0.53;
const PRINTS = [
  { x: -0.12, z: 0.06, turn: 0.35, colors: ['#7fb4d8', '#e8c98f', '#c98d4d'] },
  { x: 0.1, z: -0.04, turn: -0.2, colors: ['#f2b28a', '#d9705a', '#7c4a63'] },
  { x: 0, z: 0, turn: 0.08, colors: ['#9fd0ea', '#5e9e6e', '#3f7a55'] },
];
/** More at once would be glued on top of each other. */
const MAX_FILES = 8;

/** A small landscape with a white border. */
function createPrint({ colors: [sky, back, front] }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 192 });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fcfaf5';
  ctx.fillRect(0, 0, 256, 192);
  ctx.beginPath();
  ctx.rect(14, 14, 228, 164);
  ctx.clip();
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 192);
  const circle = (color, x, y, radius) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  circle('#fff3c4', 186, 58, 18);
  circle(back, 80, 220, 122);
  circle(front, 200, 262, 142);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const paper = new THREE.MeshStandardMaterial({ color: 0xf4f1ea });
  const top = new THREE.MeshStandardMaterial({ map, roughness: 0.35 });
  return new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.012, 0.79), [paper, paper, top, paper, paper, paper]);
}

/** A few prints on the chest. A click on them lets people choose photos of their own. */
export class Photos {
  group = new THREE.Group();
  #choose;

  /** `choose` is called when they are clicked. */
  constructor(choose) {
    this.#choose = choose;
    PRINTS.forEach((print, i) => {
      const mesh = createPrint(print);
      mesh.position.set(print.x, 0.01 + i * 0.016, print.z);
      mesh.rotation.y = print.turn;
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    });
    this.group.position.set(DRAWER.x, DESK_Y + CHEST_HEIGHT, DRAWER.z);
    this.group.rotation.y = DRAWER.turn;
  }

  #isHit(raycaster) {
    return raycaster.intersectObject(this.group).length > 0;
  }

  handleClick(raycaster) {
    if (!this.#isHit(raycaster)) return false;
    this.#choose();
    return true;
  }

  /** What `hints.js` should know about. */
  get things() {
    return [{ isHit: (raycaster) => this.#isHit(raycaster), text: () => 'Photos: click to lay one of yours on the paper, or drop one anywhere' }];
  }
}

/** Lets people choose photos, drop them onto the desk, or paste them. `pointAt` tells where on the paper an event was. */
export function enablePhotos({ loose, replay, pointAt }) {
  const input = document.querySelector('#photo-file');

  async function lay(files, point) {
    const pictures = [...files].slice(0, MAX_FILES);
    if (pictures.length === 0) return;
    replay.stop();
    try {
      for (const [i, file] of pictures.entries()) {
        const photo = await loadPicture(file);
        // As if they were thrown onto the table. Each glues down the one before.
        const at = point ?? { x: 0, z: 0 };
        await loose.layPhoto(photo, { x: at.x + i * 0.5, z: at.z + i * 0.3, angle: i * 7 });
      }
      say('Drag the photo where you want it, turn it or change its size, then glue it down.', 7);
    } catch (error) {
      console.error(error);
      say(error.message);
    }
  }

  input.addEventListener('change', () => {
    const files = [...input.files];
    // The same photo can be chosen again.
    input.value = '';
    lay(files);
  });

  const hasFiles = ({ dataTransfer }) => dataTransfer.types.includes('Files');
  // Without this, the browser would leave the page and open the file.
  window.addEventListener('dragover', (event) => hasFiles(event) && event.preventDefault());
  window.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (!document.body.classList.contains('in-menu')) lay(event.dataTransfer.files, pointAt(event));
  });
  window.addEventListener('paste', ({ clipboardData }) => {
    if (!document.body.classList.contains('in-menu')) lay(clipboardData.files);
  });
}
