// A rival match played as a full game (rivals 6–8, SPEC §12.1 and §12.4): a full-screen overlay
// that Game.tsx mounts instead of the exam `MatchModal` when the rival's `kind` is "game". STUB
// with the final props; the Play screen task replaces the body.
import type { GameAction, GameState, RivalId } from "@/lib/game";

export interface RivalGameProps {
  state: GameState;
  /** A rival with `kind: "game"`; for any other rival the component renders nothing. */
  rivalId: RivalId;
  dispatch: (action: GameAction) => void;
  /** Current time (the last tick), for `gameResult` and `matchResult`. */
  now: number;
  /** Called when the player leaves the result screen (or leaves before the first move). */
  onClose: () => void;
  /** RNG seed for the bot (tests). Default: the clock, read once after mount. */
  seed?: number;
}

export function RivalGame({ rivalId, onClose }: RivalGameProps) {
  return (
    <div data-testid="rival-game" role="dialog" aria-label={`Game against ${rivalId}`}>
      <button type="button" onClick={onClose}>
        Back
      </button>
    </div>
  );
}
