import * as THREE from 'three';

const WIDTH = 10;
const HEIGHT = 7;

/** Pixel size of a drawing. It has the sheet's proportions, so ink isn't stretched. */
export const RESOLUTION = { width: 2048, height: Math.round((2048 * HEIGHT) / WIDTH) };

/** The sheet of paper, textured with the paper photo and the active layer on top. */
export class Paper {
  #image;
  #layers;
  #background;
  #ctx;
  #texture;
  #dirty = true;

  constructor(image, layers) {
    this.#image = image;
    this.#layers = layers;

    // The photo is large, so it is scaled down once instead of on every repaint.
    this.#background = Object.assign(document.createElement('canvas'), RESOLUTION);
    this.#background.getContext('2d').drawImage(image, 0, 0, RESOLUTION.width, RESOLUTION.height);

    const canvas = Object.assign(document.createElement('canvas'), RESOLUTION);
    this.#ctx = canvas.getContext('2d');
    this.#texture = new THREE.CanvasTexture(canvas);

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, HEIGHT),
      new THREE.MeshStandardMaterial({ map: this.#texture }),
    );
    this.mesh.rotation.x = -Math.PI / 2;

    layers.addEventListener('paint', () => (this.#dirty = true));
  }

  /** Uploads the drawing to the GPU, at most once per frame and only if it changed. */
  update() {
    if (!this.#dirty) return;
    this.#dirty = false;
    this.#ctx.drawImage(this.#background, 0, 0);
    this.#ctx.drawImage(this.#layers.active.canvas, 0, 0);
    this.#texture.needsUpdate = true;
  }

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
