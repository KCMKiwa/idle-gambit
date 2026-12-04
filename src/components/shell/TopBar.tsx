"use client";

import { memo } from "react";
import { formatNumber, formatRate } from "@/lib/game";
import { KNIGHT, QUEEN } from "@/components/ui/glyph";
import { ProgressBar } from "@/components/ui/ProgressBar";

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

const LABEL = "text-[11px] font-medium uppercase tracking-wider text-muted";

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M3 8h3l4-3.5v11L6 12H3z" fill="currentColor" stroke="none" />
      {muted ? (
        <path d="M13 7.5l5 5m0-5l-5 5" strokeLinecap="round" />
      ) : (
        <path d="M13 7a4 4 0 010 6m2.5-8.5a7.5 7.5 0 010 11" strokeLinecap="round" />
      )}
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="10" cy="10" r="2.6" />
      <path
        d="M10 2.5v2.2m0 10.6v2.2M2.5 10h2.2m10.6 0h2.2M4.7 4.7l1.6 1.6m7.4 7.4l1.6 1.6M4.7 15.3l1.6-1.6m7.4-7.4l1.6-1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

const ICON_BUTTON =
  "flex h-10 w-10 items-center justify-center rounded-[8px] text-muted transition-colors duration-150 ease-out hover:bg-raised hover:text-text";

/** Wordmark, currencies, Elo progress, mute and settings. 64 px high from `lg`, wraps below. */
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
    <header className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-panel px-4 py-2 lg:h-16 lg:flex-nowrap lg:py-0">
      <div className="order-1 flex items-center gap-2">
        <span aria-hidden="true" className="font-chess text-2xl leading-none text-brass">
          {KNIGHT}
        </span>
        <h1 className="font-serif text-xl whitespace-nowrap text-text">Idle Gambit</h1>
      </div>

      <div className="order-3 flex w-full min-w-0 flex-wrap items-center gap-x-6 gap-y-2 lg:order-2 lg:w-auto lg:flex-1 lg:flex-nowrap">
        <div className="min-w-0" aria-label="Insight">
          <div className={LABEL}>Insight</div>
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="text-2xl leading-7 font-semibold text-brass" data-testid="insight-value">
              {formatNumber(insight)}
            </span>
            <span className="text-sm text-muted">+{formatRate(perSecond)}</span>
          </div>
        </div>

        <div className="w-56 min-w-0 shrink-0 sm:w-64">
          <div className="truncate text-sm text-text">
            Elo <span className="font-semibold">{elo}</span>
            <span className="text-muted"> · </span>
            {titleName}
          </div>
          <ProgressBar value={eloFraction} label="Progress to the next rival" className="mt-1 h-1.5" />
          <div className="mt-1 truncate text-xs text-muted">
            {nextRivalName !== null && nextRivalElo !== null
              ? `Next: ${nextRivalName} at ${nextRivalElo}`
              : "Every rival beaten: you are the World Champion"}
          </div>
        </div>

        {showCrowns ? (
          <div className="shrink-0" aria-label="Crowns">
            <div className={LABEL}>Crowns</div>
            <div className="flex items-center gap-1 text-xl leading-7 font-semibold text-brass">
              <span aria-hidden="true" className="font-chess">
                {QUEEN}
              </span>
              <span>{formatNumber(crowns)}</span>
            </div>
          </div>
        ) : null}

        {extra}
      </div>

      <div className="order-2 ml-auto flex items-center gap-1 lg:order-3">
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={muted ? "Unmute sound" : "Mute sound"}
          aria-pressed={muted}
          title={muted ? "Unmute (M)" : "Mute (M)"}
          onClick={onToggleMute}
        >
          <SpeakerIcon muted={muted} />
        </button>
        <button type="button" className={ICON_BUTTON} aria-label="Settings" title="Settings" onClick={onOpenSettings}>
          <GearIcon />
        </button>
      </div>
    </header>
  );
});
