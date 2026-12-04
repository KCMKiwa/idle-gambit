// Test helper for component tests: a fresh state with edits applied (not used by the app).
import { createInitialState, type GameState } from "@/lib/game";

export const TEST_NOW = 1_000_000;

export function makeState(edit: (s: GameState) => void = () => {}): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(TEST_NOW))) as GameState;
  edit(s);
  return s;
}
