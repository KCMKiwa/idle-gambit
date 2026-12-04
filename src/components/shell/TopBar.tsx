"use client";

import { memo, useRef } from "react";
import { formatNumber, formatRate, type MissionStatus } from "@/lib/game";
import { Icon, PieceSprite } from "@/components/art";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";
import { formatCheckmates, formatMateRate, milestoneFraction } from "@/components/road/format";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useRollingNumber } from "./useRollingNumber";

export interface TopBarProps {
  /** Extra status chips rendered after the Crowns block (for example the Blitz timer). */
  extra?: React.ReactNode;
  insight: number;
  perSecond: number;
  elo: number;
  titleName: string;
  /** 0..1 towards the next rival's Elo. */
  eloFraction: number;
  nextRivalName: string | null;
  nextRivalElo: number | null;
  /** The Elo cap is active (SPEC §12.1): the Elo is held until this rival is beaten. */
  eloCap: { rivalName: string; cap: number } | null;
  /** `missionStatus(state)`: the checkmate counter next to Elo. */
  mission: MissionStatus;
  /** The Elo block and the checkmate counter open the Road to 1000. */
  onOpenRoad: () => void;
  showCrowns: boolean;
  crowns: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
}

/** The Insight counter: rolls up and bumps on a jump, follows passive income tick by tick. */
function InsightValue({ insight, perSecond }: { insight: number; perSecond: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useRollingNumber(ref, insight, perSecond, formatNumber);
  return (
    <span
      ref={ref}
      className="ig-text-outline inline-block origin-left text-[28px] leading-none font-bold text-brass tabular-nums"
      data-testid="insight-value"
    >
      {formatNumber(insight)}
    </span>
  );
}

/** The mission next to Elo: king, `Checkmates 1 / 100,000`, the bar between milestones, the rate. */
function MissionBlock({ mission, onOpenRoad }: { mission: MissionStatus; onOpenRoad: () => void }) {
  const rate = formatMateRate(mission.ratePerSecond);
  const sub =
    mission.nextMilestone === null
      ? "Mission complete"
      : `Next: ${formatCheckmates(mission.nextMilestone)}`;
  return (
    <button
      type="button"
      data-tutorial={TUTORIAL_ANCHOR.mission}
      aria-label={`Checkmates ${formatCheckmates(mission.checkmates)} of ${formatCheckmates(mission.target)}: open the Road to 1000`}
      title="The mission: 100,000 checkmates (R: Road to 1000)"
      onClick={onOpenRoad}
      className="ig-inset flex w-[264px] min-w-0 shrink-0 cursor-pointer items-center gap-2 py-1 pr-2.5 pl-1.5 text-left hover:bg-raised"
    >
      <PieceSprite type="k" color="b" scale={2} className="shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] leading-tight whitespace-nowrap text-text" data-testid="checkmates-value">
          Checkmates <span className="font-bold text-good">{formatCheckmates(mission.checkmates)}</span>
          <span className="text-muted"> / {formatCheckmates(mission.target)}</span>
        </span>
        <ProgressBar
          value={milestoneFraction(mission)}
          label="Progress to the next checkmate milestone"
          className="my-1 h-3.5"
          color="var(--good)"
          segment={8}
        />
        <span className="flex justify-between gap-2 text-[15px] leading-tight whitespace-nowrap text-muted">
          <span className="truncate">{sub}</span>
          {rate ? <span className="shrink-0 font-bold text-good">{rate}</span> : null}
        </span>
      </span>
    </button>
  );
}

/** Wordmark, currencies, Elo progress, the mission, mute and settings. 76 px high from `lg`, wraps below. */
export const TopBar = memo(function TopBar(props: TopBarProps) {
  const {
    insight,
    perSecond,
    elo,
    titleName,
    eloFraction,
    nextRivalName,
    nextRivalElo,
    eloCap,
    mission,
    onOpenRoad,
    showCrowns,
    crowns,
    extra,
    muted,
    onToggleMute,
    onOpenSettings,
  } = props;
  const crowded = showCrowns && extra != null && extra !== false;
  return (
    <header className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b-[3px] border-ink bg-panel px-4 py-2 shadow-[0_4px_0_rgb(15_10_20/0.55)] lg:h-[76px] lg:flex-nowrap lg:py-0">
      <div className="order-1 flex items-center gap-2">
        <PieceSprite type="n" color="w" scale={2} flip className="-mt-1" />
        {/* With Crowns and a chip in `extra` (Blitz) the bar is full at 1280 px: the knight stays, the name moves to the screen reader. */}
        <h1 className={`ig-heading text-[22px] whitespace-nowrap uppercase ${crowded ? "sr-only" : ""}`}>Idle Gambit</h1>
      </div>

      <div className="order-3 flex w-full min-w-0 flex-wrap items-center gap-x-4 gap-y-2 lg:order-2 lg:w-auto lg:flex-1 lg:flex-nowrap">
        <div className="ig-inset flex min-w-[196px] shrink-0 items-center gap-2 py-1 pr-3 pl-2" aria-label="Insight" title="Insight">
          <Icon name="insight" scale={3} />
          <div className="flex min-w-0 flex-col gap-1">
            <InsightValue insight={insight} perSecond={perSecond} />
            <span className="text-[15px] leading-none whitespace-nowrap text-muted">+{formatRate(perSecond)}</span>
          </div>
        </div>

        <button
          type="button"
          data-tutorial={TUTORIAL_ANCHOR.elo}
          title={
            eloCap
              ? `Your Elo stays at ${eloCap.cap} until you beat ${eloCap.rivalName}. Open the Road to 1000 (R)`
              : "Elo: open the Road to 1000 (R)"
          }
          onClick={onOpenRoad}
          className="-mx-1.5 w-60 min-w-0 shrink-0 cursor-pointer rounded-[6px] px-1.5 text-left hover:bg-raised"
        >
          <span className="flex items-baseline gap-2 truncate text-[15px] leading-tight text-text">
            <span className="whitespace-nowrap">
              Elo <span className="font-bold text-brass">{elo}</span>
            </span>
            <span className="truncate font-semibold">{titleName}</span>
          </span>
          <ProgressBar
            value={eloFraction}
            label="Progress to the next rival"
            className="my-1 h-4"
            color="var(--info)"
            segment={10}
          />
          <span className={`block truncate text-[15px] leading-tight ${eloCap ? "text-brass" : "text-muted"}`}>
            {eloCap
              ? `Next: beat ${eloCap.rivalName}`
              : nextRivalName !== null && nextRivalElo !== null
                ? `Next: ${nextRivalName} at ${nextRivalElo}`
                : "Every rival beaten"}
          </span>
        </button>

        <MissionBlock mission={mission} onOpenRoad={onOpenRoad} />

        {showCrowns ? (
          <div className="ig-inset flex shrink-0 items-center gap-2 py-1 pr-3 pl-2" aria-label="Crowns" title="Crowns">
            <Icon name="crown" scale={3} />
            <span className="ig-text-outline text-[26px] leading-none font-bold text-crown tabular-nums">
              {formatNumber(crowns)}
            </span>
          </div>
        ) : null}

        {extra}
      </div>

      <div className="order-2 ml-auto flex items-center gap-2 pb-1 lg:order-3">
        <Button
          icon
          aria-label={muted ? "Unmute sound" : "Mute sound"}
          aria-pressed={muted}
          title={muted ? "Unmute (M)" : "Mute (M)"}
          onClick={onToggleMute}
        >
          <Icon name={muted ? "speakerMuted" : "speaker"} scale={2} />
        </Button>
        <Button icon aria-label="Settings" title="Settings" onClick={onOpenSettings}>
          <Icon name="cog" scale={2} />
        </Button>
      </div>
    </header>
  );
});
