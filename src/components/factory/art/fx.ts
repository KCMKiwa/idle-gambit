// How the factory screens call the shared FX layer (`src/components/fx`) for what it already
// does: wood chips across the window, coins from a board to the gold counter, and the confetti
// of the version 3 ceremonies. Thin wrappers with the factory's colours and counts; every call
// returns at once and respects reduced motion inside the FX layer (coin callbacks still run).
import type { FxApi, FxPoint, FxTarget, FxXY } from "@/components/fx";
import { WOOD_CHIP_COLORS } from "./ChipBurst";

/**
 * The attribute the gold counter of the top bar should carry, so coins find it:
 * `<span data-gold-counter>…</span>`, then `flyGold(fx, boardEl, GOLD_COUNTER, n)`.
 */
export const GOLD_COUNTER = "[data-gold-counter]";

/** Wood chips over the whole window (the canvas of the FX layer), e.g. from the workbench on a click. */
export function burstWoodChips(fx: FxApi, at: FxPoint, count = 14): void {
  fx.burst(at, "capture", { colors: WOOD_CHIP_COLORS, count });
}

/**
 * Coins arc from a board (an element or a point) to the gold counter and bump it as they land.
 * `count` is the number of coins drawn (1–8 reads well; the FX layer caps it at 40); `onLand`
 * runs per coin, `onDone` after the last one (immediately under reduced motion).
 */
export function flyGold(
  fx: FxApi,
  from: FxPoint,
  to: FxTarget = GOLD_COUNTER,
  count = 5,
  options: { onLand?: (index: number) => void; onDone?: () => void } = {},
): void {
  fx.coins(from, to, Math.max(1, Math.min(8, Math.round(count))), options);
}

const CONFETTI = ["#ffc94a", "#5fd36a", "#5db7ff", "#ff5d5d", "#b06cff", "#fff4dc"];

export type FactoryCeremonyKind = "leagueUp" | "milestone" | "million";

/** How long each version 3 ceremony stays on screen (a click or key may skip it earlier). */
export const FACTORY_CEREMONY_MS: Readonly<Record<FactoryCeremonyKind, number>> = {
  leagueUp: 3200,
  milestone: 2200,
  million: 4600,
};

/**
 * The particles of a version 3 ceremony, in the rhythm of the version 2 ones (CeremonyLayer):
 * confetti from both sides, the ONE MILLION one with a flash, a shake and two more waves. Returns
 * a cleanup for its timers; the caller plays the sound (`playSfx("ceremony", settings)`).
 */
export function celebrateFactory(kind: FactoryCeremonyKind, fx: FxApi): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;
  const h = typeof window !== "undefined" ? window.innerHeight : 720;
  switch (kind) {
    case "leagueUp":
      later(350, () => {
        fx.burst({ x: w * 0.3, y: h * 0.4 }, "confetti", { colors: CONFETTI });
        fx.burst({ x: w * 0.7, y: h * 0.4 }, "confetti", { colors: CONFETTI });
      });
      break;
    case "milestone":
      later(300, () => fx.burst({ x: w * 0.5, y: h * 0.35 }, "confetti", { colors: CONFETTI, count: 70 }));
      break;
    case "million":
      fx.flash("#ffdb7a");
      fx.shake(3);
      later(250, () => {
        fx.burst({ x: w * 0.2, y: h * 0.45 }, "confetti", { colors: CONFETTI });
        fx.burst({ x: w * 0.8, y: h * 0.45 }, "confetti", { colors: CONFETTI });
      });
      later(1100, () => fx.burst({ x: w * 0.5, y: h * 0.25 }, "confetti", { colors: CONFETTI, count: 140 }));
      later(1900, () => {
        fx.burst({ x: w * 0.3, y: h * 0.3 }, "confetti", { colors: CONFETTI });
        fx.burst({ x: w * 0.7, y: h * 0.3 }, "confetti", { colors: CONFETTI });
      });
      break;
  }
  return () => timers.forEach(clearTimeout);
}

// ---------------------------------------------------------------- version 3.1 feedback (SPEC §14.6)

const GOLD_SPARKS = ["#ffffff", "#ffe58a", "#ffc94a", "#ffdb7a"];
const RAINBOW_CONFETTI = ["#ff5d5d", "#ff9a3c", "#ffe58a", "#5fd36a", "#5db7ff", "#b06cff", "#fff4dc"];

/**
 * The coin fountain of a Brilliant checkmate: twice the coins of the usual `flyGold` (up to 16),
 * a fountain of 16 coin particles and gold sparkles at the board. Callbacks as in `flyGold`.
 */
export function brilliantFountain(
  fx: FxApi,
  from: FxPoint,
  to: FxTarget = GOLD_COUNTER,
  count = 5,
  options: { onLand?: (index: number) => void; onDone?: () => void } = {},
): void {
  fx.burst(from, "coin", { count: 16 });
  fx.burst(from, "sparkle", { colors: GOLD_SPARKS, count: 20 });
  fx.coins(from, to, Math.max(2, Math.min(16, 2 * Math.round(count))), options);
}

/**
 * The particles of an Immortal: one strong shake of the stage (none under reduced motion, the FX
 * layer drops it) and rainbow confetti from both sides of `at` (the hall). The caller shows
 * `ImmortalStamp`, flies the gold (`brilliantFountain`) and plays the fanfare.
 */
export function immortalFx(fx: FxApi, at: FxXY): void {
  fx.shake(3);
  fx.burst({ x: at.x - 160, y: at.y }, "confetti", { colors: RAINBOW_CONFETTI, count: 90 });
  fx.burst({ x: at.x + 160, y: at.y }, "confetti", { colors: RAINBOW_CONFETTI, count: 90 });
}

/** Perfect Cut: a small burst of white-gold sparks at the bench (with `PerfectCutSpark`). */
export function perfectCutFx(fx: FxApi, at: FxPoint): void {
  fx.burst(at, "sparkle", { colors: GOLD_SPARKS, count: 14 });
}
