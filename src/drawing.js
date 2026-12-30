import { Raycaster, Vector2 } from 'three';
import { paintMark } from './brush.js';
import { say } from './message.js';
import { RESOLUTION } from './paper.js';
import { Smoother } from './smooth.js';
import { isPaint } from './paint.js';
import { isPencil } from './pencil.js';
import { addWetInk, isWet, rub, wipeWetInk } from './wet.js';

// Bounds on the time between two pointer events, to keep the speed sensible:
// a pause before moving on shouldn't count as moving slowly.
const MIN_SECONDS = 0.004;
const MAX_SECONDS = 0.032;
/** How long a finger's first moves wait, in ms, in case a second finger follows to move the camera. */
const TOUCH_DELAY = 90;
/** Smudges weaker than this can't be seen. */
const MIN_SMUDGE = 0.03;
/** A finger feels for wet ink at least this often, in pixels of the drawing. */
const FINGER_STEP = 12;
/** A finger that moves further than this, in pixels of the screen, turns the view instead of tapping. */
const TAP_DISTANCE = 10;

/** Adds points to a path, so that none are further apart than a finger's step. */
function splitPath(path) {
  const points = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [from, to] = [path[i - 1], path[i]];
    const length = Math.hypot((to.x - from.x) * RESOLUTION.width, (to.y - from.y) * RESOLUTION.height);
    const steps = Math.max(Math.ceil(length / FINGER_STEP), 1);
    for (let step = 1; step <= steps; step++) points.push(from.clone().lerp(to, step / steps));
  }
  return points;
}

/** Turns pointer input on the canvas into tool changes and strokes on the paper. */
export function enableDrawing({ canvas, camera, paper, layers, toolbox, shelf, drawer, bin, light, flipbook, replay, sound, history, turnWithOneFinger }) {
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  /** The stroke in progress: `uv` is null while the pointer is off the paper. */
  let stroke = null;
  /** Where a finger touched the desk, until it's clear whether that was a tap. */
  let tap = null;

  /** Clicks what the ray hits, if that's possible. Returns whether it was. */
  const clickThing = () => [drawer, toolbox, shelf, bin, light].some((thing) => thing.handleClick(raycaster));

  function aim({ clientX, clientY }) {
    pointer.set((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
  }

  function hitPaper(event) {
    aim(event);
    return raycaster.intersectObject(paper.mesh)[0];
  }

  /** Follows the pointer through a list of UVs, ending at a point in the scene. */
  function draw(path, point, seconds) {
    const speed = stroke.tool.move(point, seconds);
    sound.rub(stroke.tool.name, stroke.point.distanceTo(point) / seconds);
    stroke.point.copy(point);
    if (stroke.tool === toolbox.lamp) return;
    if (stroke.smoother) paint(stroke.smoother.add(path.slice(1)), speed, seconds);
    else paint(stroke.tool === toolbox.finger ? splitPath(path) : path, speed, seconds);
  }

  function paint(path, speed, seconds) {
    const { layer, tool, ink, marks } = stroke;
    const now = performance.now() / 1000;
    const count = path.length - 1;
    const before = stroke.speed ?? speed;
    for (let i = 1; i <= count; i++) {
      const mark = {
        from: path[i - 1],
        to: path[i],
        // The thickness follows the speed, so it changes gradually too.
        speed: before + ((speed - before) * i) / count,
        seconds: seconds / count,
      };
      if (tool === toolbox.finger) {
        mark.strength = stroke.smudge = rub(layer, mark.from, mark.to, stroke.smudge, now);
        if (mark.strength < MIN_SMUDGE) continue;
      } else if (tool.name === 'eraser') {
        wipeWetInk(layer, mark.to);
      } else if (!isPencil(ink) && !isPaint(ink)) {
        addWetInk(layer, mark, now, ink === 'secret');
      }
      marks.push(mark);
      history.beforeMark(mark);
      paintMark(layer, ink, mark, marks.at(-2));
      layers.markPainted(mark);
    }
    if (count > 0) stroke.speed = speed;
  }

  /** Draws the last bit of a curve, before the pen is lifted or leaves the paper. */
  function finishCurve() {
    if (stroke.smoother && stroke.speed !== null) paint(stroke.smoother.finish(), stroke.speed, MIN_SECONDS);
    stroke.speed = null;
  }

  /** Starts a new line, at the beginning of a stroke or where the pointer returns to the paper. */
  function startLine({ point, uv }) {
    stroke.tool.press(point);
    stroke.point = point.clone();
    stroke.smoother = toolbox.isPen(stroke.tool) ? new Smoother(uv, RESOLUTION) : null;
    stroke.speed = null;
  }

  function endStroke() {
    if (!stroke) return;
    finishCurve();
    stroke.tool.release();
    history.endStroke();
    stroke = null;
  }

  /** Lets the tool in hand follow the mouse above the paper, in place of the cursor. */
  function hover(event) {
    const tool = toolbox.active;
    // Fingers don't hover, and dragging with another button moves the camera.
    const hit = tool && event.pointerType !== 'touch' && event.buttons === 0 && hitPaper(event);
    if (hit) tool.hover(hit.point);
    canvas.style.cursor = hit ? 'none' : '';
  }

  toolbox.addEventListener('change', () => (canvas.style.cursor = ''));

  // A finger that has nothing to draw or smudge turns the view, as the right mouse button
  // does. The camera must know this first, so this listener runs before all others.
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.pointerType !== 'touch') return;
      const hit = hitPaper(event);
      const busy = toolbox.active || layers.active.wet.length > 0 || (hit && toolbox.thingUnder(hit.uv));
      turnWithOneFinger(!busy || !hit);
    },
    { capture: true },
  );

  canvas.addEventListener('pointerdown', (event) => {
    // A second finger means the user is moving the camera.
    if (!event.isPrimary) {
      tap = null;
      return endStroke();
    }
    if (event.button !== 0) return;
    // The tools are busy during a replay: a click only stops it.
    if (replay.mode) return replay.stop();

    const hit = hitPaper(event);
    // A finger on the desk may also want to turn the view.
    if (!hit && event.pointerType === 'touch') {
      tap = event;
      return;
    }
    if (clickThing()) return;
    if (!hit || toolbox.slipUnder(hit.uv)) return;
    const layer = layers.active;
    const tool = toolbox.active ?? toolbox.finger;
    if (tool === toolbox.finger && !isWet(layer, hit.uv, performance.now() / 1000)) {
      const thing = toolbox.thingUnder(hit.uv);
      if (thing) return toolbox.take(thing);
      // A finger does nothing to dry ink.
      if (layer.wet.length === 0) return;
    }
    const { ink } = tool;
    if (ink === null) return say('The inkwell is empty. Click a bottle to add a drop.');
    if (tool !== toolbox.lamp) flipbook.pause();
    if (ink === 'secret') layers.addSecret();
    canvas.setPointerCapture(event.pointerId);
    const marks = [];
    if (tool !== toolbox.lamp) {
      const record = { tool: ink, marks };
      layer.strokes.push(record);
      history.beginStroke(layer, record);
    }
    stroke = { pointerId: event.pointerId, uv: hit.uv, time: event.timeStamp, layer, tool, ink, marks, smudge: 0 };
    startLine(hit);
    if (event.pointerType !== 'touch') canvas.style.cursor = 'none';
    stroke.held = event.pointerType === 'touch' ? { until: event.timeStamp + TOUCH_DELAY, path: [] } : null;
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!stroke) return hover(event);
    if (event.pointerId !== stroke.pointerId) return;

    const hit = hitPaper(event);
    if (!hit) {
      if (stroke.uv) finishCurve();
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
      startLine(hit);
    }
    stroke.held = null;
    stroke.uv = hit.uv;
  });

  canvas.addEventListener('pointerup', (event) => {
    if (tap && Math.hypot(event.clientX - tap.clientX, event.clientY - tap.clientY) < TAP_DISTANCE) {
      aim(tap);
      clickThing();
    }
    tap = null;
    if (event.pointerId !== stroke?.pointerId) return;
    // A quick flick can be over before its first moves were drawn.
    const { held, uv } = stroke;
    if (held?.path.length && uv) draw([uv, ...held.path], held.point, MAX_SECONDS);
    endStroke();
    hover(event);
  });
  canvas.addEventListener('pointercancel', () => {
    tap = null;
    endStroke();
  });
}
