import { TextureLoader } from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const base = import.meta.env.BASE_URL;
/** A connection that was lost for a moment is often back after this long, in ms. */
const PAUSES = [500, 2000];

/** Thrown when a file can't be downloaded. */
export class MissingFile extends Error {}

/** Downloads a file, and tries again before giving up. */
async function load(loader, file) {
  for (const pause of [...PAUSES, null]) {
    try {
      return await loader.loadAsync(file);
    } catch (cause) {
      if (pause === null) throw new MissingFile(`${file} could not be downloaded`, { cause });
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
}

/** Loads everything the scene needs, in parallel. */
export async function loadAssets() {
  const gltf = new GLTFLoader().setPath(base);
  const textures = new TextureLoader().setPath(base);
  const fonts = new FontLoader().setPath(base);

  const [paper, color, normal, roughness, font, holder, pen, eraser] = await Promise.all([
    load(textures, 'paper.jpg'),
    load(textures, 'desk/color.jpg'),
    load(textures, 'desk/normal.jpg'),
    load(textures, 'desk/roughness.jpg'),
    load(fonts, 'fonts/helvetiker_regular.typeface.json'),
    load(gltf, 'pen_holder2.glb'),
    load(gltf, 'pen.glb'),
    load(gltf, 'eraser.glb'),
  ]);

  return {
    paperImage: paper.image,
    desk: { color, normal, roughness },
    font,
    holder: holder.scene,
    pen: pen.scene,
    eraser: eraser.scene,
  };
}
