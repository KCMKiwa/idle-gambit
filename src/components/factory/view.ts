// Formatting and small presentation helpers of the factory screen (no game maths): numbers,
// prices, rates, the hall's grid shape, the bosses' taunts in the hall and throttled sounds.
import { formatNumber, type BossId, type Settings } from "@/lib/factory";
import { playSfx, type SfxName, type SfxOptions } from "@/lib/sfx";

/** Whole numbers with separators up to the billions (`1,000,000`), then `1.23T` (the counters). */
export function formatWhole(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const whole = Math.floor(value);
  return whole < 1e10 ? whole.toLocaleString("en-US") : formatNumber(whole);
}

/**
 * Amounts (gold, stock, rewards), floored so the screen never shows more than there is:
 * `0.2`, `9.5`, `1,234`, `9,999`, `12.3K`, `456K`, `4.56M`, `7.89B`.
 */
export function formatAmount(value: number): string {
  if (Number.isNaN(value) || value <= 0) return "0";
  if (value >= 1e4 && value < 1e6) {
    const k = Math.floor(value / 100 + 1e-9) / 10;
    return `${k >= 100 ? Math.floor(k) : k}K`;
  }
  return formatNumber(value);
}

/**
 * Prices, rounded *up* to what is shown so a price never looks cheaper than it is (the same
 * scale as `formatAmount`): `5.8` for 5.75, `950`, `45.7K` for 45,678, `1.24M`.
 */
export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return "–";
  if (value <= 0) return "0";
  if (value < 10) return formatNumber(Math.ceil(value * 10 - 1e-9) / 10);
  if (value < 1e4) return formatNumber(Math.ceil(value - 1e-9));
  if (value < 1e6) {
    const k = Math.ceil(value / 100 - 1e-9) / 10;
    if (k >= 1000) return formatNumber(1e6);
    return `${k >= 100 ? Math.ceil(k) : k}K`;
  }
  const exponent = Math.floor(Math.log10(value));
  const unit = Math.pow(10, exponent - (exponent % 3));
  const mantissa = value / unit;
  const scale = mantissa >= 100 ? 1 : mantissa >= 10 ? 10 : 100;
  const up = Math.ceil(mantissa * scale - 1e-7) / scale;
  return formatNumber(up * unit * (1 + 1e-12));
}

/** `+12.3 /s` (rates of the top bar and the workshop rows); small rates keep two decimals. */
export function formatPerSecond(value: number): string {
  const v = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (v > 0 && v < 0.1) return `+${v < 0.01 ? "<0.01" : (Math.floor(v * 100 + 1e-9) / 100).toFixed(2)} /s`;
  return `+${formatAmount(v)} /s`;
}

/** `45 s`, `1 min 30 s`. */
export function formatSeconds(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return s % 60 === 0 ? `${m} min` : `${m} min ${s % 60} s`;
}

/** "Rook, board 4, coaches" → "Rook · Board 4 · Coaches" (the boss panel's unlock line). */
export function unlockList(text: string): string {
  return text
    .split(/,\s*/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" · ");
}

/** How the hall lays out its board cards (SPEC §13.4). */
export type CardVariant = "large" | "tall" | "wide" | "small";

export function cardVariant(boards: number): CardVariant {
  if (boards <= 1) return "large";
  if (boards === 2) return "tall";
  if (boards <= 4) return "wide";
  return "small";
}

/** Grid columns per variant. */
export const GRID_COLUMNS: Readonly<Record<CardVariant, number>> = { large: 1, tall: 2, wide: 2, small: 4 };

/** Cells of the grid: 1 → 1, 2 → 2, 3–4 → 4, 5–8 → 8. */
export function gridCells(boards: number): number {
  const v = cardVariant(boards);
  return v === "large" ? 1 : v === "tall" ? 2 : v === "wide" ? 4 : 8;
}

/** What the bosses say in the hall from 80 % of their league on (two or three each, short). */
export const BOSS_TAUNTS: Readonly<Record<BossId, readonly string[]>> = {
  pete: ["My pawns are warming up!", "Ten checkmates? Cute.", "Push, push, push!"],
  knightley: ["I jump over your little army.", "Hast thou enough knights?", "En garde, bench player!"],
  bianca: ["I only move diagonally to you.", "Bless your tiny plastic pieces.", "My bishops never sleep."],
  rosa: ["Castles are built to last.", "Your army looks thin.", "Bring rooks. Many rooks."],
  queenie: ["A queen is worth nine of you.", "Gambit accepted, darling.", "Is that all your boards?"],
  castellan: ["The walls do not fall.", "My fortress waits.", "Stone outlasts plastic."],
  zug: ["Every move makes it worse.", "Your knights will freeze.", "I calculated this already."],
  champion: ["A million? Show me.", "I have seen better armies.", "The last move is mine."],
};

/** How often a taunt bubble shows and for how long (game clock). */
export const TAUNT_EVERY_MS = 24_000;
export const TAUNT_SHOW_MS = 6_000;

/** The taunt showing at `now`, or null between taunts. Pure: derived from the clock. */
export function tauntAt(boss: BossId, now: number): string | null {
  if (!Number.isFinite(now) || now < 0) return null;
  const cycle = Math.floor(now / TAUNT_EVERY_MS);
  if (now - cycle * TAUNT_EVERY_MS >= TAUNT_SHOW_MS) return null;
  const lines = BOSS_TAUNTS[boss];
  return lines[cycle % lines.length];
}

const lastPlayed = new Map<SfxName, number>();

/**
 * Plays a sound unless the same one played less than `gapMs` ago (eight boards finishing at
 * once would otherwise drown everything). For event handlers and effects only.
 */
export function playThrottled(name: SfxName, settings: Settings, gapMs = 120, options?: SfxOptions): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const last = lastPlayed.get(name);
  if (last !== undefined && now - last < gapMs) return;
  lastPlayed.set(name, now);
  playSfx(name, settings, options);
}

/** Forget the throttle (tests). */
export function resetSoundThrottle(): void {
  lastPlayed.clear();
}
