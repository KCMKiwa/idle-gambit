// The Board screen's effects layer (SPEC §15.9, budget of task 36): the one-shot flashes of the lib
// (`flashesSince`) turned into short-lived effects with hard caps (12 damage numbers and at most 3
// on one square, 8 capture bursts, 6 coins, 6 small tags: the oldest goes first), per-piece hit and lunge counters, the
// checkmate stamp (or a compact "+N #" at the king when mates come faster than every 3 s), the
// Brilliant stamp (at most one per 1.2 s), the clock burn, the FLAG FELL stamp, and the sounds to
// play. A small external store with its own state, read through `useSyncExternalStore` by the
// layers that need each part, so the big tree does not re-render for an effect. No game maths:
// it only reads what the flash says.
import type { BlackKind, BlackPiece, Flash } from "@/lib/factory";
import type { SfxName } from "@/lib/sfx";
import { CAPTURE_BURST_MS, COIN_FLY_MS, DAMAGE_POP_MS, MATE_STAMP_MS, type ArenaPoint, type DamagePopVariant } from "../art";
import { formatAmount, formatWhole } from "../view";

export const FX_CAPS = { pops: 12, bursts: 8, coins: 6, marks: 6 } as const;
/** At most this many damage numbers on one square at once (the oldest goes first). */
export const POPS_PER_SQUARE = 3;
/** Checkmates closer together than this show the compact "+N #" instead of the big stamp. */
export const COMPACT_MATE_MS = 3000;
/** At most one BRILLIANT MOVE!! stamp in this long. */
export const BRILLIANT_STAMP_GAP_MS = 1200;
/** How long a small tag ("+4 #", "PARRIED!") and the FLAG FELL stamp stay. */
export const MARK_MS = 900;
export const FLAG_STAMP_MS = 1400;

export interface PopFx {
  id: number;
  square: number;
  amount: string;
  variant: DamagePopVariant;
  offsetX: number;
}

export interface BurstFx {
  id: number;
  square: number;
  kind: BlackKind;
  golden: boolean;
}

export interface CoinFx {
  id: number;
  from: ArenaPoint;
  to: ArenaPoint;
}

export type MarkTone = "mate" | "good" | "bad" | "gold" | "info";

/** A small tag over a square: the compact checkmate, PARRIED!, CASTLED, BLITZ! … */
export interface MarkFx {
  id: number;
  square: number;
  text: string;
  tone: MarkTone;
}

export interface FxSnapshot {
  pops: readonly PopFx[];
  bursts: readonly BurstFx[];
  coins: readonly CoinFx[];
  marks: readonly MarkFx[];
  /** Hits per black piece id (the piece's `hitKey`). */
  hits: Readonly<Record<number, number>>;
  /** The last strike of each white piece id: its target square and a counter (the lunge). */
  bumps: Readonly<Record<number, { to: number; n: number }>>;
  /** The mated king lying on its square until the next game. */
  topple: { id: number; square: number } | null;
  /** The big CHECKMATE! stamp (its key changes per stamp). */
  mate: { key: number; gain: string; immortal: boolean } | null;
  /** The board's white flash on a checkmate. */
  flashKey: number;
  /** BRILLIANT MOVE!! near a square. */
  brilliant: { key: number; square: number } | null;
  /** +1 per missed CHECK! (the clock's burn), with the seconds burned. */
  burnKey: number;
  burnText: string;
  /** FLAG FELL over the board after a lost fight. */
  flag: { key: number } | null;
}

export const EMPTY_FX: FxSnapshot = {
  pops: [],
  bursts: [],
  coins: [],
  marks: [],
  hits: {},
  bumps: {},
  topple: null,
  mate: null,
  flashKey: 0,
  brilliant: null,
  burnKey: 0,
  burnText: "−5 s",
  flag: null,
};

export interface SoundCue {
  name: SfxName;
  /** Pitch step in semitones (the capture rises with Tempo). */
  step?: number;
  /** Throttle gap in ms (`playThrottled`). */
  gapMs: number;
}

export interface IngestContext {
  /** Wall clock in ms (performance.now), for the compact checkmate and the stamp throttle. */
  now: number;
  /** The black pieces after the flashes (a hit's piece gets its `hitKey`). */
  black: readonly Pick<BlackPiece, "id" | "square" | "kind">[];
  /** Tempo 0..1: the capture sound's pitch. */
  tempo: number;
  /** Where a coin flies from (a square) and to (the gold counter), in stage px; null: no coin. */
  coinPath?: (square: number) => { from: ArenaPoint; to: ArenaPoint } | null;
}

export interface IngestResult {
  sounds: SoundCue[];
  /** Shake the stage with this strength (0 = no shake). */
  shake: number;
}

type Timer = ReturnType<typeof setTimeout>;

/** Keeps the newest `cap` items. */
function capped<T>(list: readonly T[], item: T, cap: number): T[] {
  const next = list.length >= cap ? list.slice(list.length - cap + 1) : list.slice();
  next.push(item);
  return next;
}

/** A small sideways nudge so pops on one square do not stack exactly (deterministic per id). */
function nudge(id: number): number {
  return ((id * 37) % 21) - 10;
}

export class BoardFxStore {
  private snap: FxSnapshot = EMPTY_FX;
  private listeners = new Set<() => void>();
  private timers = new Set<Timer>();
  private nextId = 1;
  private lastMateAt = -Infinity;
  private lastBrilliantAt = -Infinity;
  private flagTimer: Timer | null = null;
  private mateTimer: Timer | null = null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): FxSnapshot => this.snap;

  /** Drops every effect and timer (a new game, a load, unmount). */
  reset(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.flagTimer = null;
    this.mateTimer = null;
    this.lastMateAt = -Infinity;
    this.lastBrilliantAt = -Infinity;
    this.set(EMPTY_FX);
  }

  private set(next: FxSnapshot): void {
    if (next === this.snap) return;
    this.snap = next;
    for (const l of this.listeners) l();
  }

  private later(ms: number, fn: () => void): Timer {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }

  private addPop(square: number, amount: string, variant: DamagePopVariant, patch: Partial<FxSnapshot>): Partial<FxSnapshot> {
    const id = this.nextId++;
    let list = patch.pops ?? this.snap.pops;
    const here = list.filter((p) => p.square === square);
    if (here.length >= POPS_PER_SQUARE) {
      const drop = new Set(here.slice(0, here.length - POPS_PER_SQUARE + 1).map((p) => p.id));
      list = list.filter((p) => !drop.has(p.id));
    }
    const pops = capped(list, { id, square, amount, variant, offsetX: nudge(id) }, FX_CAPS.pops);
    this.later(DAMAGE_POP_MS + 40, () => this.set({ ...this.snap, pops: this.snap.pops.filter((p) => p.id !== id) }));
    return { ...patch, pops };
  }

  private addMark(square: number, text: string, tone: MarkTone, patch: Partial<FxSnapshot>): Partial<FxSnapshot> {
    const id = this.nextId++;
    const marks = capped(patch.marks ?? this.snap.marks, { id, square, text, tone }, FX_CAPS.marks);
    this.later(MARK_MS, () => this.set({ ...this.snap, marks: this.snap.marks.filter((m) => m.id !== id) }));
    return { ...patch, marks };
  }

  /** Turns fresh flashes (oldest first) into effects; returns the sounds and the shake to play. */
  ingest(flashes: readonly Flash[], ctx: IngestContext): IngestResult {
    const sounds: SoundCue[] = [];
    let shake = 0;
    if (flashes.length === 0) return { sounds, shake };
    let p: Partial<FxSnapshot> = {};
    const pieceAt = (square: number) => ctx.black.find((b) => b.square === square);
    const hits = (): Record<number, number> => (p.hits ??= { ...this.snap.hits }) as Record<number, number>;
    for (const f of flashes) {
      switch (f.kind) {
        case "hit": {
          if (f.blocked) {
            p = this.addPop(f.square, "", "blocked", p);
            sounds.push({ name: "wrong", gapMs: 200 });
            break;
          }
          const piece = pieceAt(f.square);
          if (piece) {
            const h = hits();
            h[piece.id] = (h[piece.id] ?? 0) + 1;
          }
          // The splash of a wide hand only flashes its pieces: a number per neighbour is noise.
          const amount = formatAmount(f.damage);
          if (f.trick !== "reach" && amount !== "0") {
            p = this.addPop(f.square, `${amount}${f.twice ? " ×2" : ""}`, f.brilliant ? "brilliant" : "normal", p);
          }
          if (f.brilliant && f.by === "hand") {
            sounds.push({ name: "brilliant", gapMs: 200 });
            if (ctx.now - this.lastBrilliantAt >= BRILLIANT_STAMP_GAP_MS) {
              this.lastBrilliantAt = ctx.now;
              p.brilliant = { key: this.nextId++, square: f.square };
            }
          } else if (f.by === "hand") {
            sounds.push({ name: "hit", gapMs: 35 });
          }
          break;
        }
        case "strike": {
          if (!f.captured) {
            const bumps = (p.bumps ??= { ...this.snap.bumps }) as Record<number, { to: number; n: number }>;
            bumps[f.whiteId] = { to: f.to, n: (bumps[f.whiteId]?.n ?? 0) + 1 };
            const target = pieceAt(f.to);
            if (target) {
              const h = hits();
              h[target.id] = (h[target.id] ?? 0) + 1;
            }
            p = this.addPop(f.to, formatAmount(f.damage), "normal", p);
          }
          sounds.push({ name: "move", gapMs: 140 });
          break;
        }
        case "move":
          sounds.push({ name: "move", gapMs: 160 });
          break;
        case "capture": {
          if (f.piece === "king") {
            const id = this.nextId++;
            p.topple = { id, square: f.square };
          } else {
            const id = this.nextId++;
            p.bursts = capped(p.bursts ?? this.snap.bursts, { id, square: f.square, kind: f.piece, golden: f.golden }, FX_CAPS.bursts);
            this.later(CAPTURE_BURST_MS + 40, () => this.set({ ...this.snap, bursts: this.snap.bursts.filter((b) => b.id !== id) }));
            p = this.addPop(f.square, formatAmount(f.gold), "gold", p);
            sounds.push({ name: "capture", step: Math.round(Math.max(0, Math.min(1, ctx.tempo)) * 12), gapMs: 45 });
          }
          const path = ctx.coinPath?.(f.square) ?? null;
          if (path) {
            const id = this.nextId++;
            p.coins = capped(p.coins ?? this.snap.coins, { id, from: path.from, to: path.to }, FX_CAPS.coins);
            this.later(COIN_FLY_MS + 60, () => this.set({ ...this.snap, coins: this.snap.coins.filter((c) => c.id !== id) }));
          }
          break;
        }
        case "checkmate": {
          // A boss checkmate counts no checkmates: the stamp then shows no "+0".
          const gain = f.mates > 0 ? `+${formatWhole(f.mates)}` : "";
          const compact = !f.boss && ctx.now - this.lastMateAt < COMPACT_MATE_MS;
          this.lastMateAt = ctx.now;
          if (compact) {
            const square = p.topple?.square ?? this.snap.topple?.square ?? 60;
            p = this.addMark(square, `${gain} #`, "mate", p);
            sounds.push({ name: f.immortal ? "immortal" : "mate", gapMs: 250 });
          } else {
            const key = this.nextId++;
            p.mate = { key, gain, immortal: f.immortal };
            p.flashKey = (p.flashKey ?? this.snap.flashKey) + 1;
            if (this.mateTimer) clearTimeout(this.mateTimer);
            this.mateTimer = this.later(MATE_STAMP_MS + 50, () => {
              if (this.snap.mate?.key === key) this.set({ ...this.snap, mate: null });
            });
            sounds.push({ name: f.immortal ? "immortal" : "mate", gapMs: 250 });
          }
          break;
        }
        case "check":
          sounds.push({ name: "check", gapMs: 200 });
          break;
        case "parried":
          p = this.addMark(f.square, "PARRIED!", "good", p);
          sounds.push({ name: "castled", gapMs: 150 });
          break;
        case "castled":
          p = this.addMark(this.kingSquare(ctx), "CASTLED", "good", p);
          sounds.push({ name: "castled", gapMs: 150 });
          break;
        case "missed":
          p.burnKey = (p.burnKey ?? this.snap.burnKey) + 1;
          p.burnText = `−${Math.round(f.burnedMs / 1000)} s`;
          shake = Math.max(shake, 2);
          sounds.push({ name: "heartBreak", gapMs: 200 });
          break;
        case "wave":
          p = this.addMark(this.kingSquare(ctx), "SECOND ARMY!", "bad", p);
          sounds.push({ name: "check", gapMs: 200 });
          break;
        case "goldenKnight":
          p = this.addMark(f.square, "BLITZ!", "gold", p);
          sounds.push({ name: "golden", gapMs: 200 });
          break;
        case "blunder":
          p = this.addMark(f.square, "BLUNDER!", "gold", p);
          p = this.addPop(f.square, formatAmount(f.gold), "gold", p);
          sounds.push({ name: "coin", step: 7, gapMs: 120 });
          break;
        case "flag": {
          const key = this.nextId++;
          p.flag = { key };
          if (this.flagTimer) clearTimeout(this.flagTimer);
          this.flagTimer = this.later(FLAG_STAMP_MS, () => {
            if (this.snap.flag?.key === key) this.set({ ...this.snap, flag: null });
          });
          sounds.push({ name: "comboBreak", gapMs: 300 });
          break;
        }
        case "newGame": {
          p.topple = null;
          // Counters of pieces that left the board are dropped with the old position.
          p.hits = {};
          p.bumps = {};
          break;
        }
      }
    }
    this.set({ ...this.snap, ...p });
    return { sounds, shake };
  }

  private kingSquare(ctx: IngestContext): number {
    const king = ctx.black.find((b) => b.kind === "king");
    return king?.square ?? 60;
  }
}
