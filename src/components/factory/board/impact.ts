// The board's impacts (SPEC §16.4 items 1–3, 7): a nudge away from a hit, a shake, a punch of the
// board (scale 1.02 → 1) and a hit-stop that freezes the effects layer for a moment. They are
// transforms on a wrapper around the board, written per frame by `BoardImpact` while one runs.
// Amplitudes are capped (nudge 2 px, shake at most 6 px, punch 1.02); several impacts at once do
// not add up: the strongest one wins (per channel: the move, the scale, the stop). Under reduced
// motion nothing moves and nothing freezes. No DOM here: time comes in as `now` (ms).

/** Hard caps of the impacts. */
export const IMPACT_CAPS = { nudgePx: 2, shakePx: 6, punchScale: 1.02, hitStopMs: 70 } as const;
/** How long each impact plays. */
export const IMPACT_MS = { nudge: 110, shake: 260, punch: 170 } as const;

export type Impact =
  /** A push of `px` (≤ 2) in the direction (dx, dy) (normalised here). */
  | { kind: "nudge"; dx: number; dy: number; px?: number }
  /** A shake of `px` (≤ 6). */
  | { kind: "shake"; px: number }
  /** The board's punch: scale `scale` (≤ 1.02) back to 1. */
  | { kind: "punch"; scale?: number }
  /** The effects layer stands still for `ms` (≤ 70). */
  | { kind: "hitStop"; ms?: number };

export interface ImpactFrame {
  /** Whole px. */
  x: number;
  y: number;
  scale: number;
  /** The effects layer is frozen (hit-stop). */
  frozen: boolean;
  /** Something is still playing (keep sampling). */
  active: boolean;
}

export const REST_FRAME: ImpactFrame = { x: 0, y: 0, scale: 1, frozen: false, active: false };

interface Move {
  kind: "nudge" | "shake";
  /** Unit direction of a nudge. */
  dx: number;
  dy: number;
  px: number;
  start: number;
  ms: number;
}

interface Scale {
  amount: number;
  start: number;
  ms: number;
}

/** The pixel pattern of a shake: eight whole-pixel steps that die down. */
const SHAKE_PATTERN: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0.5],
  [0.5, -1],
  [-0.75, -0.5],
  [0.75, 0.75],
  [-0.5, 0.25],
  [0.25, -0.5],
  [0, 0],
];

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

/** Amplitude of a move left at `now` (what a newer impact must beat). */
function moveLeft(m: Move | null, now: number): number {
  if (!m) return 0;
  const t = (now - m.start) / m.ms;
  if (t >= 1) return 0;
  return m.px * (1 - Math.max(0, t));
}

function scaleLeft(s: Scale | null, now: number): number {
  if (!s) return 0;
  const t = (now - s.start) / s.ms;
  if (t >= 1) return 0;
  return s.amount * (1 - Math.max(0, t));
}

export class ImpactStore {
  private move: Move | null = null;
  private scale: Scale | null = null;
  private stopUntil = -Infinity;
  private listeners = new Set<() => void>();
  /** Reduced motion: impacts are dropped. */
  reduced = false;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Plays the impacts of one moment; the strongest of each channel wins, nothing adds up. */
  push(impacts: readonly Impact[], now: number): void {
    if (this.reduced || impacts.length === 0) return;
    let changed = false;
    let bestMove: Move | null = null;
    let bestScale: Scale | null = null;
    let stop = 0;
    for (const i of impacts) {
      if (i.kind === "nudge") {
        const len = Math.hypot(i.dx, i.dy);
        const px = clamp(i.px ?? IMPACT_CAPS.nudgePx, 0, IMPACT_CAPS.nudgePx);
        const m: Move = { kind: "nudge", dx: len > 0 ? i.dx / len : 0, dy: len > 0 ? i.dy / len : -1, px, start: now, ms: IMPACT_MS.nudge };
        if (!bestMove || m.px > bestMove.px) bestMove = m;
      } else if (i.kind === "shake") {
        const px = clamp(i.px, 0, IMPACT_CAPS.shakePx);
        const m: Move = { kind: "shake", dx: 0, dy: 0, px, start: now, ms: IMPACT_MS.shake };
        if (!bestMove || m.px > bestMove.px || (m.px === bestMove.px && bestMove.kind === "nudge")) bestMove = m;
      } else if (i.kind === "punch") {
        const amount = clamp((i.scale ?? IMPACT_CAPS.punchScale) - 1, 0, IMPACT_CAPS.punchScale - 1);
        if (!bestScale || amount > bestScale.amount) bestScale = { amount, start: now, ms: IMPACT_MS.punch };
      } else {
        stop = Math.max(stop, clamp(i.ms ?? IMPACT_CAPS.hitStopMs, 0, IMPACT_CAPS.hitStopMs));
      }
    }
    if (bestMove && bestMove.px > 0 && bestMove.px >= moveLeft(this.move, now)) {
      this.move = bestMove;
      changed = true;
    }
    if (bestScale && bestScale.amount > 0 && bestScale.amount >= scaleLeft(this.scale, now)) {
      this.scale = bestScale;
      changed = true;
    }
    if (stop > 0 && now + stop > this.stopUntil) {
      this.stopUntil = now + stop;
      changed = true;
    }
    if (changed) for (const l of this.listeners) l();
  }

  /** The wrapper's transform at `now`. */
  sample(now: number): ImpactFrame {
    let x = 0;
    let y = 0;
    let scale = 1;
    let active = false;
    const m = this.move;
    if (m) {
      const t = (now - m.start) / m.ms;
      if (t >= 1) this.move = null;
      else {
        active = true;
        const tt = Math.max(0, t);
        if (m.kind === "nudge") {
          // Out at once, back over the time (ease-out: a punchy push).
          const k = m.px * (1 - tt) * (1 - tt);
          x = m.dx * k;
          y = m.dy * k;
        } else {
          const step = SHAKE_PATTERN[Math.min(SHAKE_PATTERN.length - 1, Math.floor(tt * SHAKE_PATTERN.length))];
          const k = m.px * (1 - tt * 0.6);
          x = step[0] * k;
          y = step[1] * k;
        }
      }
    }
    const s = this.scale;
    if (s) {
      const t = (now - s.start) / s.ms;
      if (t >= 1) this.scale = null;
      else {
        active = true;
        const tt = Math.max(0, t);
        scale = 1 + s.amount * (1 - tt) * (1 - tt);
      }
    }
    const frozen = now < this.stopUntil;
    if (frozen) active = true;
    // Whole pixels (the chunky look), never past the caps.
    const cap = IMPACT_CAPS.shakePx;
    return { x: clamp(Math.round(x), -cap, cap), y: clamp(Math.round(y), -cap, cap), scale, frozen, active };
  }

  /** Drops whatever plays (a new game, a load, reduced motion switched on). */
  reset(): void {
    this.move = null;
    this.scale = null;
    this.stopUntil = -Infinity;
    for (const l of this.listeners) l();
  }
}
