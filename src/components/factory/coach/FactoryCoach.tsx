"use client";

// The first-minutes coach (SPEC §13.4): the knight mascot in a bubble, one line at a time from
// `tutorialView`, and a brass ring around the thing to click (bench → bench again → the first
// board's Attack button → the board → the Pawn Carver buy button → the goal banner). `Skip`
// dispatches `tutorialSkip`. The bubble and ring reuse the version 2 coach's CSS (`ig-tut-*`) and
// its placement (`placeBubble`): the bubble never covers what it points at. Only the bubble takes
// pointer events; the ring lets every click through.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { TutorialView } from "@/lib/factory";
import { Character } from "@/components/art";
import { RING_PAD_PX, placeBubble, type BubbleSize } from "@/components/intro/placement";
import { Button } from "@/components/ui/Button";
import { useFactoryAnchor } from "./useFactoryAnchor";

export interface FactoryCoachProps {
  view: TutorialView;
  /** True while the title screen, a dialog or a boss fight is up: render nothing. */
  hidden: boolean;
  onSkip: () => void;
}

const FIRST_SIZE: BubbleSize = { width: 340, height: 120 };

/** The `data-factory-tutorial` anchors to ring for a step, best first. */
export function coachAnchors(view: TutorialView): string[] {
  if (!view.anchor) return [];
  if (view.anchor === "board-0") return view.step === "attack" ? ["board-0-attack", "board-0"] : ["board-0"];
  return [view.anchor];
}

export function FactoryCoach({ view, hidden, onSkip }: FactoryCoachProps) {
  const shown = view.active && !hidden;
  const spot = useFactoryAnchor(coachAnchors(view), shown);
  const visible = shown && !spot.covered;

  const bubbleRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState<BubbleSize>(FIRST_SIZE);
  useEffect(() => {
    const el = bubbleRef.current;
    if (!visible || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const next = { width: el.offsetWidth, height: el.offsetHeight };
      if (next.width > 0 && next.height > 0) setSize((s) => (s.width === next.width && s.height === next.height ? s : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [visible, view.step]);

  if (!visible) return null;
  const rect = spot.rect;
  const place = spot.vw > 0 ? placeBubble(rect, size, spot.vw, spot.vh) : null;
  const bubbleStyle: CSSProperties = place ? { left: place.left, top: place.top, bottom: "auto" } : {};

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
      <aside ref={bubbleRef} className="ig-panel ig-tut-bubble" style={bubbleStyle} aria-label="Tutorial" data-testid="factory-coach" data-step={view.step}>
        <span className="ig-tut-head" aria-hidden="true">
          <Character character="coach" mood="happy" scale={3} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold text-brass">Coach</span>
            <span className="text-[15px] text-muted" data-testid="factory-coach-count">
              {view.index} / {view.total}
            </span>
          </div>
          <p className="text-[17px] leading-snug text-text" aria-live="polite" data-testid="factory-coach-text">
            {view.text}
          </p>
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={onSkip}>
              Skip
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}
