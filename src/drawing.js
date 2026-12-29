import { Raycaster, Vector2 } from 'three';
import { paintMark } from './brush.js';

// Bounds on the time between two pointer events, to keep the speed sensible:
// a pause before moving on shouldn't count as moving slowly.
const MIN_SECONDS = 0.004;
const MAX_SECONDS = 0.032;
/** How long a finger's first moves wait, in ms, in case a second finger follows to move the camera. */
const TOUCH_DELAY = 90;

/** Turns pointer input on the canvas into tool changes and strokes on the paper. */
export function enableDrawing({ canvas, camera, paper, layers, toolbox, flipbook, replay }) {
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

  /** Draws through a list of UVs, ending at a point in the scene. */
  function draw(path, point, seconds) {
    const speed = toolbox.active.move(point, seconds);
    for (let i = 1; i < path.length; i++) {
      const mark = { from: path[i - 1], to: path[i], speed, seconds: seconds / (path.length - 1) };
      stroke.marks.push(mark);
      paintMark(stroke.layer, stroke.ink, mark);
    }
    layers.markPainted();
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
    // The tools are busy during a replay: a click only stops it.
    if (replay.mode) return replay.stop();

    aim(event);
    if (toolbox.handleClick(raycaster) || !toolbox.active) return;

    const hit = hitPaper(event);
    if (!hit) return;
    flipbook.pause();
    canvas.setPointerCapture(event.pointerId);
    toolbox.active.press(hit.point);

    const layer = layers.active;
    const { ink } = toolbox.active;
    const marks = [];
    layer.strokes.push({ ink, marks });
    stroke = { pointerId: event.pointerId, uv: hit.uv, time: event.timeStamp, layer, ink, marks };
    stroke.held = event.pointerType === 'touch' ? { until: event.timeStamp + TOUCH_DELAY, path: [] } : null;
  });

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== stroke?.pointerId) return;

    const hit = hitPaper(event);
    if (!hit) {
      stroke.uv = null;
      stroke.held = null;
      return;
    }

    if (stroke.held && event.timeStamp < stroke.held.until) {
      stroke.held.path.push(hit.uv);
      stroke.held.point = hit.point;
      return;
    }

    const seconds = Math.min(Math.max((event.timeStamp - stroke.time) / 1000, MIN_SECONDS), MAX_SECONDS);
    stroke.time = event.timeStamp;

    if (stroke.uv) {
      // Browsers merge fast pointer moves; the originals give smoother curves.
      const between = (event.getCoalescedEvents?.() ?? []).slice(0, -1);
      const held = stroke.held?.path ?? [];
      const path = [stroke.uv, ...held, ...between.map((e) => hitPaper(e)?.uv).filter(Boolean), hit.uv];
      draw(path, hit.point, seconds);
    } else {
      // Back on the paper: continue from here instead of joining the two ends.
      toolbox.active.press(hit.point);
    }
    stroke.held = null;
    stroke.uv = hit.uv;
  });

  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerId !== stroke?.pointerId) return;
    // A quick flick can be over before its first moves were drawn.
    const { held, uv } = stroke;
    if (held?.path.length && uv) draw([uv, ...held.path], held.point, MAX_SECONDS);
    endStroke();
  });
  canvas.addEventListener('pointercancel', endStroke);
}
