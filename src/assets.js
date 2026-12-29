import { TextureLoader } from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const base = import.meta.env.BASE_URL;

/** Loads everything the scene needs, in parallel. */
export async function loadAssets() {
  const gltf = new GLTFLoader().setPath(base);

  const [paper, font, holder, pen, eraser] = await Promise.all([
    new TextureLoader().setPath(base).loadAsync('paper.jpg'),
    new FontLoader().setPath(base).loadAsync('fonts/helvetiker_regular.typeface.json'),
    gltf.loadAsync('pen_holder2.glb'),
    gltf.loadAsync('pen.glb'),
    gltf.loadAsync('eraser.glb'),
  ]);

  return {
    paperImage: paper.image,
    font,
    holder: holder.scene,
    pen: pen.scene,
    eraser: eraser.scene,
  };
}
