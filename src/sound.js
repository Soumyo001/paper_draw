const STORAGE_KEY = 'sound';

/** What each tool sounds like on paper: filtered noise, louder the faster it moves. */
const RUBBING = {
  pen: { frequency: 3400, sharpness: 0.8, volume: 0.055 },
  pencil: { frequency: 2300, sharpness: 0.5, volume: 0.09 },
  crayon: { frequency: 1300, sharpness: 0.4, volume: 0.1 },
  marker: { frequency: 5200, sharpness: 1.6, volume: 0.05 },
  cut: { frequency: 4200, sharpness: 2.2, volume: 0.07 },
  brush: { frequency: 700, sharpness: 0.35, volume: 0.07 },
  eraser: { frequency: 900, sharpness: 0.6, volume: 0.1 },
  finger: { frequency: 480, sharpness: 0.5, volume: 0.07 },
};
/** The speed, in world units per second, at which a tool is at its loudest. */
const LOUDEST_SPEED = 18;

/** The sounds of the desk. They are generated, so there is nothing to download. */
export class Sound {
  #context = null;
  #noise;
  #filter;
  #volume;
  #enabled = localStorage.getItem(STORAGE_KEY) !== 'off';

  constructor() {
    // Browsers only allow sound after the user has done something.
    window.addEventListener('pointerdown', () => this.#wake(), { capture: true });
  }

  get enabled() {
    return this.#enabled;
  }

  set enabled(enabled) {
    this.#enabled = enabled;
    localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
    this.#wake();
  }

  #wake() {
    if (!this.#enabled) return this.#context?.suspend();
    if (this.#context) return this.#context.resume();

    const context = new AudioContext();
    this.#noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.#noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    this.#filter = new BiquadFilterNode(context, { type: 'bandpass' });
    this.#volume = new GainNode(context, { gain: 0 });
    const source = new AudioBufferSourceNode(context, { buffer: this.#noise, loop: true });
    source.connect(this.#filter).connect(this.#volume).connect(context.destination);
    source.start();
    this.#context = context;
  }

  /** Call this whenever a tool moves over the paper. It falls silent by itself. */
  rub(tool, speed) {
    if (!this.#context || !this.#enabled || tool === 'lamp') return;
    const { frequency, sharpness, volume } = RUBBING[tool.replace('graphite', 'pencil').split(/[:#]/)[0]] ?? RUBBING.pen;
    const now = this.#context.currentTime;
    const loudness = Math.min(speed / LOUDEST_SPEED, 1) ** 0.6;
    // The grain of the paper makes it uneven.
    const grain = 0.65 + Math.random() * 0.35;

    this.#filter.frequency.setTargetAtTime(frequency * (0.85 + loudness * 0.3), now, 0.02);
    this.#filter.Q.value = sharpness;
    const { gain } = this.#volume;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(volume * loudness * grain, now, 0.012);
    gain.setTargetAtTime(0, now + 0.05, 0.03);
  }

  /** A tool or a switch being touched. */
  click() {
    this.#burst({ frequency: 1700, volume: 0.12, length: 0.03 });
  }

  /** A drop falling into the inkwell. */
  drop() {
    const context = this.#context;
    if (!context || !this.#enabled) return;
    const now = context.currentTime;
    const tone = new OscillatorNode(context, { frequency: 420 });
    const envelope = new GainNode(context, { gain: 0 });
    // The pitch rises as the bubble closes.
    tone.frequency.exponentialRampToValueAtTime(1150, now + 0.07);
    envelope.gain.setValueAtTime(0.13, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    tone.connect(envelope).connect(context.destination);
    tone.start(now);
    tone.stop(now + 0.12);
  }

  /** A sheet of paper being crumpled up, or folded, which takes longer and is less wild. */
  rustle({ bursts = 16, seconds = 0.72 } = {}) {
    for (let i = 0; i < bursts; i++) {
      const delay = ((i + Math.random() * 0.7) * seconds) / bursts;
      const volume = 0.05 + Math.random() * 0.12;
      this.#burst({ delay, frequency: 1500 + Math.random() * 3500, volume, length: 0.03 + Math.random() * 0.05 });
    }
  }

  /** A stamp being pressed into wax. */
  press() {
    this.#burst({ frequency: 170, volume: 0.7, length: 0.14 });
    this.#burst({ delay: 0.02, frequency: 700, volume: 0.12, length: 0.08 });
  }

  /** A seal breaking. */
  crack() {
    this.#burst({ frequency: 2600, volume: 0.5, length: 0.03 });
    for (const delay of [0.035, 0.06, 0.11]) this.#burst({ delay, frequency: 1900 + delay * 9000, volume: 0.2, length: 0.025 });
  }

  #burst({ delay = 0, frequency, volume, length }) {
    const context = this.#context;
    if (!context || !this.#enabled) return;
    const start = context.currentTime + delay;
    const source = new AudioBufferSourceNode(context, { buffer: this.#noise });
    const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency, Q: 1.2 });
    const envelope = new GainNode(context, { gain: 0 });
    envelope.gain.setValueAtTime(volume, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(envelope).connect(context.destination);
    source.start(start, Math.random(), length);
  }
}
