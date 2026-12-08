"use client";

// The first-minutes coach (SPEC §15.9): three steps from `tutorialView` (hit a piece, mate the
// king, buy the first level). A small bubble with the coach's head and one line sits in a fixed
// spot of the stage that covers neither the board nor the rows it points at (the lower left of the
// right column, where the coach boards come later; the toasts use the lower right), with an arrow
// towards its target: left to the board and the king, up to Up next. A brass ring around the
// target (`data-factory-tutorial` anchors measured by `useFactoryAnchor`) lets every click
// through. No modal; `Skip` dispatches `tutorialSkip`. After the tutorial, the one-time Opening
// Tree hint (`treeHintView`) is a line under the board.
import { treeBadge, type FactoryState, type TutorialView } from "@/lib/factory";
import { Character } from "@/components/art";
import { RING_PAD_PX } from "@/components/intro/placement";
import { useFactoryAnchor } from "./useFactoryAnchor";

export interface FactoryCoachProps {
  view: TutorialView;
  /** True while the title screen, a dialog or a boss fight is up: render nothing. */
  hidden: boolean;
  onSkip: () => void;
  /** The dismiss button's label (default "Skip"). */
  skipLabel?: string;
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

/** Which way the bubble's arrow points: up to Up next, left to the board. */
export function coachArrow(view: TutorialView): "left" | "up" {
  return view.anchor === "up-next" || view.anchor === "tree-button" ? "up" : "left";
}

export function FactoryCoach({ view, hidden, onSkip, skipLabel = "Skip" }: FactoryCoachProps) {
  const shown = view.active && !hidden;
  const spot = useFactoryAnchor(coachAnchors(view), shown);
  if (!shown || spot.covered) return null;
  const rect = spot.rect;
  const arrow = coachArrow(view);
  return (
    <>
      {rect ? (
        <div
          className="ig-tut-ring"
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
      ) : null}
      <aside className="ig-panel ig-bs-coach" data-arrow={arrow} aria-label="Tutorial" data-testid="factory-coach" data-step={view.step}>
        <span className="ig-bs-coach-arrow" aria-hidden="true" />
        <span className="ig-bs-coach-head" aria-hidden="true">
          <Character character="coach" mood="happy" scale={2} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-[20px] leading-tight text-text" aria-live="polite" data-testid="factory-coach-text">
            {view.text}
          </p>
          <div className="flex items-center justify-between gap-2">
            {view.total > 1 ? (
              <span className="text-[18px] leading-none text-muted" data-testid="factory-coach-count">
                {view.index} / {view.total}
              </span>
            ) : (
              <span />
            )}
            <button type="button" className="ig-btn ig-btn-sm ig-btn-ghost" onClick={onSkip}>
              {skipLabel}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
