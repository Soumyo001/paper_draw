import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { ERASER_RADIUS, paintMark, REFERENCE_WIDTH } from './brush.js';
import { say } from './message.js';
import { pointToUv, RESOLUTION, SHEET, uvToPoint } from './paper.js';
import { Smoother } from './smooth.js';
import { isPaint, RADIUS } from './paint.js';
import { isPencil } from './pencil.js';
import { inkRadius } from './pressure.js';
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
/** The ruler and the compass only follow a pointer that moves further than this. Otherwise it was a click. */
const CLICK_DISTANCE = 4;

/** The sheet, without an end. */
const LEVEL = new Plane(new Vector3(0, 1, 0), 0);

/** How far a tool reaches to the side at most, in the scene. A ruler keeps it that far away. */
function reachOf({ name }) {
  const radius = name === 'eraser' ? ERASER_RADIUS : (RADIUS[name] ?? inkRadius)(0);
  return (radius / REFERENCE_WIDTH) * SHEET.width;
}

/** Along a ruler, shorter moves than this are only a hand that isn't steady, in the scene. */
const STEADY = 0.02;

const isOnSheet = ({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1;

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
export function enableDrawing({ canvas, camera, paper, layers, toolbox, shelf, drawer, photos, rack, instruments, loose, bin, light, flipbook, replay, sound, history, turnWithOneFinger }) {
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  /** The stroke in progress: `uv` is null while the pointer is off the paper. */
  let stroke = null;
  /** What can be dragged about on the paper, from top to bottom. */
  const movables = [instruments, loose];
  /** Which of them was taken, where, and whether it has moved since. */
  let grip = null;
  /** Where the scissors have been so far, as UVs, while they cut. */
  let snip = null;
  /** Where a finger touched the desk, until it's clear whether that was a tap. */
  let tap = null;

  /** Clicks what the ray hits, if that's possible. Returns whether it was. */
  const clickThing = () => [photos, drawer, toolbox, shelf, bin, light, instruments, rack].some((thing) => thing.handleClick(raycaster));

  function aim({ clientX, clientY }) {
    pointer.set((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
  }

  function hitPaper(event) {
    aim(event);
    return raycaster.intersectObject(paper.mesh)[0];
  }

  const findGrip = (point) => movables.find((movable) => movable.findGrip(raycaster, canFollow(), point));

  /** Where the ray meets the paper, or would if it were larger. Null if it points at the sky. */
  const meetLevel = () => raycaster.ray.intersectPlane(LEVEL, new Vector3());

  /** As `hitPaper`, but a stroke that follows something can be led from beside the paper too. */
  function hitPath(event) {
    if (!stroke.guide) return hitPaper(event);
    aim(event);
    const point = meetLevel();
    return point && { point, uv: pointToUv(point) };
  }

  /** Whether the tool in hand leaves something on the paper, so the ruler and the compass can lead it. */
  const canFollow = () => Boolean(toolbox.active) && !toolbox.holdsThing && ![toolbox.lamp, toolbox.scissors].includes(toolbox.active);

  /** Follows the pointer through a list of UVs, ending at a point in the scene. */
  function draw(path, point, seconds) {
    const { guide } = stroke;
    if (guide) {
      stroke.waited += seconds;
      const places = path.slice(1).flatMap((uv) => guide.follow(uvToPoint(uv)));
      // Standing still would leave a dot, as slow lines are thick.
      if (uvToPoint(stroke.guided).distanceTo(places.at(-1)) < STEADY) return;
      seconds = stroke.waited;
      stroke.waited = 0;
      path = splitPath([stroke.guided, ...places.map(pointToUv)]);
      stroke.guided = path.at(-1);
      point = places.at(-1);
    }
    const speed = stroke.tool.move(point, seconds);
    sound.rub(stroke.tool.name, stroke.point.distanceTo(point) / seconds);
    stroke.point.copy(point);
    if (stroke.tool === toolbox.lamp) return;
    if (guide) paintOnSheet(path, speed, seconds);
    else if (stroke.smoother) paint(stroke.smoother.add(path.slice(1)), speed, seconds);
    else paint(stroke.tool === toolbox.finger ? splitPath(path) : path, speed, seconds);
  }

  /** Paints a path that may leave the paper and come back. */
  function paintOnSheet(path, speed, seconds) {
    let part = [];
    for (const uv of path) {
      if (isOnSheet(uv)) part.push(uv);
      else {
        paint(part, speed, seconds);
        part = [];
      }
    }
    paint(part, speed, seconds);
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
    stroke.smoother = toolbox.isPen(stroke.tool) && !stroke.guide ? new Smoother(uv, RESOLUTION) : null;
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
    let hit = tool && event.pointerType !== 'touch' && event.buttons === 0 && hitPaper(event);
    // What it's over can be dragged instead.
    if (hit && findGrip(hit.point)) hit = null;
    if (hit) {
      const guide = canFollow() && instruments.guideAt(hit.point, reachOf(tool));
      tool.hover(guide ? guide.project(hit.point) : hit.point);
    }
    canvas.style.cursor = hit ? 'none' : '';
  }

  /** Lets go of what is dragged. */
  function letGo(wasClick) {
    grip?.thing.drop(wasClick);
    grip = null;
  }

  /** Ends a cut. Unless it was given up, what the scissors went around comes loose. */
  async function finishCut(path) {
    snip = null;
    toolbox.scissors.release();
    if (!path) return loose.showCut([]);
    if (!(await loose.cut(path))) return say('Draw all the way around what you want to cut out.');
    // Now both hands are needed for the piece.
    if (toolbox.active === toolbox.scissors) toolbox.putAway();
    say('Drag the piece where you want it, on this sheet or another, and glue it down.');
  }

  toolbox.addEventListener('change', () => (canvas.style.cursor = ''));

  // A finger that has nothing to draw or smudge turns the view, as the right mouse button
  // does. The camera must know this first, so this listener runs before all others.
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.pointerType !== 'touch') return;
      const hit = hitPaper(event);
      const point = meetLevel();
      if (point && findGrip(point)) return turnWithOneFinger(false);
      const busy = toolbox.active || layers.active.wet.length > 0 || (hit && toolbox.thingUnder(hit.uv));
      turnWithOneFinger(!busy || !hit);
    },
    { capture: true },
  );

  canvas.addEventListener('pointerdown', (event) => {
    // A second finger means the user is moving the camera.
    if (!event.isPrimary) {
      tap = null;
      letGo(false);
      if (snip) finishCut(null);
      return endStroke();
    }
    if (event.button !== 0) return;
    // The tools are busy during a replay: a click only stops it.
    if (replay.mode) return replay.stop();

    const hit = hitPaper(event);
    const level = meetLevel();
    const thing = level && movables.find((movable) => movable.grab(raycaster, canFollow(), level));
    if (thing) {
      grip = { thing, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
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
    if (tool === toolbox.scissors) {
      flipbook.pause();
      canvas.setPointerCapture(event.pointerId);
      snip = { pointerId: event.pointerId, path: [hit.uv], time: event.timeStamp };
      return tool.press(hit.point);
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
    if (canFollow()) stroke.guide = instruments.guideAt(hit.point, reachOf(tool));
    if (stroke.guide) {
      const point = stroke.guide.project(hit.point);
      stroke.guided = pointToUv(point);
      stroke.waited = 0;
      startLine({ point, uv: stroke.guided });
    } else {
      startLine(hit);
    }
    if (event.pointerType !== 'touch') canvas.style.cursor = 'none';
    stroke.held = event.pointerType === 'touch' ? { until: event.timeStamp + TOUCH_DELAY, path: [] } : null;
  });

  canvas.addEventListener('pointermove', (event) => {
    if (grip) {
      if (event.pointerId !== grip.pointerId) return;
      grip.moved ||= Math.hypot(event.clientX - grip.x, event.clientY - grip.y) > CLICK_DISTANCE;
      aim(event);
      const point = grip.moved && meetLevel();
      if (point) grip.thing.drag(point);
      return;
    }
    if (snip) {
      if (event.pointerId !== snip.pointerId) return;
      const seconds = Math.max((event.timeStamp - snip.time) / 1000, MIN_SECONDS);
      snip.time = event.timeStamp;
      const between = (event.getCoalescedEvents?.() ?? []).slice(0, -1);
      const hits = [...between, event].map(hitPaper).filter(Boolean);
      if (hits.length === 0) return;
      snip.path.push(...hits.map(({ uv }) => uv));
      sound.rub('cut', toolbox.scissors.move(hits.at(-1).point, seconds));
      loose.showCut(snip.path);
      return;
    }
    if (!stroke) return hover(event);
    if (event.pointerId !== stroke.pointerId) return;

    const hit = hitPath(event);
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
      const path = [stroke.uv, ...held, ...between.map((e) => hitPath(e)?.uv).filter(Boolean), hit.uv];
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
    if (event.pointerId === grip?.pointerId) return letGo(!grip.moved);
    if (event.pointerId === snip?.pointerId) return finishCut(snip.path);
    if (event.pointerId !== stroke?.pointerId) return;
    // A quick flick can be over before its first moves were drawn.
    const { held, uv } = stroke;
    if (held?.path.length && uv) draw([uv, ...held.path], held.point, MAX_SECONDS);
    endStroke();
    hover(event);
  });
  canvas.addEventListener('pointercancel', () => {
    tap = null;
    letGo(false);
    if (snip) finishCut(null);
    endStroke();
  });

  /** What can be read while something is dragged, or followed. */
  const reading = () => (grip ? grip.thing.reading : stroke?.guide?.reading) ?? null;

  /** Where on the paper something is that isn't a pointer, like a file that is dropped. */
  function pointAt(event) {
    aim(event);
    return meetLevel();
  }
  return { reading, pointAt };
}
