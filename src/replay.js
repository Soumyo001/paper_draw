import * as THREE from 'three';
import { paintMark } from './brush.js';
import { RESOLUTION, uvToPoint } from './paper.js';
import { createSurface } from './surface.js';

/** Longer drawings are sped up to fit, like a time-lapse. */
const MAX_SECONDS = 15;
/** How long the finished drawing stays in view at the end of a video. */
const HOLD_SECONDS = 1.5;
const HOP = { seconds: 0.3, height: 0.5 };
const SWAP = { seconds: 0.8, height: 2.4 };

/**
 * Lets the pens draw a layer again, stroke by stroke. The layer itself is left alone:
 * the replay paints on a canvas of its own, which is shown in its place.
 *
 * Dispatches `change` when a replay starts or stops, or when it becomes (un)available.
 */
export class Replay extends EventTarget {
  #layers;
  #toolbox;
  #surface = null;
  #startedAt = null;
  #wasReady = false;

  /** What the replay does over time: `clips` move the tools, `marks` paint. */
  #clips = [];
  #marks = [];
  #duration = 0;
  #pace = 1;
  #nextMark = 0;
  #clip = 0;
  #painted = [];
  #position = new THREE.Vector3();

  /** The tool that is painting right now, as `{ tool, speed }`, or null. */
  writing = null;
  /** 'playing', 'saving' (a video, which sets its own pace), or null. */
  mode = null;

  constructor(layers, toolbox) {
    super();
    this.#layers = layers;
    this.#toolbox = toolbox;
    for (const type of ['change', 'paint']) {
      layers.addEventListener(type, () => {
        this.stop();
        this.#checkReady();
      });
    }
  }

  get ready() {
    return this.#layers.active.strokes.some(({ marks }) => marks.length > 0);
  }

  /** The canvas to show instead of the active layer, if any. */
  get canvas() {
    return this.mode && this.#surface.canvas;
  }

  /** The marks painted since the last call. */
  takePainted() {
    return this.#painted.splice(0);
  }

  /** Length of a video of this replay, in seconds. */
  get videoSeconds() {
    return this.#duration / this.#pace + HOLD_SECONDS;
  }

  get #strokes() {
    return this.#layers.active.strokes.filter(({ marks }) => marks.length > 0);
  }

  start(mode = 'playing') {
    if (this.mode || !this.ready) return;
    this.#toolbox.putAway();
    this.#plan();
    this.#surface ??= createSurface(RESOLUTION);
    this.#surface.ctx.clearRect(0, 0, RESOLUTION.width, RESOLUTION.height);
    this.#startedAt = null;
    this.mode = mode;
    this.dispatchEvent(new Event('change'));
  }

  stop() {
    if (!this.mode) return;
    this.mode = null;
    this.writing = null;
    this.#toolbox.rest();
    this.dispatchEvent(new Event('change'));
  }

  update(now) {
    this.writing = null;
    if (this.mode !== 'playing') return;
    this.#startedAt ??= now;
    const seconds = now - this.#startedAt;
    this.seek(seconds);
    if (seconds * this.#pace >= this.#duration) this.stop();
  }

  /** Moves on to a point in time, in seconds. It can only go forward. */
  seek(seconds) {
    const time = Math.min(seconds * this.#pace, this.#duration);

    while (this.#marks[this.#nextMark]?.end <= time) {
      const { name, mark, before } = this.#marks[this.#nextMark++];
      paintMark(this.#surface, name, mark, before);
      this.#painted.push(mark);
      this.writing = { tool: name, speed: mark.speed };
    }

    this.#toolbox.rest();
    while (this.#clips[this.#clip]?.end <= time) this.#clip++;
    const clip = this.#clips[this.#clip];
    if (!clip) return;

    const progress = (time - clip.start) / (clip.end - clip.start);
    if (clip.moves) {
      for (const move of clip.moves) this.#carry(move, progress);
    } else {
      const { mark, start, end } = this.#marks[this.#nextMark];
      const point = uvToPoint(mark.from.clone().lerp(mark.to, (time - start) / (end - start)));
      clip.tool.place(clip.tool.onPaper(point), 1, time);
      clip.tool.show?.(clip.ink);
    }
  }

  /** Carries a tool through the air in an arc. */
  #carry({ tool, ink, from, to, height, lean }, progress) {
    const eased = THREE.MathUtils.smoothstep(progress, 0, 1);
    this.#position.lerpVectors(from, to, eased);
    this.#position.y += Math.sin(eased * Math.PI) * height;
    tool.place(this.#position, THREE.MathUtils.lerp(lean[0], lean[1], eased));
    // The mixing pen has another colour every time.
    tool.show?.(ink);
  }

  #plan() {
    this.#clips = [];
    this.#marks = [];
    this.#nextMark = 0;
    this.#clip = 0;

    let time = 0;
    let previous = null;
    const travel = ({ seconds, height }, moves) => {
      this.#clips.push({ start: time, end: time + seconds, moves: moves.map((move) => ({ ...move, height })) });
      time += seconds;
    };
    const goHome = ({ tool, ink, end }) => ({ tool, ink, from: end, to: tool.home, lean: [1, 0] });

    for (const { tool: ink, marks } of this.#strokes) {
      const tool = this.#toolbox.toolNamed(ink);
      const start = tool.onPaper(uvToPoint(marks[0].from));
      if (previous?.tool === tool) {
        travel(HOP, [{ tool, ink, from: previous.end, to: start, lean: [1, 1] }]);
      } else {
        const pickUp = { tool, ink, from: tool.home, to: start, lean: [0, 1] };
        travel(SWAP, previous ? [goHome(previous), pickUp] : [pickUp]);
      }

      const clip = { start: time, tool, ink };
      for (const [i, mark] of marks.entries()) {
        this.#marks.push({ name: ink, mark, before: marks[i - 1], start: time, end: time + mark.seconds });
        time += mark.seconds;
      }
      this.#clips.push({ ...clip, end: time });
      previous = { tool, ink, end: tool.onPaper(uvToPoint(marks.at(-1).to)) };
    }
    travel(SWAP, [goHome(previous)]);

    this.#duration = time;
    this.#pace = Math.max(1, time / MAX_SECONDS);
  }

  #checkReady() {
    if (this.ready === this.#wasReady) return;
    this.#wasReady = this.ready;
    this.dispatchEvent(new Event('change'));
  }
}
