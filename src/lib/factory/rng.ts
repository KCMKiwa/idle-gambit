// The seeded RNG of the factory lives in the state (`state.rng`, a uint32): every draw returns
// the value and the next state, so the reducer stays pure and replays are deterministic.
import { mulberry32 } from "../puzzles/rng";

const STEP = 0x6d2b79f5;

/** One draw in [0, 1) and the next RNG state (the same sequence as `mulberry32(seed)`). */
export function nextRandom(seed: number): [number, number] {
  return [mulberry32(seed)(), (seed + STEP) >>> 0];
}

/** A uint32 seed derived from a number (a clock reading, a save field). */
export function seedFrom(value: number): number {
  if (!Number.isFinite(value)) return 0x9e3779b9;
  const x = Math.floor(Math.abs(value)) % 4294967296;
  return (Math.imul(x ^ (x >>> 16), 0x45d9f3b) ^ 0x9e3779b9) >>> 0;
}

/** Mutable cursor over `state.rng` for code that works on a draft. */
export interface RngCursor {
  seed: number;
}

export function draw(cursor: RngCursor): number {
  const [value, next] = nextRandom(cursor.seed);
  cursor.seed = next;
  return value;
}

/** Integer in [min, max], both inclusive. */
export function drawInt(cursor: RngCursor, min: number, max: number): number {
  return min + Math.floor(draw(cursor) * (max - min + 1));
}
