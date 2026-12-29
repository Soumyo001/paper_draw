import * as THREE from 'three';

const MESSAGE_SECONDS = 5;

/**
 * Explains the things on the desk: a label when the mouse is over one, and a message the
 * first time something can be done that nobody would guess.
 *
 * `things` are `{ object, text }`, where `text` is a function that returns the label.
 */
export function setupHints({ canvas, camera, things, toolbox, layers }) {
  const label = document.querySelector('#hint');
  const message = document.querySelector('#message');
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  // Testing boxes is much cheaper than testing the thousands of wires of the pen holder.
  const targets = things.map(({ object, text }) => ({ box: new THREE.Box3().setFromObject(object), text }));
  const spot = new THREE.Vector3();

  function findThing({ clientX, clientY }) {
    pointer.set((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
    let nearest = null;
    let distance = Infinity;
    for (const target of targets) {
      if (!raycaster.ray.intersectBox(target.box, spot)) continue;
      const away = raycaster.ray.origin.distanceTo(spot);
      if (away < distance) [nearest, distance] = [target, away];
    }
    return nearest;
  }

  canvas.addEventListener('pointermove', (event) => {
    // While a tool replaces the cursor, the user is busy on the paper.
    const free = event.pointerType === 'mouse' && event.buttons === 0 && canvas.style.cursor !== 'none';
    const thing = free ? findThing(event) : null;
    label.hidden = !thing;
    if (!thing) return;
    canvas.style.cursor = 'pointer';
    label.textContent = thing.text();
    label.style.translate = `${event.clientX}px ${event.clientY}px`;
  });
  for (const type of ['pointerdown', 'pointerleave']) {
    canvas.addEventListener(type, () => (label.hidden = true));
  }

  let explained = false;
  toolbox.addEventListener('change', () => {
    const wet = layers.active.wet.some(({ secret, erased }) => !secret && !erased);
    if (explained || toolbox.active || !wet) return;
    explained = true;
    message.textContent = 'The ink is still wet. Rub it to smudge it.';
    message.hidden = false;
    setTimeout(() => (message.hidden = true), MESSAGE_SECONDS * 1000);
  });
}
