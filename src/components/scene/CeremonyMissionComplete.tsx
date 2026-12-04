"use client";

import { MISSION_MILESTONE_BONUS, MISSION_TARGET } from "@/lib/game";
import { Character, PieceSprite } from "@/components/art";
import { formatCheckmates, percent } from "@/components/road/format";
import type { CeremonyItem } from "./ceremonies";

type MissionCompleteItem = Extract<CeremonyItem, { kind: "missionComplete" }>;

export interface CeremonyMissionCompleteProps {
  item: MissionCompleteItem;
  still: boolean;
  /** The Club Champion is beaten: the road is done too (else the caption points at him). */
  championBeaten: boolean;
}

/**
 * 100,000 checkmates (SPEC §12.6): the big ribbon of the title ceremony reading MISSION COMPLETE,
 * a fallen black king above it and the academy's students cheering below.
 */
export function CeremonyMissionComplete({ item, still, championBeaten }: CeremonyMissionCompleteProps) {
  return (
    <div className="ig-cer-title ig-cer-title-champion" data-ceremony={item.kind}>
      <span className={still ? "" : "ig-cer-crown-drop"}>
        <PieceSprite type="k" color="b" scale={4} halo="#d9c2ff" className="rotate-90" />
      </span>
      <div className={`ig-cer-ribbon ${still ? "" : "ig-cer-unroll"}`}>
        <span className="ig-cer-roller ig-cer-roller-left" aria-hidden="true" />
        <div className="ig-cer-ribbon-face">
          <span className="ig-cer-ribbon-label">{formatCheckmates(MISSION_TARGET)} checkmates</span>
          <span className="ig-cer-ribbon-title">Mission complete</span>
          <span className="ig-cer-ribbon-label">Student production {percent(MISSION_MILESTONE_BONUS)}</span>
        </div>
        <span className="ig-cer-roller ig-cer-roller-right" aria-hidden="true" />
      </div>
      <div className="ig-cer-rival">
        <span className="flex items-end gap-3" aria-hidden="true">
          <Character character="student" mood="happy" scale={3} />
          <Character character="coach" mood="happy" scale={4} />
          <Character character="student" mood="happy" scale={3} blinkDelay={-0.8} />
        </span>
        <span className="ig-cer-caption">
          {championBeaten
            ? "Your academy is a checkmate machine."
            : "Your academy is a checkmate machine. One goal left: beat the Club Champion."}
        </span>
      </div>
    </div>
  );
}
