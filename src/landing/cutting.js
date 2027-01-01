import { cutInk, cutOut, outlineOf, paintCut, paintScrap, scrapInk, scrapNamed } from '../scrap.js';
import { createSurface } from '../surface.js';
import { whenNear } from './ink.js';

const SIZE = { width: 1400, height: 980 };
const PAPER = '#fdfbf7';
/** The print on the sheet: how large the photo on it is, its border, its middle, and its angle in tenths of a degree. */
const PHOTO = { width: 840, height: 566 };
const BORDER = 32;
const PRINT = { x: 500, y: 505, angle: -25 };
/** Around the snowy mountain, in pixels of the photo's file, which is 1100 wide. */
const MOUNTAIN = [
  ...[[84, 322], [130, 289], [200, 275], [262, 273], [300, 259], [344, 246], [378, 268], [410, 287], [478, 282], [526, 308]],
  ...[[500, 346], [470, 396], [420, 440], [352, 464], [270, 432], [180, 386], [110, 352]],
];
/** Where the mountain is put down, and where the scissors wait afterwards. */
const NEW_PLACE = { x: 1180, y: 270, angle: 70 };
const RESTING_PLACE = { x: 1090, y: 640 };
const CUT_MILLISECONDS = 3200;
const MOVE_MILLISECONDS = 900;

const mix = (from, to, t) => from + (to - from) * t;
const turn = ([x, y], angle) => {
  const [cos, sin] = [Math.cos((angle / 1800) * Math.PI), Math.sin((angle / 1800) * Math.PI)];
  return [x * cos - y * sin, x * sin + y * cos];
};

/** The line around the mountain on the sheet, in short steps. */
function createPath() {
  const scale = PHOTO.width / 1100;
  const corners = [...MOUNTAIN, MOUNTAIN[0]].map(([x, y]) => {
    const [dx, dy] = turn([x * scale - PHOTO.width / 2, y * scale - PHOTO.height / 2], PRINT.angle);
    return [PRINT.x + dx, PRINT.y + dy];
  });
  return corners.slice(1).flatMap(([x, y], i) => {
    const [fromX, fromY] = corners[i];
    const steps = Math.ceil(Math.hypot(x - fromX, y - fromY) / 6);
    return Array.from({ length: steps }, (_, step) => [mix(fromX, x, step / steps), mix(fromY, y, step / steps)]);
  });
}

/** A photo on a sheet that can be cut up, with the scissors of the app. */
export function setupCutting(section, { animate }) {
  const sheet = section.querySelector('.sheet');
  const scissors = section.querySelector('.scissors');
  const fresh = section.querySelector('#new-print');
  /** What is glued down. The canvas on the page also shows the loose piece and the line of the scissors. */
  const glued = createSurface(SIZE);
  const lifted = createSurface(SIZE);
  const { canvas, ctx } = createSurface(SIZE);
  canvas.setAttribute('aria-hidden', 'true');
  sheet.prepend(canvas);

  let print;
  /** The piece that lies loose on the sheet, as `{ name, x, y, angle }`. */
  let loose = null;
  let path = null;
  /** Where the loose piece is held, from its middle. */
  let grip = null;
  /** Nothing can be cut until the photo is there, nor while a piece is being cut out. */
  let busy = true;
  /** Counts what was begun, so what takes a while can tell that it's outdated. */
  let begun = 0;
  let waiting = false;
  /** Whether the visitor has taken over. */
  let taken = false;

  function paint() {
    waiting = false;
    ctx.clearRect(0, 0, SIZE.width, SIZE.height);
    ctx.drawImage(glued.canvas, 0, 0);
    if (loose) {
      // It's painted on its own first, or every line of it would have a shadow.
      lifted.ctx.clearRect(0, 0, SIZE.width, SIZE.height);
      paintScrap(lifted, scrapInk(loose));
      ctx.save();
      Object.assign(ctx, { shadowColor: 'rgb(66 38 10 / 0.45)', shadowBlur: 16, shadowOffsetX: -7, shadowOffsetY: 11 });
      ctx.drawImage(lifted.canvas, 0, 0);
      ctx.restore();
    }
    if (path) {
      ctx.save();
      ctx.setLineDash([12, 9]);
      ctx.lineWidth = 3;
      for (const [color, offset] of [['white', 0], ['#23252b', 10]]) {
        ctx.strokeStyle = color;
        ctx.lineDashOffset = offset;
        ctx.beginPath();
        for (const [x, y] of path) ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** At most once per frame, as pointers can move more often. */
  function show() {
    if (!waiting) requestAnimationFrame(paint);
    waiting = true;
  }

  function hold({ x, y }) {
    scissors.style.left = `${(x / SIZE.width) * 100}%`;
    scissors.style.top = `${(y / SIZE.height) * 100}%`;
  }

  function lay() {
    glued.ctx.clearRect(0, 0, SIZE.width, SIZE.height);
    paintScrap(glued, scrapInk({ name: print, ...PRINT }));
    loose = path = grip = null;
    show();
  }

  /** Cuts out what is inside of the path, and returns whether there is a loose piece now. The last one is glued down. */
  async function cut() {
    const outline = outlineOf(path);
    path = null;
    show();
    if (!outline) return false;
    if (loose) paintScrap(glued, scrapInk(loose));
    loose = null;
    busy = true;
    const mine = begun;
    const name = await cutOut(outline, (piece) => {
      piece.fillStyle = PAPER;
      piece.fillRect(0, 0, SIZE.width, SIZE.height);
      piece.drawImage(glued.canvas, 0, 0);
    });
    busy = false;
    if (mine !== begun) return false;
    paintCut(glued, cutInk(outline));
    const [xs, ys] = [0, 1].map((axis) => outline.map((corner) => corner[axis]));
    const { width, height } = scrapNamed(name);
    loose = { name, x: Math.min(...xs) + width / 2, y: Math.min(...ys) + height / 2, angle: 0 };
    show();
    return true;
  }

  /** Calls `draw` with a number from 0 to 1 that grows, and returns whether nobody came in between. */
  function over(milliseconds, draw) {
    if (!animate.matches) {
      draw(1);
      return true;
    }
    const mine = begun;
    return new Promise((resolve) => {
      let [t, before] = [0, null];
      const step = (now) => {
        if (mine !== begun) return resolve(false);
        // After a pause, for example in another tab, it goes on where it was.
        t = Math.min(t + Math.min(now - (before ?? now), 40) / milliseconds, 1);
        before = now;
        draw(t);
        if (t === 1) resolve(true);
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /** Cuts out the mountain and lays it beside the photo. */
  async function demonstrate() {
    const whole = createPath();
    const done = await over(CUT_MILLISECONDS, (t) => {
      path = whole.slice(0, Math.max(Math.ceil(whole.length * t), 1));
      const [x, y] = path.at(-1);
      hold({ x, y });
      show();
    });
    if (!done || !(await cut())) return;
    const from = loose;
    const [x, y] = whole.at(-1);
    await over(MOVE_MILLISECONDS, (t) => {
      const eased = t * t * (3 - 2 * t);
      const between = (start, end) => Math.round(mix(start, end, eased));
      loose = {
        name: from.name,
        x: between(from.x, NEW_PLACE.x),
        y: between(from.y, NEW_PLACE.y),
        angle: between(0, NEW_PLACE.angle),
      };
      hold({ x: between(x, RESTING_PLACE.x), y: between(y, RESTING_PLACE.y) });
      show();
    });
  }

  /** The place on the sheet, whichever way it's turned. */
  const placeOf = ({ offsetX, offsetY }) => ({
    x: Math.min(Math.max((offsetX / sheet.offsetWidth) * SIZE.width, 0), SIZE.width),
    y: Math.min(Math.max((offsetY / sheet.offsetHeight) * SIZE.height, 0), SIZE.height),
  });

  function isOnLoose({ x, y }) {
    if (!loose) return false;
    const { width, height, outline } = scrapNamed(loose.name);
    const [dx, dy] = turn([x - loose.x, y - loose.y], -loose.angle);
    const shape = new Path2D(`M${outline.map((corner) => corner.join(' ')).join('L')}Z`);
    return ctx.isPointInPath(shape, dx + width / 2, dy + height / 2);
  }

  sheet.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || busy) return;
    begun++;
    taken = true;
    const place = placeOf(event);
    path = null;
    if (isOnLoose(place)) grip = { x: loose.x - place.x, y: loose.y - place.y };
    else path = [[place.x, place.y]];
    hold(place);
    show();
  });
  sheet.addEventListener('pointermove', (event) => {
    if (!event.isPrimary || busy || !taken) return;
    const place = placeOf(event);
    if (grip) loose = { ...loose, x: Math.round(place.x + grip.x), y: Math.round(place.y + grip.y) };
    else path?.push([place.x, place.y]);
    sheet.classList.toggle('grabs', grip !== null || (!path && isOnLoose(place)));
    hold(place);
    if (grip || path) show();
  });
  const finish = ({ isPrimary }) => {
    if (!isPrimary || !taken) return;
    grip = null;
    if (path) cut();
  };
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, finish);

  fresh.addEventListener('click', () => {
    begun++;
    lay();
  });

  // Whoever jumps here can see the sheet before the photo has arrived.
  const ready = new Promise((resolve) => whenNear(sheet, resolve)).then(async () => {
    const photo = Object.assign(new Image(), { src: sheet.dataset.photo });
    await photo.decode();
    const [width, height] = [PHOTO.width + BORDER * 2, PHOTO.height + BORDER * 2];
    print = await cutOut([[0, 0], [width, 0], [width, height], [0, height]], (paper) => {
      paper.fillStyle = '#fcfaf5';
      paper.fillRect(0, 0, width, height);
      paper.drawImage(photo, BORDER, BORDER, PHOTO.width, PHOTO.height);
    });
    busy = fresh.disabled = false;
    lay();
  });
  new IntersectionObserver(
    async ([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      await ready;
      if (begun === 0) demonstrate();
    },
    { threshold: 0.5 },
  ).observe(sheet);
}
