"use client";

import { memo, useRef } from "react";
import { formatNumber, formatRate } from "@/lib/game";
import { Icon, PieceSprite } from "@/components/art";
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

/** Wordmark, currencies, Elo progress, mute and settings. 76 px high from `lg`, wraps below. */
export const TopBar = memo(function TopBar(props: TopBarProps) {
  const {
    insight,
    perSecond,
    elo,
    titleName,
    eloFraction,
    nextRivalName,
    nextRivalElo,
    showCrowns,
    crowns,
    extra,
    muted,
    onToggleMute,
    onOpenSettings,
  } = props;
  return (
    <header className="relative z-10 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b-[3px] border-ink bg-panel px-4 py-2 shadow-[0_4px_0_rgb(15_10_20/0.55)] lg:h-[76px] lg:flex-nowrap lg:py-0">
      <div className="order-1 flex items-center gap-2">
        <PieceSprite type="n" color="w" scale={2} flip className="-mt-1" />
        <h1 className="ig-heading text-[22px] whitespace-nowrap uppercase">Idle Gambit</h1>
      </div>

      <div className="order-3 flex w-full min-w-0 flex-wrap items-center gap-x-4 gap-y-2 lg:order-2 lg:w-auto lg:flex-1 lg:flex-nowrap">
        <div className="ig-inset flex min-w-[196px] shrink-0 items-center gap-2 py-1 pr-3 pl-2" aria-label="Insight" title="Insight">
          <Icon name="insight" scale={3} />
          <div className="flex min-w-0 flex-col gap-1">
            <InsightValue insight={insight} perSecond={perSecond} />
            <span className="text-[15px] leading-none whitespace-nowrap text-muted">+{formatRate(perSecond)}</span>
          </div>
        </div>

        <div className="w-60 min-w-0 shrink-0 xl:w-72">
          <div className="flex items-baseline gap-2 truncate text-[15px] leading-tight text-text">
            <span>
              Elo <span className="font-bold text-brass">{elo}</span>
            </span>
            <span className="truncate font-semibold">{titleName}</span>
          </div>
          <ProgressBar
            value={eloFraction}
            label="Progress to the next rival"
            className="my-1 h-4"
            color="var(--info)"
            segment={10}
          />
          <div className="truncate text-[15px] leading-tight text-muted">
            {nextRivalName !== null && nextRivalElo !== null
              ? `Next: ${nextRivalName} at ${nextRivalElo}`
              : "Every rival beaten: you are the World Champion"}
          </div>
        </div>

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
