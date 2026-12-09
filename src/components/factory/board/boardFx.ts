// The Board screen's effects layer (SPEC §15.9, budget of task 36): the one-shot flashes of the lib
// (`flashesSince`) turned into short-lived effects with hard caps (12 damage numbers and at most 3
// on one square, 8 capture bursts, 6 coins, 6 small tags: the oldest goes first), per-piece hit and lunge counters, the
// checkmate stamp (or a compact "+N #" at the king when mates come faster than every 3 s), the
// Brilliant stamp (at most one per 1.2 s), the clock burn, the FLAG FELL stamp, and the sounds to
// play. A small external store with its own state, read through `useSyncExternalStore` by the
// layers that need each part, so the big tree does not re-render for an effect. No game maths:
// it only reads what the flash says.
//
// Version 4.1 (SPEC §16.4) adds the drama: four sparks and a nudge per hand hit (a shake and a
// frame flash for a Brilliant or double hit), the gold bolt of a Brilliant, for a rook or queen a
// hit-stop and a punch, twelve rays and the league-accent flash of a checkmate with "+N" flying to
// the checkmates card (the compact form: rays and "+N"), the Immortal's turning rays, banner and
// coin rain, the VS splash of a fight, the stage edge on CHECK!, the blue PARRIED!, the "−5 s"
// that flies to the clock, the boss's flinch, DEFEATED, the grey board of a fallen flag, and the
// dust of a recruited piece. Impacts (nudge, shake, punch, hit-stop) go to the `ImpactStore`;
// fly-to-target effects and thumps go through the `StagePort` (the DOM side, null-safe).
import { IMMORTAL_POWER, type BlackKind, type BlackPiece, type Flash } from "@/lib/factory";
import type { SfxName } from "@/lib/sfx";
import { CAPTURE_BURST_MS, COIN_FLY_MS, DAMAGE_POP_MS, MATE_STAMP_MS, type ArenaPoint, type DamagePopVariant } from "../art";
import { formatAmount, formatWhole } from "../view";
import { IMPACT_CAPS, ImpactStore, type Impact } from "./impact";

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

/** Caps of the version 4.1 effects (the oldest goes first). */
export const DRAMA_CAPS = { sparks: 8, flights: 4, dust: 4 } as const;
/** Plain hand hits closer together than this share one burst of sparks and one nudge (frame budget). */
export const SPARK_GAP_MS = 100;
/** Lifetimes of the version 4.1 effects (every one at most 1.2 s). */
export const DRAMA_MS = {
  spark: 320,
  frameFlash: 260,
  bolt: 520,
  rays: 720,
  boardFlash: 420,
  immortal: 1200,
  flight: 650,
  vs: 900,
  defeat: 1200,
  grey: 900,
  edge: 420,
  dust: 560,
  recruit: 520,
} as const;
/** The shakes of §16.4: a Brilliant or double hit, a checkmate, a missed CHECK! and the boss's fall. */
export const SHAKE_PX = { brilliant: 4, mate: 5, missed: 6, defeat: 6 } as const;
/** Pieces whose capture adds a hit-stop and a punch of the board. */
const HEAVY: ReadonlySet<BlackKind> = new Set<BlackKind>(["rook", "queen"]);

/** Where a flight lands, and what a thump hits (`data-*` targets on the stage). */
export type StageTarget = "gold" | "mates" | "clock" | "portrait";

/**
 * The DOM side of the effects (the hook gives the real one; tests a fake): where a square sits on
 * the stage and where a target is, and a thump on a target after `delayMs`. Every lookup may come
 * back null (the element is not on screen): the flight is then skipped.
 */
export interface StagePort {
  path(square: number, target: StageTarget): { from: ArenaPoint; to: ArenaPoint } | null;
  thump(target: StageTarget, delayMs: number): void;
}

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

/** Four sparks off a hand hit. */
export interface SparkFx {
  id: number;
  square: number;
  /** A Brilliant hit sparks gold. */
  gold: boolean;
}

/** Text flying across the stage to a card: "+4" to the checkmates, "−5 s" to the clock. */
export interface FlightFx {
  id: number;
  text: string;
  tone: "mate" | "bad";
  from: ArenaPoint;
  to: ArenaPoint;
}

export interface DustFx {
  id: number;
  square: number;
}

/** A one-shot effect keyed by a counter (a new key replays it). */
export interface KeyedFx {
  key: number;
}

export type BoardFlashTone = "accent" | "info" | "white";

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
  // --- version 4.1 (SPEC §16.4) ---
  sparks: readonly SparkFx[];
  /** The frame flashes (a Brilliant or double hit). */
  frameFlash: KeyedFx | null;
  /** The gold bolt of a Brilliant hit. */
  bolt: (KeyedFx & { square: number }) | null;
  /** Twelve rays from the mated king's square. */
  rays: (KeyedFx & { square: number; compact: boolean }) | null;
  /** A flash over the squares: the league accent (checkmate), blue (parried), white (the boss falls). */
  boardFlash: (KeyedFx & { tone: BoardFlashTone }) | null;
  /** The Immortal: turning rays behind the board, the banner and a rain of coins. */
  immortal: (KeyedFx & { factor: number }) | null;
  flights: readonly FlightFx[];
  /** The VS splash of a boss fight. */
  vs: KeyedFx | null;
  /** DEFEATED over the boss's portrait, with shards. */
  defeat: KeyedFx | null;
  /** The board loses its colour (the flag fell). */
  grey: KeyedFx | null;
  /** The stage edge flashes red (CHECK!). */
  edge: KeyedFx | null;
  dust: readonly DustFx[];
  /** White pieces that just joined: their drop-in (piece id → key). */
  recruits: Readonly<Record<number, number>>;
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
  sparks: [],
  frameFlash: null,
  bolt: null,
  rays: null,
  boardFlash: null,
  immortal: null,
  flights: [],
  vs: null,
  defeat: null,
  grey: null,
  edge: null,
  dust: [],
  recruits: {},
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
  /** Flights and thumps on the stage; none: they are skipped. */
  stage?: StagePort | null;
  /** A boss fight is on (hits on the king make the boss flinch). */
  fight?: boolean;
  /** Reduced motion: no impacts (no shake, no nudge, no punch, no hit-stop). */
  reduced?: boolean;
}

export interface IngestResult {
  sounds: SoundCue[];
  /** The strongest shake asked for, in px (0 = none); it plays on the board (`impact`). */
  shake: number;
  /** The impacts handed to the board's `ImpactStore` (none under reduced motion). */
  impacts: Impact[];
}

type Timer = ReturnType<typeof setTimeout>;

/**
 * The compact checkmate rule (SPEC §16.4 item 3): a game won less than `COMPACT_MATE_MS` after the
 * last one shows only the rays and "+N"; a boss checkmate is never compact.
 */
export function isCompactMate(f: { boss: boolean }, now: number, lastMateAt: number): boolean {
  return !f.boss && now - lastMateAt < COMPACT_MATE_MS;
}

/** The direction a hit pushes the board: from the hit towards the board's centre (down at the centre). */
export function nudgeDirection(square: number): { dx: number; dy: number } {
  const file = square % 8;
  const row = 7 - Math.floor(square / 8);
  const dx = 3.5 - file;
  const dy = 3.5 - row;
  return Math.hypot(dx, dy) < 1 ? { dx: 0, dy: 1 } : { dx, dy };
}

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
  /** The board's nudge, shake, punch and hit-stop (read by `BoardImpact`). */
  readonly impact = new ImpactStore();
  private snap: FxSnapshot = EMPTY_FX;
  private listeners = new Set<() => void>();
  private timers = new Set<Timer>();
  private nextId = 1;
  private lastMateAt = -Infinity;
  private lastBrilliantAt = -Infinity;
  private lastSparkAt = -Infinity;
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
    this.lastSparkAt = -Infinity;
    this.impact.reset();
    this.set(EMPTY_FX);
  }

  /** A keyed one-shot that clears itself after `ms` (unless a newer one took its place). */
  private oneShot<K extends "frameFlash" | "bolt" | "rays" | "boardFlash" | "immortal" | "vs" | "defeat" | "grey" | "edge">(
    field: K,
    value: Omit<NonNullable<FxSnapshot[K]>, "key">,
    ms: number,
    patch: Partial<FxSnapshot>,
  ): void {
    const key = this.nextId++;
    (patch as Record<string, unknown>)[field] = { ...value, key };
    this.later(ms, () => {
      const cur = this.snap[field] as KeyedFx | null;
      if (cur && cur.key === key) this.set({ ...this.snap, [field]: null });
    });
  }

  private addSparks(square: number, gold: boolean, patch: Partial<FxSnapshot>): void {
    const id = this.nextId++;
    patch.sparks = capped(patch.sparks ?? this.snap.sparks, { id, square, gold }, DRAMA_CAPS.sparks);
    this.later(DRAMA_MS.spark, () => this.set({ ...this.snap, sparks: this.snap.sparks.filter((x) => x.id !== id) }));
  }

  private addFlight(text: string, tone: FlightFx["tone"], path: { from: ArenaPoint; to: ArenaPoint }, patch: Partial<FxSnapshot>): void {
    const id = this.nextId++;
    patch.flights = capped(patch.flights ?? this.snap.flights, { id, text, tone, from: path.from, to: path.to }, DRAMA_CAPS.flights);
    this.later(DRAMA_MS.flight + 40, () => this.set({ ...this.snap, flights: this.snap.flights.filter((x) => x.id !== id) }));
  }

  /** White pieces that just joined the army: dust on their squares and a drop-in. */
  recruit(pieces: readonly { id: number; square: number }[]): void {
    if (pieces.length === 0) return;
    let dust = this.snap.dust;
    const recruits = { ...this.snap.recruits };
    for (const piece of pieces.slice(-DRAMA_CAPS.dust)) {
      const id = this.nextId++;
      dust = capped(dust, { id, square: piece.square }, DRAMA_CAPS.dust);
      recruits[piece.id] = id;
      this.later(DRAMA_MS.dust, () => this.set({ ...this.snap, dust: this.snap.dust.filter((x) => x.id !== id) }));
      this.later(DRAMA_MS.recruit, () => {
        if (this.snap.recruits[piece.id] !== id) return;
        const next = { ...this.snap.recruits };
        delete next[piece.id];
        this.set({ ...this.snap, recruits: next });
      });
    }
    this.set({ ...this.snap, dust, recruits });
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
    const impacts: Impact[] = [];
    if (flashes.length === 0) return { sounds, shake, impacts };
    let p: Partial<FxSnapshot> = {};
    const stage = ctx.stage ?? null;
    const king = ctx.black.find((b) => b.kind === "king");
    const fly = (text: string, tone: FlightFx["tone"], square: number, target: StageTarget): boolean => {
      const path = stage?.path(square, target) ?? null;
      if (!stage || !path) return false;
      this.addFlight(text, tone, path, p);
      stage.thump(target, DRAMA_MS.flight);
      return true;
    };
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
          if (f.by === "hand") {
            // Thinned for the frame budget: the splash of a wide hand throws none, and at most one
            // plain hit per SPARK_GAP_MS throws sparks and nudges (a Brilliant or a double always).
            const loud = f.brilliant || f.twice;
            if (f.trick !== "reach" && (loud || ctx.now - this.lastSparkAt >= SPARK_GAP_MS)) {
              this.lastSparkAt = ctx.now;
              this.addSparks(f.square, f.brilliant, p);
              const d = nudgeDirection(f.square);
              impacts.push({ kind: "nudge", dx: d.dx, dy: d.dy });
            }
            if (loud) {
              impacts.push({ kind: "shake", px: SHAKE_PX.brilliant });
              shake = Math.max(shake, SHAKE_PX.brilliant);
              this.oneShot("frameFlash", {}, DRAMA_MS.frameFlash, p);
            }
          }
          if (ctx.fight && king && f.square === king.square) stage?.thump("portrait", 0);
          if (f.brilliant && f.by === "hand") {
            sounds.push({ name: "brilliant", gapMs: 200 });
            if (ctx.now - this.lastBrilliantAt >= BRILLIANT_STAMP_GAP_MS) {
              this.lastBrilliantAt = ctx.now;
              p.brilliant = { key: this.nextId++, square: f.square };
              this.oneShot("bolt", { square: f.square }, DRAMA_MS.bolt, p);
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
            if (HEAVY.has(f.piece)) impacts.push({ kind: "hitStop", ms: IMPACT_CAPS.hitStopMs }, { kind: "punch", scale: IMPACT_CAPS.punchScale });
          }
          const path = ctx.coinPath?.(f.square) ?? null;
          if (path) {
            const id = this.nextId++;
            p.coins = capped(p.coins ?? this.snap.coins, { id, from: path.from, to: path.to }, FX_CAPS.coins);
            this.later(COIN_FLY_MS + 60, () => this.set({ ...this.snap, coins: this.snap.coins.filter((c) => c.id !== id) }));
            stage?.thump("gold", COIN_FLY_MS);
          }
          break;
        }
        case "checkmate": {
          // A boss checkmate counts no checkmates: the stamp then shows no "+0".
          const gain = f.mates > 0 ? `+${formatWhole(f.mates)}` : "";
          const compact = isCompactMate(f, ctx.now, this.lastMateAt);
          this.lastMateAt = ctx.now;
          const square = p.topple?.square ?? this.snap.topple?.square ?? king?.square ?? 60;
          this.oneShot("rays", { square, compact }, DRAMA_MS.rays, p);
          const flown = gain !== "" && fly(gain, "mate", square, "mates");
          if (compact) {
            // The compact form: rays and "+N" (a tag at the king when the counter is not on screen).
            if (!flown) p = this.addMark(square, `${gain} #`, "mate", p);
            sounds.push({ name: f.immortal ? "immortal" : "mate", gapMs: 250 });
          } else {
            const key = this.nextId++;
            p.mate = { key, gain, immortal: f.immortal };
            p.flashKey = (p.flashKey ?? this.snap.flashKey) + 1;
            if (f.boss) {
              // The boss falls: the board freezes white, DEFEATED stamps over his portrait.
              this.oneShot("boardFlash", { tone: "white" }, DRAMA_MS.boardFlash, p);
              this.oneShot("defeat", {}, DRAMA_MS.defeat, p);
              impacts.push({ kind: "shake", px: SHAKE_PX.defeat }, { kind: "hitStop", ms: IMPACT_CAPS.hitStopMs });
              shake = Math.max(shake, SHAKE_PX.defeat);
            } else {
              this.oneShot("boardFlash", { tone: "accent" }, DRAMA_MS.boardFlash, p);
              impacts.push({ kind: "shake", px: SHAKE_PX.mate });
              shake = Math.max(shake, SHAKE_PX.mate);
            }
            if (f.immortal) this.oneShot("immortal", { factor: IMMORTAL_POWER }, DRAMA_MS.immortal, p);
            if (this.mateTimer) clearTimeout(this.mateTimer);
            this.mateTimer = this.later(MATE_STAMP_MS + 50, () => {
              if (this.snap.mate?.key === key) this.set({ ...this.snap, mate: null });
            });
            sounds.push({ name: f.immortal ? "immortal" : "mate", gapMs: 250 });
          }
          break;
        }
        case "check":
          this.oneShot("edge", {}, DRAMA_MS.edge, p);
          sounds.push({ name: "check", gapMs: 200 });
          break;
        case "parried":
          p = this.addMark(f.square, "PARRIED!", "info", p);
          this.oneShot("boardFlash", { tone: "info" }, DRAMA_MS.boardFlash, p);
          sounds.push({ name: "castled", gapMs: 150 });
          break;
        case "castled":
          p = this.addMark(this.kingSquare(ctx), "CASTLED", "good", p);
          sounds.push({ name: "castled", gapMs: 150 });
          break;
        case "missed":
          p.burnKey = (p.burnKey ?? this.snap.burnKey) + 1;
          p.burnText = `−${Math.round(f.burnedMs / 1000)} s`;
          fly(p.burnText, "bad", f.square, "clock");
          impacts.push({ kind: "shake", px: SHAKE_PX.missed });
          shake = Math.max(shake, SHAKE_PX.missed);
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
          this.oneShot("grey", {}, DRAMA_MS.grey, p);
          sounds.push({ name: "comboBreak", gapMs: 300 });
          break;
        }
        case "newGame": {
          if (f.boss) this.oneShot("vs", {}, DRAMA_MS.vs, p);
          p.topple = null;
          // Counters of pieces that left the board are dropped with the old position.
          p.hits = {};
          p.bumps = {};
          break;
        }
      }
    }
    this.set({ ...this.snap, ...p });
    this.impact.reduced = ctx.reduced === true;
    const played = this.impact.reduced ? [] : impacts;
    this.impact.push(played, ctx.now);
    return { sounds, shake: this.impact.reduced ? 0 : shake, impacts: played };
  }

  private kingSquare(ctx: IngestContext): number {
    const king = ctx.black.find((b) => b.kind === "king");
    return king?.square ?? 60;
  }
}
