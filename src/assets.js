import { TextureLoader } from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const base = import.meta.env.BASE_URL;

/** Loads everything the scene needs, in parallel. */
export async function loadAssets() {
  const gltf = new GLTFLoader().setPath(base);
  const textures = new TextureLoader().setPath(base);

  const [paper, color, normal, roughness, font, holder, pen, eraser] = await Promise.all([
    textures.loadAsync('paper.jpg'),
    textures.loadAsync('desk/color.jpg'),
    textures.loadAsync('desk/normal.jpg'),
    textures.loadAsync('desk/roughness.jpg'),
    new FontLoader().setPath(base).loadAsync('fonts/helvetiker_regular.typeface.json'),
    gltf.loadAsync('pen_holder2.glb'),
    gltf.loadAsync('pen.glb'),
    gltf.loadAsync('eraser.glb'),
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
