// Sound effects: a tiny WebAudio synth, no audio files. One AudioContext is created lazily on the
// first sound (browsers only allow it after a user gesture). Every browser call is guarded, so a
// missing or blocked audio stack only means silence, never an error.
export type SfxName = "correct" | "wrong" | "buy" | "title" | "achievement" | "promote" | "click";

export interface SfxSettings {
  /** 0..1 */
  volume: number;
  muted: boolean;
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

/** Plays one effect. Silent when muted, at volume 0, or when audio is unavailable. Never throws. */
export function playSfx(name: SfxName, settings: SfxSettings): void {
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
    const start = ctx.currentTime + 0.01;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type ?? "sine";
      const t0 = start + note.at;
      const t1 = t0 + note.dur;
      osc.frequency.setValueAtTime(note.freq, t0);
      if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, t1);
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
