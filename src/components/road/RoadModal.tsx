"use client";

// The Road to 1000 (SPEC §12.5, §12.7): the eight stages as a path, the current stage's checklist
// with `Go` buttons, and the academy's mission below. Opened by R, the goal banner, the top bar and
// the tutorial's last bubble. Built like `Modal` but wider (the stage is 1280×720 in the desktop app).
import { useEffect, useId, useRef } from "react";
import { endings, missionStatus, roadStages, type GameState } from "@/lib/game";
import { Icon } from "@/components/art";
import { chapterName } from "./format";
import type { RoadJump } from "./jump";
import { MissionPanel } from "./MissionPanel";
import { RoadChecklist } from "./RoadChecklist";
import { RoadPath } from "./RoadPath";

export interface RoadModalProps {
  state: GameState;
  onClose: () => void;
  /** A `Go` button: Game closes the Road and jumps there. */
  onGo: (jump: RoadJump) => void;
}

export function RoadModal({ state, onClose, onGo }: RoadModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const stages = roadStages(state, chapterName);
  const current = stages.find((s) => s.status === "current") ?? null;

  useEffect(() => {
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="ig-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="ig-panel ig-pop flex max-h-[calc(100dvh-2.5rem)] w-full max-w-[1100px] flex-col overflow-hidden outline-none"
      >
        <header className="flex shrink-0 items-center justify-between gap-4 border-b-[3px] border-ink bg-raised py-2.5 pr-3 pl-5 shadow-[inset_0_3px_0_rgb(255_255_255/0.1)]">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="flex shrink-0 items-center">
              <Icon name="flame" scale={3} />
            </span>
            <h2 id={titleId} className="ig-heading min-w-0 text-[26px] leading-tight text-brass">
              Road to 1000
            </h2>
            <span className="hidden text-[15px] text-muted md:inline">Learn real chess and beat the Club Champion</span>
          </div>
          <button
            type="button"
            aria-label="Close"
            title="Close (Esc)"
            onClick={onClose}
            className="ig-btn ig-btn-sm ig-btn-icon shrink-0"
          >
            <Icon name="cross" scale={2} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <RoadPath stages={stages} />
            {/* The list scrolls to "You are here"; the checklist stays in view next to it. */}
            <div className="md:sticky md:top-0 md:self-start">
              <RoadChecklist state={state} stage={current} onGo={onGo} />
            </div>
          </div>
          <div className="mt-4">
            <MissionPanel mission={missionStatus(state)} endings={endings(state)} />
          </div>
        </div>
      </div>
    </div>
  );
}
