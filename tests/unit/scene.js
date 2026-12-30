import { Raycaster, Vector3 } from 'three';
import { loadAssets } from '../../src/assets.js';
import { Mixture } from '../../src/mixture.js';
import { Shelf } from '../../src/shelf.js';
import { Toolbox } from '../../src/tools.js';

export async function createToolbox(mixture = new Mixture()) {
  const toolbox = new Toolbox(await loadAssets(), mixture, new Shelf(mixture).well);
  toolbox.group.updateMatrixWorld(true);
  return toolbox;
}

/** A ray that goes straight down at a place on the desk. */
export const rayAt = (x, z) => new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0));

