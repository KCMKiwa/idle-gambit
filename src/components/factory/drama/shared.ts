// Timing and small helpers shared by the drama layer (boss arena, incidents, ceremonies). All
// durations are on the game clock (`now` of the root), so a paused game holds them too.
import { generateExercise, mulberry32, type Exercise } from "@/lib/puzzles";
import { GOLD_COUNTER } from "../art";

/**
 * A won fight stays on screen this long (king topples, the boss's losing line) before the arena
 * closes; the ceremonies wait for it, so LEAGUE UP follows the arena instead of covering it.
 */
export const WIN_AFTERMATH_MS = 2600;
/** The boss portrait of a Zugzwang slides in for this long. */
export const ZUGZWANG_INTRO_MS = 3000;
/** The boss's line after the player broke a Zugzwang early. */
export const FREED_LINE_MS = 2500;
/** "Parried!" and "−5 s" pops. */
export const POP_MS = 1200;
/** A solved Brilliancy shows its stamp this long before the puzzle closes. */
export const BRILLIANCY_SOLVED_MS = 1400;
/** A failed Brilliancy ("Not this time.") closes by itself after this long. */
export const BRILLIANCY_FAILED_MS = 2200;
/** The fuse burns red below this many ms. */
export const FUSE_URGENT_MS = 10_000;
/** The versus card at the start of a fight ("YOU vs PETE THE PAWN-PUSHER"); a click or key skips it. */
export const VERSUS_MS = 1000;
/** Side of the king's board in the arena: the 240 `MiniBoard` drawn at 1.5×. */
export const ARENA_BOARD_PX = 360;
/** Lines in the arena's fight log. */
export const FIGHT_LOG_LINES = 3;

/**
 * Where the mates of a solved Brilliancy fly: the checkmate counter of the top bar
 * (`data-mate-counter`, or its value `data-testid="mates-value"`), else the gold counter.
 */
export const MATE_COUNTER_TARGETS: readonly string[] = ["[data-mate-counter]", '[data-testid="mates-value"]', GOLD_COUNTER];

export function mateCounterTarget(): string {
  try {
    if (typeof document === "undefined") return GOLD_COUNTER;
    return MATE_COUNTER_TARGETS.find((sel) => document.querySelector(sel) !== null) ?? GOLD_COUNTER;
  } catch {
    return GOLD_COUNTER;
  }
}

/**
 * The seed of a mate in one: the incident's or fight's seed, mixed with `variant` (the Champion's
 * strikes so far) so a second final move after a wrong one is a new puzzle.
 */
export function puzzleSeedOf(seed: number, variant = 0): number {
  return (seed ^ Math.imul(Math.max(0, Math.floor(variant)), 0x9e3779b1)) >>> 0;
}

/** The mate in one (White to move) for a seed: the `mate1` lesson of `src/lib/puzzles`. */
export function mateInOne(seed: number): Exercise {
  return generateExercise("mate1", mulberry32(seed >>> 0));
}

/** Whole seconds left, rounded up ("38 s"). */
export function secondsLeft(ms: number): number {
  return Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000));
}

/** True when a key event comes from a text field (shortcuts must not fire there). */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}
