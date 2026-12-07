// Test helpers for the factory (not used by the app): ready-made states and a deep freeze that
// makes any mutation of an input state throw.
import { LEAGUES, MILLION, PIECES, TUTORIAL_STEPS } from "./constants";
import { reduce } from "./reducer";
import { boardCap } from "./rules";
import { createInitialState, defaultBoard } from "./state";
import type { FactoryAction, FactoryState, PieceId } from "./types";

/** A new game at clock 0 with a fixed seed and the tutorial finished. */
export function makeState(patch: Partial<FactoryState> = {}): FactoryState {
  const s = createInitialState(0, 42);
  return { ...s, tutorial: { step: TUTORIAL_STEPS.length - 1, skipped: false }, ...patch };
}

/** A game at the start of `league` with all its boards and the given stock / gold. */
export function atLeague(league: number, patch: Partial<FactoryState> = {}): FactoryState {
  const start = league >= 8 ? MILLION : LEAGUES[league].start;
  const boards = Array.from({ length: boardCap(league) }, () => defaultBoard());
  return makeState({ league, mates: start, boards, ...patch });
}

export function stockOf(amounts: Partial<Record<PieceId, number>>): Record<PieceId, number> {
  const out = {} as Record<PieceId, number>;
  for (const p of PIECES) out[p] = amounts[p] ?? 0;
  return out;
}

export function run(state: FactoryState, actions: FactoryAction[]): FactoryState {
  return actions.reduce(reduce, state);
}

/** Recursively freezes a value (mutating a frozen object throws in strict mode). */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) deepFreeze(v);
  }
  return value;
}

/** Ticks from the state's clock to `until` in steps of `stepMs`. */
export function tickTo(state: FactoryState, until: number, stepMs = 100): FactoryState {
  let s = state;
  for (let t = s.lastSeen + stepMs; t < until; t += stepMs) s = reduce(s, { type: "tick", now: t });
  return reduce(s, { type: "tick", now: until });
}
