// The guided steps (SPEC §12.5): a coach bubble and a highlight ring on the element to use, for
// the step `tutorialProgress(state)` reports. Never blocks the screen. STUB with the final props;
// the introduction task replaces the body.
import type { GameAction, GameState } from "@/lib/game";

export interface TutorialCoachProps {
  state: GameState;
  /** The coach dispatches `tutorialAdvance` and `tutorialSkip` itself. */
  dispatch: (action: GameAction) => void;
  /** True while the title screen, the intro, a match or a modal is open: render nothing. */
  hidden: boolean;
  /** The last bubble points at the Road to 1000. */
  onOpenRoad: () => void;
}

export function TutorialCoach({ hidden }: TutorialCoachProps) {
  if (hidden) return null;
  return null;
}
