// The intro on the first start (SPEC §12.5): three pages with the coach, then the guided first
// checkmate (SPEC §12.6). Also opened from "How to play". STUB with the final props; the
// introduction task replaces the body.
import type { GameAction, GameState } from "@/lib/game";

export interface IntroOverlayProps {
  state: GameState;
  /** The overlay dispatches `introSeen` (finished or skipped) and `introCheckmate` itself. */
  dispatch: (action: GameAction) => void;
  /** Called when the intro is finished or skipped. */
  onClose: () => void;
}

export function IntroOverlay({ onClose }: IntroOverlayProps) {
  return (
    <div data-testid="intro-overlay" role="dialog" aria-label="How to play">
      <button type="button" onClick={onClose}>
        Skip
      </button>
    </div>
  );
}
