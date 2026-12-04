// Play (SPEC §12.4): the centre stage in "Play" mode: sparring against the bots. STUB with the
// final props; the Play screen task replaces the body.
import type { GameAction, GameState } from "@/lib/game";

export interface PlayScreenProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** Current time (the last tick), for reward cooldowns and `gameResult`. */
  now: number;
  /** True while a modal or another overlay is open: the bot does not move, no keyboard shortcuts. */
  paused: boolean;
  /** RNG seed for the bot (tests). Default: the clock, read once after mount. */
  seed?: number;
}

export function PlayScreen({ state }: PlayScreenProps) {
  return <div data-testid="play-screen">Play ({state.stats.gamesPlayed} games played)</div>;
}
