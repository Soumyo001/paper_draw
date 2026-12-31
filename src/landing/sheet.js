import { eraserPressure, inkRadius } from '../pressure.js';
import { RADIUS } from '../paint.js';
import { contextOf, drawPiece, drawStep, drawStrokes, GLOW, INKS, paintSteps } from './ink.js';
import { Perspective } from './perspective.js';
import { unfinishedBoat } from './pictures.js';
import { photoOf } from './tray.js';

const SIZE = { width: 1000, height: 700 };
/** The corners of the sheet in the photos, as fractions of their size. */
const CORNERS = [
  [0.41443, 0.46243],
  [0.8554, 0.46243],
  [0.9701, 0.79118],
  [0.34413, 0.79118],
];
/** Where a tool waits while nobody uses it. The lamp waits over the hidden message. */
const RESTING_PLACE = [820, 560];
const MESSAGE = { text: 'psst, you found it', place: [96, 596], size: 92 };
const LAMP_RESTING_PLACE = [330, 600];

/** The app's sheet is 1024 pixels wide and 10 units long, this one is 1000 pixels wide. */
const PIXELS_PER_UNIT = 100;
const ERASER_WIDTH = 40;
/** How fast the pens draw by themselves, in pixels per ms, and how long they take to the next line. */
const PACE = 1.5;
const HOP_MILLISECONDS = 130;

const mix = ([x0, y0], [x1, y1], t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
const distance = ([x0, y0], [x1, y1]) => Math.hypot(x1 - x0, y1 - y0);

/** Writes in secret ink. Without the font, it would look like print. */
export async function writeSecret(ctx, { text, place, size }) {
  const font = `700 ${size}px 'Caveat Variable', 'Segoe Print', cursive`;
  await document.fonts.load(font);
  ctx.save();
  ctx.fillStyle = GLOW;
  ctx.font = font;
  ctx.translate(...place);
  ctx.rotate(-0.06);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** The sheet on the photo of the desk. The pens finish a drawing on it, until a visitor takes over. */
export class LiveSheet {
  #scene;
  #touch;
  #glow;
  #fresh;
  #held;
  #ink;
  #secret;
  #freshInk;
  #perspective;
  #missing;
  /** The animation frame of the pens that draw by themselves, or null once they are done. */
  #drawing = null;
  #tool = 'black';
  /** The colour of the tool in hand, if it's an art supply. */
  #color;
  /** How far the tool in hand leans to the side, in degrees. */
  #lean = 0;

  constructor(scene, { animate }) {
    this.#scene = scene;
    this.#touch = scene.querySelector('#touch');
    this.#glow = scene.querySelector('#glow');
    this.#fresh = scene.querySelector('#fresh');
    this.#held = scene.querySelector('#held');
    this.#ink = contextOf(scene.querySelector('#ink'), SIZE.width);
    this.#secret = contextOf(this.#glow.querySelector('canvas'), SIZE.width);
    this.#freshInk = contextOf(this.#fresh, SIZE.width);

    const { drawn, missing } = unfinishedBoat();
    drawStrokes(this.#ink, drawn);
    this.#missing = missing;
    writeSecret(this.#secret, MESSAGE);

    // This also runs once right away.
    new ResizeObserver(() => this.#fit()).observe(scene);
    this.#fit();
    this.#listen();
    if (animate) this.#drawByItself();
    else this.finish();
  }

  /** Puts another tool in the visitor's hand. Art supplies also have a `color`. */
  take(tool, color) {
    this.finish();
    this.#tool = tool;
    this.#color = color;
    this.#rest();
  }

  /** Draws what is still missing at once. */
  finish() {
    cancelAnimationFrame(this.#drawing);
    this.#drawing = null;
    drawStrokes(this.#ink, this.#missing);
    this.#missing = [];
    this.#touch.classList.add('ready');
    this.#rest();
  }

  clear() {
    this.#missing = [];
    this.finish();
    this.#ink.clearRect(0, 0, SIZE.width, SIZE.height);
  }

  #fit() {
    const { offsetWidth: width, offsetHeight: height } = this.#scene;
    this.#perspective = new Perspective(SIZE, CORNERS.map(([x, y]) => [x * width, y * height]));
    for (const element of this.#scene.querySelectorAll('.flat')) element.style.transform = this.#perspective.css;
    if (this.#drawing === null) this.#rest();
  }

  #show(tool, color) {
    for (const image of this.#held.children) {
      const active = image.dataset.tool === tool;
      image.classList.toggle('active', active);
      const photo = active && color && photoOf(tool, color);
      if (photo && image.getAttribute('src') !== photo) image.src = photo;
    }
    this.#glow.classList.toggle('on', tool === 'lamp');
  }

  /** Holds the tool with its tip on a point of the sheet. */
  #hold(point, lean = this.#lean) {
    const [x, y] = this.#perspective.toScreen(point);
    // The lamp is held above the paper.
    const height = this.#glow.classList.contains('on') ? this.#scene.offsetHeight * 0.075 : 0;
    this.#held.style.transform = `translate(${x + height / 2}px, ${y - height}px) rotate(${lean}deg)`;
    this.#glow.style.setProperty('--x', `${point[0]}px`);
    this.#glow.style.setProperty('--y', `${point[1]}px`);
  }

  #rest() {
    this.#lean = 0;
    this.#show(this.#tool, this.#color);
    this.#hold(this.#tool === 'lamp' ? LAMP_RESTING_PLACE : RESTING_PLACE);
  }

  /** Lets the pens draw the missing strokes, one after the other. */
  #drawByItself() {
    let from = RESTING_PLACE;
    let hop = 0;
    let i = 0;
    let before = null;

    const step = (now) => {
      // After a pause, for example in another tab, it goes on where it was.
      let milliseconds = Math.min(now - (before ?? now), 40);
      before = now;
      const [stroke] = this.#missing;
      if (!stroke) return this.finish();
      const { kind, points, color } = stroke;

      if (hop < 1) {
        if (kind) this.#show(kind, color);
        else this.#show(Object.keys(INKS).find((name) => INKS[name] === color));
        hop = Math.min(hop + milliseconds / HOP_MILLISECONDS, 1);
        const eased = hop * hop * (3 - 2 * hop);
        const [x, y] = mix(from, points[0], eased);
        this.#hold([x, y - Math.sin(eased * Math.PI) * 24]);
      } else {
        while (milliseconds > 0 && i < points.length - 1) {
          drawStep(this.#ink, stroke, ++i);
          milliseconds -= distance(points[i - 1], points[i]) / PACE;
        }
        this.#hold(points[i], Math.sin(now / 90) * 2);
        if (i === points.length - 1) {
          from = points[i];
          this.#missing.shift();
          [hop, i] = [0, 0];
        }
      }
      this.#drawing = requestAnimationFrame(step);
    };
    this.#drawing = requestAnimationFrame(step);
  }

  #listen() {
    /** The line in progress: where it is, where the slower `trail` that sets its speed is, and its width. */
    let line = null;
    let drying;

    const at = ({ clientX, clientY }) => {
      const { left, top } = this.#scene.getBoundingClientRect();
      return this.#perspective.toSheet([clientX - left, clientY - top]);
    };

    const end = () => {
      if (line && this.#tool === 'secret') {
        this.#fresh.classList.remove('wet');
        drying = setTimeout(() => this.#freshInk.clearRect(0, 0, SIZE.width, SIZE.height), 6100);
      }
      line = null;
    };

    this.#touch.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      if (this.#drawing !== null) this.finish();
      const point = at(event);
      line = { point, before: point, trail: point, time: event.timeStamp, width: 6 };
      if (this.#tool === 'secret') {
        clearTimeout(drying);
        this.#fresh.classList.add('wet');
      }
      this.#mark(line, point, 1);
      this.#hold(point);
    });

    this.#touch.addEventListener('pointermove', (event) => {
      if (this.#drawing !== null || !event.isPrimary) return;
      const point = at(event);
      this.#lean += (Math.min(Math.max(event.movementX / 2, -8), 8) - this.#lean) * 0.25;
      this.#hold(point);
      if (!line) return;

      const length = distance(line.point, point);
      if (length < 1.2) return;
      const seconds = Math.max((event.timeStamp - line.time) / 1000, 0.004);
      const trail = mix(line.trail, point, 0.2);
      const speed = distance(line.trail, trail) / PIXELS_PER_UNIT / seconds;
      Object.assign(line, { trail, time: event.timeStamp });

      // In short steps, so the thickness changes gradually.
      const { point: from } = line;
      const steps = Math.ceil(length / 5);
      for (let i = 1; i <= steps; i++) this.#mark(line, mix(from, point, i / steps), speed);
    });

    this.#touch.addEventListener('pointerleave', () => {
      end();
      if (this.#drawing === null) this.#rest();
    });
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, end);
  }

  /** Moves a line on to a point, with the marks of the tool in hand. */
  #mark(line, to, speed) {
    const { point: from, before } = line;
    Object.assign(line, { point: to, before: from });
    line.width += (inkRadius(speed) * 1.95 - line.width) * 0.3;

    if (this.#tool === 'eraser') {
      for (const ctx of [this.#ink, this.#secret]) {
        drawPiece(ctx, 'black', from, to, ERASER_WIDTH, eraserPressure(speed));
      }
    } else if (this.#tool === 'secret') {
      drawPiece(this.#secret, GLOW, from, to, line.width + 1.5);
      drawPiece(this.#freshInk, '#9c8fd6', from, to, line.width);
    } else if (this.#color) {
      // The app's sheet is a little finer.
      const width = RADIUS[this.#tool](speed) * 2 * (SIZE.width / 1024);
      paintSteps(this.#ink, { kind: this.#tool, color: this.#color, points: [before, from, to], width, speed }, 2);
    } else if (this.#tool !== 'lamp') {
      drawPiece(this.#ink, INKS[this.#tool], from, to, line.width);
    }
  }
}
