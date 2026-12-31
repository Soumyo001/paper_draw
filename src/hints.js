import * as THREE from 'three';
import { say } from './message.js';
import { isWet } from './wet.js';

/**
 * Explains the things on the desk: a label when the mouse is over one, and a message the
 * first time something can be done that nobody would guess.
 *
 * `things` are `{ object, text }`, where `text` is a function that returns the label. Those that
 * don't stay in one place have `isHit`, which takes a ray, instead of an object. `reading` returns
 * what the ruler or the compass shows, while it's in use.
 */
export function setupHints({ canvas, camera, paper, things, toolbox, layers, reading }) {
  const label = document.querySelector('#hint');
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  // Testing boxes is much cheaper than testing the thousands of wires of the pen holder.
  const movable = things.filter(({ isHit }) => isHit);
  const targets = things.filter(({ object }) => object).map(({ object, text }) => {
    // Nothing has been rendered yet, so objects don't know where the groups they are in stand.
    object.updateWorldMatrix(true, true);
    return { box: new THREE.Box3().setFromObject(object), text };
  });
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
    return movable.find(({ isHit }) => isHit(raycaster)) ?? nearest;
  }

  /** Wet ink, or a thing under the paper, is worth a label too, when there is no tool in hand. */
  function findOnPaper() {
    if (toolbox.active) return null;
    const hit = raycaster.intersectObject(paper.mesh)[0];
    if (!hit) return null;
    if (isWet(layers.active, hit.uv, performance.now() / 1000)) return wetInk;
    return toolbox.thingUnder(hit.uv) ? somethingUnder : null;
  }
  const wetInk = { text: () => 'Wet ink: hold the mouse button and rub to smudge it', cursor: 'grab' };

  const somethingUnder = { text: () => 'Something is under the paper: shade over it with the pencil or a crayon, or click to take it out' };

  function show(text, { clientX, clientY }) {
    label.hidden = false;
    label.textContent = text;
    label.style.translate = `${clientX}px ${clientY}px`;
  }

  canvas.addEventListener('pointermove', (event) => {
    const measured = reading();
    if (measured) return show(measured, event);
    // While a tool replaces the cursor, the user is busy on the paper.
    const free = event.pointerType === 'mouse' && event.buttons === 0 && canvas.style.cursor !== 'none';
    const thing = free ? (findThing(event) ?? findOnPaper()) : null;
    label.hidden = !thing;
    if (!thing) return;
    canvas.style.cursor = thing.cursor ?? 'pointer';
    show(thing.text(), event);
  });
  for (const type of ['pointerdown', 'pointerup', 'pointerleave']) {
    canvas.addEventListener(type, () => (label.hidden = true));
  }

  // What nobody would guess: how things get under the paper, and what they are good for.
  const tips = {
    holding: 'Click the paper to slip it underneath.',
    under: 'Take the pencil or a crayon and shade over it with quick strokes.',
  };
  toolbox.addEventListener('change', () => {
    const now = toolbox.under.length > 0 ? 'under' : toolbox.holdsThing && 'holding';
    if (tips[now]) say(tips[now]);
    delete tips[now];
  });

  let explained = false;
  toolbox.addEventListener('change', () => {
    const wet = layers.active.wet.some(({ secret, erased }) => !secret && !erased);
    if (explained || toolbox.active || !wet) return;
    explained = true;
    say('The ink is still wet. Drag over it to smudge it.');
  });
}
