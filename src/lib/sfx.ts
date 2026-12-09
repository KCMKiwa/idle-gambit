// Sound effects: a tiny WebAudio synth, no audio files. One AudioContext is created lazily on the
// first sound (browsers only allow it after a user gesture). Every browser call is guarded, so a
// missing or blocked audio stack only means silence, never an error.
export type SfxName =
  | "correct"
  | "wrong"
  | "buy"
  | "title"
  | "achievement"
  | "promote"
  | "click"
  | "move"
  | "capture"
  | "check"
  | "mate"
  | "coin"
  | "brilliant"
  | "combo"
  | "comboBreak"
  | "golden"
  | "heartBreak"
  | "ceremony"
  | "brilliantMate"
  | "immortal"
  | "perfectCut"
  | "castled"
  | "hit"
  | "tick";

export interface SfxSettings {
  /** 0..1 */
  volume: number;
  muted: boolean;
}

export interface SfxOptions {
  /**
   * Pitch shift in semitones, clamped to -12..24. The coin sound rises with the combo this way:
   * `playSfx("coin", settings, { step: combo })`.
   */
  step?: number;
}

interface Note {
  /** Frequency in Hz. */
  freq: number;
  /** Start offset in seconds. */
  at: number;
  /** Length in seconds. */
  dur: number;
  type?: OscillatorType;
  /** Relative loudness 0..1. */
  gain?: number;
  /** Optional end frequency for a slide. */
  to?: number;
}

const SOUNDS: Record<SfxName, Note[]> = {
  // Two rising notes (E5 → A5).
  correct: [
    { freq: 659.3, at: 0, dur: 0.09, type: "triangle" },
    { freq: 880, at: 0.08, dur: 0.14, type: "triangle" },
  ],
  // Low, soft buzz.
  wrong: [{ freq: 150, at: 0, dur: 0.22, type: "sawtooth", gain: 0.35, to: 120 }],
  // Short coin-like blip.
  buy: [
    { freq: 1046.5, at: 0, dur: 0.05, type: "square", gain: 0.3 },
    { freq: 1568, at: 0.04, dur: 0.08, type: "square", gain: 0.25 },
  ],
  click: [{ freq: 1200, at: 0, dur: 0.03, type: "triangle", gain: 0.4 }],
  // Small fanfare: C5 E5 G5 C6.
  title: [
    { freq: 523.3, at: 0, dur: 0.12, type: "triangle" },
    { freq: 659.3, at: 0.11, dur: 0.12, type: "triangle" },
    { freq: 784, at: 0.22, dur: 0.12, type: "triangle" },
    { freq: 1046.5, at: 0.33, dur: 0.35, type: "triangle" },
  ],
  // Bright sparkle.
  achievement: [
    { freq: 1318.5, at: 0, dur: 0.08, type: "sine" },
    { freq: 1760, at: 0.07, dur: 0.08, type: "sine" },
    { freq: 2093, at: 0.14, dur: 0.2, type: "sine", gain: 0.7 },
  ],
  // Rising sweep and a chord.
  promote: [
    { freq: 261.6, at: 0, dur: 0.35, type: "triangle", to: 523.3 },
    { freq: 523.3, at: 0.32, dur: 0.45, type: "triangle", gain: 0.7 },
    { freq: 659.3, at: 0.32, dur: 0.45, type: "triangle", gain: 0.6 },
    { freq: 784, at: 0.32, dur: 0.45, type: "triangle", gain: 0.6 },
  ],
  // A piece set down on wood: a low knock that drops fast, with a short click on top.
  move: [
    { freq: 210, at: 0, dur: 0.07, type: "sine", gain: 0.9, to: 95 },
    { freq: 820, at: 0, dur: 0.025, type: "triangle", gain: 0.3, to: 320 },
  ],
  // A heavier knock and a short crunch.
  capture: [
    { freq: 170, at: 0, dur: 0.1, type: "sine", gain: 0.95, to: 70 },
    { freq: 380, at: 0.005, dur: 0.07, type: "square", gain: 0.2, to: 110 },
    { freq: 1300, at: 0, dur: 0.03, type: "triangle", gain: 0.3, to: 500 },
  ],
  // Two quick alert notes (A5 → E6).
  check: [
    { freq: 880, at: 0, dur: 0.07, type: "square", gain: 0.2 },
    { freq: 1318.5, at: 0.07, dur: 0.14, type: "square", gain: 0.2 },
  ],
  // The knock, then a rising major run that lands on a bass note.
  mate: [
    { freq: 170, at: 0, dur: 0.09, type: "sine", gain: 0.9, to: 70 },
    { freq: 523.3, at: 0.06, dur: 0.09, type: "triangle" },
    { freq: 659.3, at: 0.14, dur: 0.09, type: "triangle" },
    { freq: 784, at: 0.22, dur: 0.09, type: "triangle" },
    { freq: 1046.5, at: 0.3, dur: 0.4, type: "triangle" },
    { freq: 130.8, at: 0.3, dur: 0.4, type: "triangle", gain: 0.6 },
  ],
  // The classic two-note coin (B5 → E6); shift it with `step`.
  coin: [
    { freq: 987.8, at: 0, dur: 0.05, type: "square", gain: 0.2 },
    { freq: 1318.5, at: 0.045, dur: 0.13, type: "square", gain: 0.18 },
  ],
  // A fast bright arpeggio (E6 G#6 B6 E7).
  brilliant: [
    { freq: 1318.5, at: 0, dur: 0.06, type: "sine", gain: 0.7 },
    { freq: 1661.2, at: 0.05, dur: 0.06, type: "sine", gain: 0.7 },
    { freq: 1975.5, at: 0.1, dur: 0.06, type: "sine", gain: 0.65 },
    { freq: 2637, at: 0.15, dur: 0.26, type: "sine", gain: 0.5 },
  ],
  // A quick slide up and a pop: the combo multiplier went up.
  combo: [
    { freq: 523.3, at: 0, dur: 0.08, type: "triangle", to: 784 },
    { freq: 1046.5, at: 0.07, dur: 0.11, type: "triangle", gain: 0.7 },
  ],
  // The streak falls: a soft slide down.
  comboBreak: [
    { freq: 440, at: 0, dur: 0.24, type: "triangle", gain: 0.5, to: 150 },
    { freq: 220, at: 0.02, dur: 0.26, type: "sine", gain: 0.4, to: 80 },
  ],
  // A twinkle for the Golden Knight (D6 G6 B6 D7).
  golden: [
    { freq: 1174.7, at: 0, dur: 0.07, type: "sine", gain: 0.7 },
    { freq: 1568, at: 0.06, dur: 0.07, type: "sine", gain: 0.7 },
    { freq: 1975.5, at: 0.12, dur: 0.07, type: "sine", gain: 0.6 },
    { freq: 2349.3, at: 0.18, dur: 0.24, type: "sine", gain: 0.45 },
  ],
  // A small crack and two falling notes: a heart is lost.
  heartBreak: [
    { freq: 190, at: 0, dur: 0.05, type: "square", gain: 0.2, to: 90 },
    { freq: 392, at: 0.03, dur: 0.13, type: "triangle", gain: 0.7, to: 330 },
    { freq: 261.6, at: 0.16, dur: 0.22, type: "triangle", gain: 0.6, to: 196 },
  ],
  // A full second of fanfare: three pick-up notes, a climb and a held chord.
  ceremony: [
    { freq: 523.3, at: 0, dur: 0.1, type: "triangle" },
    { freq: 523.3, at: 0.12, dur: 0.06, type: "triangle", gain: 0.8 },
    { freq: 523.3, at: 0.19, dur: 0.06, type: "triangle", gain: 0.8 },
    { freq: 659.3, at: 0.26, dur: 0.12, type: "triangle" },
    { freq: 784, at: 0.38, dur: 0.12, type: "triangle" },
    { freq: 1046.5, at: 0.5, dur: 0.55, type: "triangle" },
    { freq: 784, at: 0.5, dur: 0.55, type: "triangle", gain: 0.5 },
    { freq: 659.3, at: 0.5, dur: 0.55, type: "triangle", gain: 0.5 },
    { freq: 130.8, at: 0.5, dur: 0.55, type: "triangle", gain: 0.5 },
  ],
  // A Brilliant checkmate (version 3.1): the knock, a bell-like double hit and a high sparkle.
  brilliantMate: [
    { freq: 170, at: 0, dur: 0.08, type: "sine", gain: 0.8, to: 80 },
    { freq: 1568, at: 0.05, dur: 0.09, type: "square", gain: 0.22 },
    { freq: 2093, at: 0.12, dur: 0.09, type: "square", gain: 0.2 },
    { freq: 2637, at: 0.19, dur: 0.12, type: "sine", gain: 0.6 },
    { freq: 3136, at: 0.26, dur: 0.3, type: "sine", gain: 0.45 },
  ],
  // An Immortal: a long fanfare, a climb in two octaves and a held major chord over a bass.
  immortal: [
    { freq: 392, at: 0, dur: 0.1, type: "triangle" },
    { freq: 523.3, at: 0.1, dur: 0.1, type: "triangle" },
    { freq: 659.3, at: 0.2, dur: 0.1, type: "triangle" },
    { freq: 784, at: 0.3, dur: 0.1, type: "triangle" },
    { freq: 1046.5, at: 0.4, dur: 0.1, type: "triangle" },
    { freq: 1318.5, at: 0.5, dur: 0.8, type: "triangle", gain: 0.8 },
    { freq: 1046.5, at: 0.5, dur: 0.8, type: "triangle", gain: 0.6 },
    { freq: 784, at: 0.5, dur: 0.8, type: "triangle", gain: 0.6 },
    { freq: 98, at: 0.5, dur: 0.8, type: "triangle", gain: 0.7 },
  ],
  // A Perfect Cut: a clean high ping that slides up.
  perfectCut: [
    { freq: 1760, at: 0, dur: 0.05, type: "triangle", gain: 0.5, to: 2349.3 },
    { freq: 2637, at: 0.05, dur: 0.14, type: "sine", gain: 0.45 },
  ],
  // A hand hit on a piece (version 4): a short dull thump on plastic, quieter than a capture.
  hit: [
    { freq: 240, at: 0, dur: 0.05, type: "sine", gain: 0.7, to: 120 },
    { freq: 900, at: 0, dur: 0.018, type: "triangle", gain: 0.22, to: 420 },
  ],
  // The chess clock's last seconds: a short, quiet wooden tick (a high click over a low tock).
  tick: [
    { freq: 1650, at: 0, dur: 0.018, type: "square", gain: 0.12, to: 1200 },
    { freq: 330, at: 0, dur: 0.04, type: "sine", gain: 0.35, to: 220 },
  ],
  // Castling blocks a check: a low clang and a short rising answer.
  castled: [
    { freq: 220, at: 0, dur: 0.12, type: "square", gain: 0.25, to: 180 },
    { freq: 440, at: 0.1, dur: 0.08, type: "triangle", gain: 0.7 },
    { freq: 659.3, at: 0.17, dur: 0.16, type: "triangle", gain: 0.6 },
  ],
};

/** Master loudness at volume 1; keeps the synth comfortably quiet. */
const MASTER = 0.18;

let context: AudioContext | null = null;
let unavailable = false;

/** Browsers refuse audio before the first user gesture; skip sounds until then (no console noise). */
function userHasInteracted(): boolean {
  try {
    const activation = (globalThis.navigator as Navigator | undefined)?.userActivation;
    return activation ? activation.hasBeenActive : true;
  } catch {
    return true;
  }
}

function getContext(): AudioContext | null {
  if (unavailable) return null;
  if (context) return context;
  if (!userHasInteracted()) return null;
  try {
    const w = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) {
      unavailable = true;
      return null;
    }
    context = new Ctor();
    return context;
  } catch {
    unavailable = true;
    return null;
  }
}

/** Every effect name, for menus and tests. */
export const SFX_NAMES = Object.keys(SOUNDS) as SfxName[];

/** Frequency factor of a pitch shift in semitones. */
function pitchFactor(step: number | undefined): number {
  if (step === undefined || !Number.isFinite(step)) return 1;
  return 2 ** (Math.min(24, Math.max(-12, step)) / 12);
}

/**
 * Plays one effect. Silent when muted, at volume 0, or when audio is unavailable. Never throws.
 * `options.step` shifts the pitch in semitones (the coin sound rises with the combo).
 */
export function playSfx(name: SfxName, settings: SfxSettings, options?: SfxOptions): void {
  try {
    const volume = Number.isFinite(settings.volume) ? Math.min(1, Math.max(0, settings.volume)) : 0;
    if (settings.muted || volume <= 0) return;
    const notes = SOUNDS[name];
    if (!notes) return;
    const ctx = getContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const pitch = pitchFactor(options?.step);
    const start = ctx.currentTime + 0.01;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type ?? "sine";
      const t0 = start + note.at;
      const t1 = t0 + note.dur;
      osc.frequency.setValueAtTime(note.freq * pitch, t0);
      if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to * pitch, t1);
      const peak = Math.max(0.0001, MASTER * volume * (note.gain ?? 1));
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }
  } catch {
    // Audio is decoration; ignore every failure.
  }
}
