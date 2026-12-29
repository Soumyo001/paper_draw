import * as THREE from 'three';
import { DirtyTiles } from './tiles.js';
import { fadeShine, paintShine } from './wet.js';

const WIDTH = 10;
const HEIGHT = 7;
/** Size of the sheet in the scene. */
export const SHEET = { width: WIDTH, height: HEIGHT };
const GHOST_OPACITY = 0.2;
/** Seconds between updates of the shine of drying ink. */
const SHINE_INTERVAL = 0.12;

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
  #tiles = new DirtyTiles(RESOLUTION, 8, 6);
  #tileCtx = Object.assign(document.createElement('canvas'), this.#tiles.size).getContext('2d');
  #uploader;
  #ghost = null;
  #nextShine = 0;

  /** `uploader` replaces parts of a texture; see `stage.js`. */
  constructor(image, layers, uploader) {
    this.#uploader = uploader;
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

    layers.addEventListener('paint', ({ mark }) => (mark ? this.#tiles.add(mark) : this.#tiles.addAll()));
  }

  /**
   * Brings the texture up to date, at most once per frame and only where it changed.
   * The `ghost` layer, if any, shows through faintly. A `replay` canvas is shown
   * instead of the layers; `replayed` are the marks that were just painted on it.
   */
  update({ ghost, replay, replayed }) {
    const { active } = this.#layers;
    const shown = replay ?? active.canvas;
    if (ghost !== this.#ghost || shown !== this.#shown) this.#tiles.addAll();
    this.#ghost = ghost;
    this.#shown = shown;
    for (const mark of replayed) this.#tiles.add(mark);
    if (!replay) this.#updateShine(active);

    const tiles = this.#tiles.take();
    if (tiles === 'all') {
      this.#compose(this.#ctx, 0, 0);
      this.#texture.needsUpdate = true;
      return;
    }
    if (tiles.length === 0) return;
    for (const { x, y } of tiles) {
      this.#compose(this.#tileCtx, x, y);
      this.#uploader.upload(this.#texture, this.#tileCtx.canvas, x, y);
    }
    this.#uploader.finish(this.#texture);
  }

  #updateShine(layer) {
    const now = performance.now() / 1000;
    if (layer.wet.length === 0 || now < this.#nextShine) return;
    this.#nextShine = now + SHINE_INTERVAL;
    for (const line of fadeShine(layer, now)) this.#tiles.add(line.mark);
  }

  /** Paints what the sheet shows, with (x, y) in the top left corner of the canvas. */
  #compose(ctx, x, y) {
    ctx.drawImage(this.#background, -x, -y);
    if (this.#ghost) {
      ctx.globalAlpha = GHOST_OPACITY;
      ctx.drawImage(this.#ghost.canvas, -x, -y);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(this.#shown, -x, -y);
    const { active } = this.#layers;
    if (this.#shown === active.canvas) paintShine(ctx, active, x, y);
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
