"use client";

import { PieceSprite } from "@/components/art";
import type { CeremonyItem } from "./ceremonies";

type MissionItem = Extract<CeremonyItem, { kind: "mission" }>;

export interface CeremonyMissionProps {
  item: MissionItem;
  still: boolean;
  /** A click on the medal skips it (the rest of the window stays usable). */
  onSkip: () => void;
}

/** A checkmate milestone below 100,000: a medal like an achievement's, with the toppled black king. */
export function CeremonyMission({ item, still, onSkip }: CeremonyMissionProps) {
  return (
    <div className={`ig-cer-medal ${still ? "" : "ig-cer-drop"}`} data-ceremony="mission" onClick={onSkip}>
      <span className="ig-cer-medal-disc bg-good!" aria-hidden="true">
        <span className="ig-cer-medal-tails" />
        <PieceSprite type="k" color="b" scale={2} className="rotate-90" />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="ig-cer-medal-label">Mission</span>
        <span className="ig-cer-medal-name">{item.text}</span>
        {item.detail ? <span className="text-[15px] leading-tight text-good">{item.detail}</span> : null}
      </span>
    </div>
  );
}
