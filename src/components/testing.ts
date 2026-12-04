// Test helper for component tests: a fresh state with edits applied (not used by the app).
import { createInitialState, type GameState } from "@/lib/game";

export const TEST_NOW = 1_000_000;

/**
 * A fresh version 2 state (tutorial at its first step, intro not seen, no chapters, no games, no
 * checkmates) with `edit` applied.
 */
export function makeState(edit: (s: GameState) => void = () => {}): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(TEST_NOW))) as GameState;
  edit(s);
  return s;
}

/** Edit for `makeState`: intro seen and tutorial finished, so no bubbles or intro pages show. */
export function skipTutorial(s: GameState): void {
  s.tutorial = { ...s.tutorial, done: true, introSeen: true };
}

/** Edit for `makeState`: every Master Class chapter at `progress` (30 = three stars for drills and rounds). */
export function setChapters(s: GameState, progress: number): void {
  for (const id of Object.keys(s.chapters) as (keyof GameState["chapters"])[]) {
    s.chapters[id] = { ...s.chapters[id], progress };
  }
}
