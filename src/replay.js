import * as THREE from 'three';
import { paintMark } from './brush.js';
import { uvToPoint } from './paper.js';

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
  #canvas = document.createElement('canvas');
  #ctx = this.#canvas.getContext('2d');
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
    return this.mode && this.#canvas;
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
    const { width, height } = this.#layers.active.canvas;
    Object.assign(this.#canvas, { width, height });
    this.#startedAt = null;
    this.mode = mode;
    this.dispatchEvent(new Event('change'));
  }

  stop() {
    if (!this.mode) return;
    this.mode = null;
    this.#toolbox.rest();
    this.dispatchEvent(new Event('change'));
  }

  update(now) {
    if (this.mode !== 'playing') return;
    this.#startedAt ??= now;
    const seconds = now - this.#startedAt;
    this.seek(seconds);
    if (seconds * this.#pace >= this.#duration) this.stop();
  }

  /** Moves on to a point in time, in seconds. It can only go forward. */
  seek(seconds) {
    const time = Math.min(seconds * this.#pace, this.#duration);

    const layer = { canvas: this.#canvas, ctx: this.#ctx };
    while (this.#marks[this.#nextMark]?.end <= time) {
      const { name, mark } = this.#marks[this.#nextMark++];
      paintMark(layer, name, mark);
      this.#painted.push(mark);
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
    }
  }

  /** Carries a tool through the air in an arc. */
  #carry({ tool, from, to, height, lean }, progress) {
    const eased = THREE.MathUtils.smoothstep(progress, 0, 1);
    this.#position.lerpVectors(from, to, eased);
    this.#position.y += Math.sin(eased * Math.PI) * height;
    tool.place(this.#position, THREE.MathUtils.lerp(lean[0], lean[1], eased));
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
    const goHome = ({ tool, end }) => ({ tool, from: end, to: tool.home, lean: [1, 0] });

    for (const { tool: name, marks } of this.#strokes) {
      const tool = this.#toolbox.toolNamed(name);
      const start = tool.onPaper(uvToPoint(marks[0].from));
      if (previous?.tool === tool) {
        travel(HOP, [{ tool, from: previous.end, to: start, lean: [1, 1] }]);
      } else {
        const pickUp = { tool, from: tool.home, to: start, lean: [0, 1] };
        travel(SWAP, previous ? [goHome(previous), pickUp] : [pickUp]);
      }

      const clip = { start: time, tool };
      for (const mark of marks) {
        this.#marks.push({ name, mark, start: time, end: time + mark.seconds });
        time += mark.seconds;
      }
      this.#clips.push({ ...clip, end: time });
      previous = { tool, end: tool.onPaper(uvToPoint(marks.at(-1).to)) };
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
