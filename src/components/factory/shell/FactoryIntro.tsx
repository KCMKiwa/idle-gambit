"use client";

// The three-panel intro of a new game (SPEC §14.2, §14.6): a pixel scene with one sentence each,
// `Next` / `Skip`. `onDone` runs after the last panel, on Skip and on Esc; the game pauses while it
// is open (it counts as a dialog). The settings replay it with the same component.
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { INTRO_PANEL_COUNT, IntroPanel } from "../art";

export interface FactoryIntroProps {
  /** One sentence per panel (`introView(state).panels`). */
  panels: readonly string[];
  /** Finished or skipped. */
  onDone: () => void;
}

export function FactoryIntro({ panels, onDone }: FactoryIntroProps) {
  const [page, setPage] = useState(0);
  const count = Math.min(INTRO_PANEL_COUNT, panels.length);
  const last = page >= count - 1;
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  // Esc skips (no close on a stray click beside the dialog: the intro is short and only shown once).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      doneRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const next = () => (last ? onDone() : setPage((p) => p + 1));
  const index = Math.max(0, Math.min(2, page)) as 0 | 1 | 2;
  return (
    <Modal
      title="Idle Gambit"
      size="lg"
      icon={<Icon name="crown" scale={3} />}
      footer={
        <>
          <span className="mr-auto self-center text-[15px] text-muted" data-testid="intro-page">
            {page + 1} / {count}
          </span>
          {last ? null : (
            <Button variant="ghost" onClick={onDone}>
              Skip
            </Button>
          )}
          <Button variant="primary" onClick={next} autoFocus>
            Next
          </Button>
        </>
      }
    >
      <div className="flex justify-center" data-testid="factory-intro">
        <IntroPanel key={index} index={index} caption={panels[index]} />
      </div>
    </Modal>
  );
}
