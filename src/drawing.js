import { Raycaster, Vector2 } from 'three';

// Bounds on the time between two pointer events, to keep the speed sensible:
// a pause before moving on shouldn't count as moving slowly.
const MIN_SECONDS = 0.004;
const MAX_SECONDS = 0.032;

/** Turns pointer input on the canvas into tool changes and strokes on the paper. */
export function enableDrawing({ canvas, camera, paper, layers, toolbox, flipbook }) {
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  /** The stroke in progress: `uv` is null while the pointer is off the paper. */
  let stroke = null;

  function aim({ clientX, clientY }) {
    pointer.set((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
  }

  function hitPaper(event) {
    aim(event);
    return raycaster.intersectObject(paper.mesh)[0];
  }

  function endStroke() {
    if (!stroke) return;
    stroke = null;
    toolbox.active?.release();
  }

  canvas.addEventListener('pointerdown', (event) => {
    // A second finger means the user is moving the camera.
    if (!event.isPrimary) return endStroke();
    if (event.button !== 0) return;

    aim(event);
    if (toolbox.handleClick(raycaster) || !toolbox.active) return;

    const hit = hitPaper(event);
    if (!hit) return;
    flipbook.pause();
    canvas.setPointerCapture(event.pointerId);
    toolbox.active.press(hit.point);
    stroke = { pointerId: event.pointerId, uv: hit.uv, time: event.timeStamp };
  });

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== stroke?.pointerId) return;

    const hit = hitPaper(event);
    if (!hit) {
      stroke.uv = null;
      return;
    }

    const seconds = Math.min(Math.max((event.timeStamp - stroke.time) / 1000, MIN_SECONDS), MAX_SECONDS);
    stroke.time = event.timeStamp;

    if (stroke.uv) {
      // Browsers merge fast pointer moves; the originals give smoother curves.
      const between = (event.getCoalescedEvents?.() ?? []).slice(0, -1);
      const path = [stroke.uv, ...between.map((e) => hitPaper(e)?.uv).filter(Boolean), hit.uv];
      toolbox.active.move(layers.active, path, hit.point, seconds);
      layers.markPainted();
    } else {
      // Back on the paper: continue from here instead of joining the two ends.
      toolbox.active.press(hit.point);
    }
    stroke.uv = hit.uv;
  });

  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerId === stroke?.pointerId) endStroke();
  });
  canvas.addEventListener('pointercancel', endStroke);
}
