"use client";

import type { RoadStage } from "@/lib/game";
import { Character, Icon, PieceSprite } from "@/components/art";
import { Chip } from "@/components/ui/Chip";
import { chapterName } from "./format";

export interface RoadPathProps {
  /** `roadStages(state, chapterName)`, rival 1 first. */
  stages: readonly RoadStage[];
}

/** What a stage teaches: its new lessons, then its new Master Class chapters. */
function teachesLine(stage: RoadStage): string {
  return [...stage.teaches, ...stage.chapters.map(chapterName)].join(", ");
}

function StageMarker({ stage }: { stage: RoadStage }) {
  if (stage.status === "done") {
    return (
      <span className="flex shrink-0 items-center gap-1 text-[15px] font-bold text-good">
        <Icon name="check" scale={2} />
        <span className="sr-only">Done</span>
      </span>
    );
  }
  if (stage.status === "current") {
    return (
      <span className="flex shrink-0 items-center gap-1" data-testid="road-marker">
        <PieceSprite type="k" color="w" scale={1} halo="#0f0a14" />
        <Chip tone="brass">You are here</Chip>
      </span>
    );
  }
  return (
    <span className="shrink-0">
      <Icon name="lock" scale={2} className="opacity-70" />
      <span className="sr-only">Locked</span>
    </span>
  );
}

/**
 * Brings the current stage into view when the Road opens (the list starts at the Club Champion, the
 * player may be further down). A ref callback, so no effect and no state; with every rival beaten
 * no stage is current and the list stays at the top.
 */
function showCurrent(el: HTMLLIElement | null): void {
  el?.scrollIntoView?.({ block: "center", inline: "nearest" });
}

/**
 * The eight stages as a climbing path: the Club Champion at the top, Pete at the bottom. Beaten
 * stages carry a tick, the current one the player's marker, later ones are dimmed.
 */
export function RoadPath({ stages }: RoadPathProps) {
  const top = [...stages].reverse();
  return (
    <ol aria-label="The eight stages" className="relative flex flex-col gap-2">
      <span aria-hidden="true" className="absolute top-6 bottom-6 left-[31px] w-2 border-x-[3px] border-ink bg-wood" />
      {top.map((stage) => {
        const current = stage.status === "current";
        const locked = stage.status === "locked";
        const teaches = teachesLine(stage);
        return (
          <li
            key={stage.rivalId}
            ref={current ? showCurrent : undefined}
            aria-label={`${stage.index}. ${stage.name}`}
            aria-current={current ? "step" : undefined}
            data-status={stage.status}
            className={`ig-card relative flex items-center gap-3 p-2 ${current ? "ig-card-active" : ""} ${locked ? "bg-panel!" : ""}`}
          >
            <span aria-hidden="true" className={`ig-tile relative z-[1] h-[58px] w-[54px] shrink-0 ${current ? "bg-bad-dark!" : ""}`}>
              <Character
                character={stage.rivalId}
                mood={stage.status === "done" ? "sad" : current ? "angry" : "idle"}
                scale={2}
                blink={!locked}
                className={stage.status === "done" ? "ig-grey" : locked ? "ig-silhouette" : ""}
              />
            </span>
            <div className={`min-w-0 flex-1 ${locked ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[17px] leading-tight font-bold text-brass tabular-nums">{stage.elo}</span>
                <span className="min-w-0 truncate text-[17px] leading-tight font-bold text-text">{stage.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[15px] leading-snug text-muted">
                <span>{stage.title}</span>
                <Chip tone={stage.kind === "game" ? "bad" : "muted"}>{stage.kind === "game" ? "Full game" : "Exam"}</Chip>
              </div>
              {teaches ? <p className="text-[15px] leading-snug text-muted">Teaches: {teaches}</p> : null}
            </div>
            <StageMarker stage={stage} />
          </li>
        );
      })}
    </ol>
  );
}
