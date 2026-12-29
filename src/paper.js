import * as THREE from 'three';
import { dry, paintShine } from './wet.js';

const WIDTH = 10;
const HEIGHT = 7;
const GHOST_OPACITY = 0.2;
/** How often the shine of drying ink is updated, per second. */
const SHINE_RATE = 15;

/** Blank sheets underneath, each turned a little so their corners peek out. */
const SPARE_SHEETS = [
  { y: -0.01, angle: 0.025 },
  { y: -0.02, angle: -0.035 },
];

/** Pixel size of a drawing. It has the sheet's proportions, so ink isn't stretched. */
export const RESOLUTION = { width: 2048, height: Math.round((2048 * HEIGHT) / WIDTH) };

/** The point in the scene at a UV coordinate of the sheet. */
export const uvToPoint = ({ x, y }) => new THREE.Vector3((x - 0.5) * WIDTH, 0, (0.5 - y) * HEIGHT);

/** The sheet of paper, textured with the paper photo and the active layer on top. */
export class Paper {
  #image;
  #layers;
  #shown = null;
  #background;
  #ctx;
  #texture;
  #dirty = true;
  #ghost = null;
  #shine = null;

  constructor(image, layers) {
    this.#image = image;
    this.#layers = layers;

    // The photo is large, so it is scaled down once instead of on every repaint.
    this.#background = Object.assign(document.createElement('canvas'), RESOLUTION);
    this.#background.getContext('2d').drawImage(image, 0, 0, RESOLUTION.width, RESOLUTION.height);

    const canvas = Object.assign(document.createElement('canvas'), RESOLUTION);
    this.#ctx = canvas.getContext('2d');
    this.#texture = new THREE.CanvasTexture(canvas);
    this.#texture.colorSpace = THREE.SRGBColorSpace;
    this.#texture.anisotropy = 8;

    const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT);
    /** The sheet that is drawn on. */
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: this.#texture, roughness: 0.95 }));

    const blank = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.95 });
    const spares = SPARE_SHEETS.map(({ y, angle }) => {
      const sheet = new THREE.Mesh(geometry, blank);
      sheet.position.y = y;
      sheet.rotation.z = angle;
      return sheet;
    });

    this.group = new THREE.Group().add(this.mesh, ...spares);
    for (const sheet of this.group.children) {
      sheet.rotation.x = -Math.PI / 2;
      sheet.castShadow = true;
      sheet.receiveShadow = true;
    }

    layers.addEventListener('paint', () => (this.#dirty = true));
  }

  /**
   * Uploads the drawing to the GPU, at most once per frame and only if it changed.
   * The `ghost` layer, if any, shows through faintly. A `replay` canvas is shown
   * instead of the layers and is taken to change every frame.
   */
  update({ ghost, replay }) {
    const { active } = this.#layers;
    const shown = replay ?? active.canvas;
    const now = performance.now() / 1000;
    const shine = !replay && dry(active, now) ? Math.floor(now * SHINE_RATE) : null;
    if (!this.#dirty && !replay && ghost === this.#ghost && shown === this.#shown && shine === this.#shine) return;
    this.#shine = shine;
    this.#dirty = false;
    this.#ghost = ghost;
    this.#shown = shown;
    this.#ctx.drawImage(this.#background, 0, 0);
    if (ghost && !replay) {
      this.#ctx.globalAlpha = GHOST_OPACITY;
      this.#ctx.drawImage(ghost.canvas, 0, 0);
      this.#ctx.globalAlpha = 1;
    }
    this.#ctx.drawImage(shown, 0, 0);
    if (shine !== null) paintShine(this.#ctx, active, now);
    this.#texture.needsUpdate = true;
  }

  /** Paints a layer on paper onto any 2D canvas. */
  drawPage = (ctx, layer, width, height) => {
    ctx.drawImage(this.#background, 0, 0, width, height);
    ctx.drawImage(layer.canvas, 0, 0, width, height);
  };

  /** Renders the active layer on paper to an image file. */
  async toBlob(type, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = RESOLUTION.width * scale;
    canvas.height = RESOLUTION.height * scale;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(this.#image, 0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.#layers.active.canvas, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 1));
    if (!blob) throw new Error('This browser cannot create an image that large. Try a smaller scale.');
    return blob;
  }
}
