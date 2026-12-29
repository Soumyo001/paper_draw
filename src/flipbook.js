const DEFAULT_SPEED = 8;
const MIN_VIDEO_FRAME_RATE = 24;
const MIN_VIDEO_SECONDS = 3;

/**
 * Plays the layers as the pages of a flipbook.
 * Dispatches `change` when playback starts or stops, or when it becomes (un)available.
 */
export class Flipbook extends EventTarget {
  #layers;
  #nextTurn = null;
  #wasReady = false;

  playing = false;
  /** Pages per second. */
  speed = DEFAULT_SPEED;
  /** Whether the previous page shows through faintly while drawing. */
  onionSkin = false;

  constructor(layers) {
    super();
    this.#layers = layers;
    for (const type of ['change', 'paint']) layers.addEventListener(type, () => this.#checkReady());
  }

  /** Every layer up to the last one with ink, so unused layers at the end aren't shown. */
  get pages() {
    const { layers } = this.#layers;
    return layers.slice(0, layers.findLastIndex((layer) => layer.hasInk) + 1);
  }

  /** An animation takes at least two pages. */
  get ready() {
    return this.pages.length > 1;
  }

  /** The page to show through the active one, if any. */
  get ghost() {
    if (!this.onionSkin || this.playing) return null;
    const { layers, active } = this.#layers;
    return layers[layers.indexOf(active) - 1] ?? null;
  }

  /** The frames of a video. Short animations repeat until it lasts a few seconds. */
  get film() {
    const { pages, speed } = this;
    // Players dislike very low frame rates, so each page spans several frames.
    const framesPerPage = Math.ceil(MIN_VIDEO_FRAME_RATE / speed);
    const loops = Math.ceil((MIN_VIDEO_SECONDS * speed) / pages.length);
    return {
      frameRate: speed * framesPerPage,
      frameCount: loops * pages.length * framesPerPage,
      pageAt: (frame) => pages[Math.floor(frame / framesPerPage) % pages.length],
    };
  }

  play() {
    if (this.playing || !this.ready) return;
    this.playing = true;
    this.#nextTurn = null;
    this.dispatchEvent(new Event('change'));
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.dispatchEvent(new Event('change'));
  }

  /** Turns the page when its time is up. */
  update(seconds) {
    if (!this.playing) return;
    this.#nextTurn ??= seconds + 1 / this.speed;
    if (seconds < this.#nextTurn) return;

    const { pages } = this;
    this.#layers.select(pages[(pages.indexOf(this.#layers.active) + 1) % pages.length]);
    // Keep a steady beat, but don't rush through pages after a hiccup.
    this.#nextTurn = Math.max(this.#nextTurn + 1 / this.speed, seconds);
  }

  #checkReady() {
    if (this.ready === this.#wasReady) return;
    this.#wasReady = this.ready;
    if (!this.ready) this.pause();
    this.dispatchEvent(new Event('change'));
  }
}
