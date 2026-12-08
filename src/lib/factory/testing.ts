// Test helpers for the factory (not used by the app): ready-made states and a deep freeze that
// makes any mutation of an input state throw.
import { LEAGUES, MILLION, TUTORIAL_STEPS } from "./constants";
import { startGame, syncArmy } from "./engine";
import { reduce } from "./reducer";
import { cloneState, createInitialState } from "./state";
import type { NodeId } from "./tree";
import type { BlackKind, BlackPiece, FactoryAction, FactoryState } from "./types";

/** A new game at clock 0 with a fixed seed, the intro seen and the tutorial finished. */
export function makeState(patch: Partial<FactoryState> = {}): FactoryState {
  const s = createInitialState(0, 42);
  return { ...s, introDone: true, tutorial: { step: TUTORIAL_STEPS.length - 1, skipped: false }, ...patch };
}

/** A game at the start of `league` (a fresh position of that league, the army of `upgrades`). */
export function atLeague(league: number, patch: Partial<FactoryState> = {}): FactoryState {
  const start = league >= 8 ? MILLION : LEAGUES[league].start;
  const d = cloneState(makeState({ league, mates: start, ...patch }));
  d.game = { ...d.game, gameNo: 0 };
  startGame(d, d.lastSeen);
  syncArmy(d, d.lastSeen);
  d.flashes = [];
  return d;
}

/** The state with these node levels (and the army they recruit). */
export function withLevels(state: FactoryState, levels: Partial<Record<NodeId, number>>): FactoryState {
  const d = cloneState(state);
  d.upgrades = { ...d.upgrades, ...levels };
  syncArmy(d, d.lastSeen);
  return d;
}

/** The state with this black position (ids from 1000 on; hp = maxHp = `hp`). */
export function withBlack(state: FactoryState, pieces: readonly (readonly [BlackKind, number, number?])[], hp = 1): FactoryState {
  const d = cloneState(state);
  d.game = {
    ...d.game,
    phase: "play",
    black: pieces.map(([kind, square, h], i): BlackPiece => ({ id: 1000 + i, kind, square, hp: h ?? hp, maxHp: h ?? hp, golden: false })),
  };
  d.nextPieceId = Math.max(d.nextPieceId, 1000 + pieces.length);
  return d;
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
