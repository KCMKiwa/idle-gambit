// Master Class (SPEC §12.3): the centre stage in "Master Class" mode. STUB with the final props;
// the Master Class screen task replaces the body.
import type { GameAction, GameState } from "@/lib/game";

export interface MasterClassProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** True while a modal or another overlay is open: no keyboard shortcuts, no timers that pay out. */
  paused: boolean;
  /** RNG seed for drills and endgames (tests). Default: the clock, read once after mount. */
  seed?: number;
}

export function MasterClass({ state }: MasterClassProps) {
  return <div data-testid="master-class">Master Class ({state.stats.chapterSolves} drills solved)</div>;
}
