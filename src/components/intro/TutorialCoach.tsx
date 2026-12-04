"use client";

// The guided steps (SPEC §12.5): a coach bubble and a highlight ring on the element to use, for
// the step `tutorialProgress(state)` reports. Never blocks the screen: only the bubble's own box
// takes pointer events, the ring lets every click through.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Character, Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { tutorialProgress, type GameAction, type GameState } from "@/lib/game";
import { TUTORIAL_ANCHOR } from "./anchors";
import { coachLine } from "./coachSteps";
import { RING_PAD_PX, placeBubble, type BubbleSize } from "./placement";
import { useAnchor } from "./useAnchor";

export interface TutorialCoachProps {
  state: GameState;
  /** The coach dispatches `tutorialAdvance` and `tutorialSkip` itself. */
  dispatch: (action: GameAction) => void;
  /** True while the title screen, the intro, a match or a modal is open: render nothing. */
  hidden: boolean;
  /** The last bubble points at the Road to 1000. */
  onOpenRoad: () => void;
}

/** The bubble's size until it has been measured (its CSS width, a typical height). */
const FIRST_SIZE: BubbleSize = { width: 340, height: 150 };

/** Text with every ★ drawn as the board's star sprite; the plain text stays for screen readers. */
function StarText({ text }: { text: string }) {
  const parts = text.split("★");
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {parts.map((part, i) => (
          <span key={i}>
            {i > 0 ? <Icon name="star" scale={2} className="ig-tr-inline-icon" /> : null}
            {part}
          </span>
        ))}
      </span>
    </>
  );
}

export function TutorialCoach({ state, dispatch, hidden, onOpenRoad }: TutorialCoachProps) {
  const progress = tutorialProgress(state);
  const shown = !hidden && !progress.done && progress.step !== null;
  // The board steps follow the selection on the board: once a piece is picked, "click a ★".
  const baseStep = progress.step ?? "finished";
  const line = coachLine(state, baseStep);
  const spot = useAnchor(line.anchors, shown);
  const picked = baseStep === "selectPiece" && spot.boardSelected;
  const step = picked ? "moveToStar" : baseStep;
  const shownLine = picked ? coachLine(state, step) : line;
  const number = Math.min(progress.total, progress.index + 1 + (picked ? 1 : 0));

  // A dialog the step does not point into (another lesson's card) hides the coach until it closes.
  const visible = shown && !spot.covered;

  const bubbleRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState<BubbleSize>(FIRST_SIZE);
  // Measured again whenever the bubble (re)appears or its step changes (another text, other buttons).
  useEffect(() => {
    const el = bubbleRef.current;
    if (!visible || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const next = { width: el.offsetWidth, height: el.offsetHeight };
      if (next.width > 0 && next.height > 0) {
        setSize((s) => (s.width === next.width && s.height === next.height ? s : next));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [visible, step]);

  if (!visible || !progress.step) return null;

  const rect = spot.rect;
  // Until the window has been measured the CSS default holds (lower left). The bubble keeps clear
  // of the training board when it can: the player earns a step's Insight there. A board step puts
  // it in the lower right corner first and keeps the lesson's info column (Hint, Mastery) clear.
  const onBoard = spot.anchor === TUTORIAL_ANCHOR.board;
  const avoid = [spot.board, onBoard ? spot.info : null].filter((r) => r !== null);
  const place =
    spot.vw > 0 ? placeBubble(rect, size, spot.vw, spot.vh, avoid, { cornerFirst: onBoard }) : null;
  const bubbleStyle: CSSProperties = place ? { left: place.left, top: place.top, bottom: "auto" } : {};

  function advance() {
    if (progress.step) dispatch({ type: "tutorialAdvance", step: progress.step });
  }

  function openRoad() {
    onOpenRoad();
    dispatch({ type: "tutorialAdvance", step: "finished" });
  }

  return (
    <>
      {rect ? (
        <div
          className="ig-tut-ring"
          data-testid="tutorial-ring"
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
      <aside
        ref={bubbleRef}
        className="ig-panel ig-tut-bubble"
        style={bubbleStyle}
        aria-label="Tutorial"
        data-testid="tutorial-coach"
        data-step={step}
      >
        <span className="ig-tut-head" aria-hidden="true">
          <Character character="coach" mood={step === "finished" ? "happy" : "idle"} scale={3} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold text-brass">Coach</span>
            <span className="text-[15px] text-muted tabular-nums" data-testid="tutorial-count">
              {number} / {progress.total}
            </span>
          </div>
          <p className="text-[17px] leading-snug text-text" aria-live="polite" data-testid="tutorial-text">
            <StarText text={shownLine.text} />
          </p>
          {!rect && shownLine.where ? (
            <p className="text-[15px] leading-snug font-semibold text-info" data-testid="tutorial-where">
              {shownLine.where}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button size="sm" variant="ghost" className="mr-auto" onClick={() => dispatch({ type: "tutorialSkip" })}>
              Skip tutorial
            </Button>
            {shownLine.road ? (
              <Button size="sm" variant="info" onClick={openRoad}>
                Show me the road
              </Button>
            ) : null}
            {shownLine.gotIt ? (
              <Button size="sm" variant="primary" onClick={advance}>
                Got it
              </Button>
            ) : null}
          </div>
        </div>
      </aside>
    </>
  );
}
