"use client";

// The first-minutes coach (SPEC §15.9, §16.2): three steps from `tutorialView` (hit a piece, mate
// the king, buy the first level). Its words are in the message strip under the board
// (`board/MessageStrip`); here only the pointer: a ring around the target (`data-factory-tutorial`
// anchors measured by `useFactoryAnchor`) that lets every click through. No modal; Skip (in the
// strip) dispatches `tutorialSkip`. After the tutorial, the one-time Opening Tree hint
// (`treeHintView`) is a hint in the strip.
import { treeBadge, type FactoryState, type TutorialView } from "@/lib/factory";
import { RING_PAD_PX } from "@/components/intro/placement";
import { useFactoryAnchor } from "./useFactoryAnchor";

export interface FactoryCoachProps {
  view: TutorialView;
  /** True while the title screen, a dialog or a boss fight is up: render nothing. */
  hidden: boolean;
}

export const TREE_HINT_TEXT = "New: the Opening Tree. Press T.";

/**
 * The one-time hint of the Opening Tree: active once the tutorial is over and a node is
 * affordable, until it has been seen (`state.hints` has "tree": the tree opened or a gold node
 * bought; saved with the game, so it never comes back).
 */
export function treeHintView(state: FactoryState, tutorialActive: boolean): TutorialView {
  const active = !tutorialActive && !state.hints.includes("tree") && treeBadge(state) > 0;
  return { step: "done", active, index: 1, total: 1, text: TREE_HINT_TEXT, anchor: "tree-button" };
}

/** The `data-factory-tutorial` anchors to ring for a step, best first. */
export function coachAnchors(view: TutorialView): string[] {
  if (!view.anchor) return [];
  if (view.anchor === "king") return ["king", "board"];
  return [view.anchor];
}

/** The ring around the tutorial step's target. */
export function FactoryCoach({ view, hidden }: FactoryCoachProps) {
  const shown = view.active && !hidden;
  const spot = useFactoryAnchor(coachAnchors(view), shown);
  if (!shown || spot.covered || !spot.rect) return null;
  const rect = spot.rect;
  return (
    <div
      className="ig-tut-ring ig-st-ring"
      data-testid="factory-tutorial-ring"
      data-anchor={spot.anchor ?? undefined}
      aria-hidden="true"
      style={{
        left: rect.left - RING_PAD_PX,
        top: rect.top - RING_PAD_PX,
        width: rect.width + RING_PAD_PX * 2,
        height: rect.height + RING_PAD_PX * 2,
      }}
    />
  );
}
