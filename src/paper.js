import * as THREE from 'three';
import { LAMP_RADIUS } from './lamp.js';
import { bumpOf } from './relief.js';
import { createSurface } from './surface.js';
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
/** The parts in which drawings are updated. */
export const TILES = { columns: 8, rows: 6 };

/** The point in the scene at a UV coordinate of the sheet. */
export const uvToPoint = ({ x, y }) => new THREE.Vector3((x - 0.5) * WIDTH, 0, (0.5 - y) * HEIGHT);

/** The other way round. */
export const pointToUv = ({ x, z }) => new THREE.Vector2(x / WIDTH + 0.5, 0.5 - z / HEIGHT);

/** The sheet of paper, textured with a picture of paper and the active layer on top. */
export class Paper {
  #image;
  #layers;
  #shown = null;
  #background;
  #ctx;
  #texture;
  #tiles = new DirtyTiles(RESOLUTION, TILES);
  #tileCtx = createSurface(this.#tiles.size).ctx;
  #uploader;
  #ghost = null;
  #under = [];
  #nextShine = 0;
  #secret = null;
  #secretCtx = null;
  #secretTiles = new DirtyTiles(RESOLUTION, TILES);
  #uniforms = {
    /** Where the UV lamp shines, as a UV coordinate, and how brightly. */
    lamp: { value: new THREE.Vector3() },
    secretInk: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255])) },
  };

  /** `uploader` replaces parts of a texture; see `stage.js`. */
  constructor(image, layers, uploader) {
    this.#uploader = uploader;
    this.#image = image;
    this.#layers = layers;

    // The picture is large, so it is scaled down once instead of on every repaint.
    const background = createSurface(RESOLUTION);
    this.#background = background.canvas;
    background.ctx.drawImage(image, 0, 0, RESOLUTION.width, RESOLUTION.height);

    const { canvas, ctx } = createSurface(RESOLUTION);
    this.#ctx = ctx;
    this.#texture = new THREE.CanvasTexture(canvas);
    this.#texture.colorSpace = THREE.SRGBColorSpace;
    this.#texture.anisotropy = 8;

    const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT);
    /** The sheet that is drawn on. */
    this.mesh = new THREE.Mesh(geometry, this.#createMaterial());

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

    layers.addEventListener('paint', ({ mark }) => {
      for (const tiles of [this.#tiles, this.#secretTiles]) mark ? tiles.add(mark) : tiles.addAll();
    });
  }

  /** The drawing on paper. In the light of the UV lamp it goes dark, and secret ink glows. */
  #createMaterial() {
    const material = new THREE.MeshStandardMaterial({ map: this.#texture, roughness: 0.95 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.#uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 lamp;\nuniform sampler2D secretInk;')
        .replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          const vec2 sheet = vec2(${WIDTH.toFixed(1)}, ${HEIGHT.toFixed(1)});
          const float radius = ${LAMP_RADIUS.toFixed(2)};
          float light = lamp.z * (1.0 - smoothstep(radius * 0.6, radius, distance(vMapUv * sheet, lamp.xy * sheet)));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.2, 0.1, 0.42), light);
          totalEmissiveRadiance += light * (vec3(0.05, 0.01, 0.16) + texture2D(secretInk, vMapUv).rgb * 1.3);
          `,
        );
    };
    return material;
  }

  /**
   * Brings the texture up to date, at most once per frame and only where it changed.
   * The `ghost` layer, if any, shows through faintly. A `replay` canvas is shown
   * instead of the layers; `replayed` are the marks that were just painted on it.
   * The `lamp` shows secret ink where it shines. Things `under` the paper make bumps in it.
   */
  update({ ghost, replay, replayed, lamp, under }) {
    const { active } = this.#layers;
    const shown = replay ?? active.canvas;
    if (ghost !== this.#ghost || shown !== this.#shown) this.#tiles.addAll();
    if (under.length !== this.#under.length || under.some((thing, i) => thing !== this.#under[i])) this.#tiles.addAll();
    this.#under = under;
    this.#ghost = ghost;
    this.#shown = shown;
    for (const mark of replayed) this.#tiles.add(mark);
    if (!replay) this.#updateShine(active);

    this.#sync(this.#texture, this.#ctx, this.#tiles, this.#compose);
    this.#updateLamp(lamp, replay ? null : active.secret);
  }

  /** Repaints and uploads the tiles of a texture that have changed. */
  #sync(texture, ctx, dirtyTiles, compose) {
    const tiles = dirtyTiles.take();
    if (tiles === 'all') {
      compose(ctx, 0, 0);
      texture.needsUpdate = true;
      return;
    }
    if (tiles.length === 0) return;
    for (const { x, y } of tiles) {
      compose(this.#tileCtx, x, y);
      this.#uploader.upload(texture, this.#tileCtx.canvas, x, y);
    }
    this.#uploader.finish(texture);
  }

  /** Lights the paper with the UV lamp. Secret ink is only uploaded while it can be seen. */
  #updateLamp({ point, power }, secret) {
    this.#uniforms.lamp.value.set(point.x / WIDTH + 0.5, 0.5 - point.z / HEIGHT, power);
    if (power === 0) return;
    if (secret !== this.#secret) this.#secretTiles.addAll();
    this.#secret = secret;

    if (!this.#secretCtx) {
      if (!secret) return;
      const { canvas, ctx } = createSurface(RESOLUTION);
      this.#secretCtx = ctx;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      this.#uniforms.secretInk.value = texture;
    }
    this.#sync(this.#uniforms.secretInk.value, this.#secretCtx, this.#secretTiles, this.#composeSecret);
  }

  #updateShine(layer) {
    const now = performance.now() / 1000;
    if (layer.wet.length === 0 || now < this.#nextShine) return;
    this.#nextShine = now + SHINE_INTERVAL;
    for (const line of fadeShine(layer, now)) this.#tiles.add(line.mark);
  }

  /** Paints what the sheet shows, with (x, y) in the top left corner of the canvas. */
  #compose = (ctx, x, y) => {
    ctx.drawImage(this.#background, -x, -y);
    for (const thing of this.#under) {
      const bump = bumpOf(thing.name);
      ctx.drawImage(bump, Math.round(thing.x - bump.width / 2) - x, Math.round(thing.y - bump.height / 2) - y);
    }
    if (this.#ghost) {
      ctx.globalAlpha = GHOST_OPACITY;
      ctx.drawImage(this.#ghost.canvas, -x, -y);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(this.#shown, -x, -y);
    const { active } = this.#layers;
    if (this.#shown === active.canvas) paintShine(ctx, active, x, y);
  };

  /** Paints the secret ink as light on black. */
  #composeSecret = (ctx, x, y) => {
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (this.#secret) ctx.drawImage(this.#secret.canvas, -x, -y);
  };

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
