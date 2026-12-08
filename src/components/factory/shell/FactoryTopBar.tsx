"use client";

// The factory's top bar (SPEC §13.4, §14.6), 80 px: logo · gold with its rate (the coins of
// `flyGold` land on it) · the Trophy chip once the player has had a Trophy · the checkmate
// counter, the biggest number on screen, with its bar and rate, and under it the Tempo flame
// meter once Tempo is unlocked (its row is always there, so nothing moves when it appears) ·
// league crest, name and "Boss in 655" · the Blitz chip · sound and settings. Adapted from the
// version 2 `TopBar` (shell), which is typed against the version 2 state.
import { memo, useRef } from "react";
import { FACTORY_PALETTE, Icon, PieceSprite, Sprite, leagueCrest } from "@/components/art";
import { TempoMeter, TrophyChip } from "@/components/factory/art";
import { BlitzChip } from "@/components/scene/BlitzChip";
import { useRollingNumber } from "@/components/shell/useRollingNumber";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatAmount, formatPerSecond, formatWhole } from "../view";

export interface FactoryTopBarProps {
  gold: number;
  goldRate: number;
  mates: number;
  target: number;
  /** Progress to the million, 0..1. */
  fraction: number;
  mateRate: number;
  league: number;
  leagueName: string;
  /** "Boss in 655", "Pete blocks the way", "Hall of Fame". */
  leagueLine: string;
  /** The league line is a warning (at the gate). */
  atGate: boolean;
  /** Blitz time left (0 = none). */
  blitzMs: number;
  /** Length of one Blitz and its production factor (`blitzView`). */
  blitzTotalMs: number;
  blitzFactor: number;
  /** Trophies on hand; null hides the chip (the player has never had one). */
  trophies: number | null;
  /** The Tempo meter (`tempoView` at the game clock); null while Tempo is locked. */
  tempo: { value: number; multiplier: number; onFire: boolean } | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
}

function Rolling({
  value,
  perSecond,
  format,
  className,
  testId,
  gold,
}: {
  value: number;
  perSecond: number;
  format: (n: number) => string;
  className: string;
  testId: string;
  gold?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useRollingNumber(ref, value, perSecond, format);
  return (
    <span ref={ref} className={className} data-testid={testId} data-gold-counter={gold ? "" : undefined}>
      {format(value)}
    </span>
  );
}

export const FactoryTopBar = memo(function FactoryTopBar(props: FactoryTopBarProps) {
  const { gold, goldRate, mates, target, fraction, mateRate, league, leagueName, leagueLine, atGate, blitzMs, muted, trophies, tempo } = props;
  const blitz = blitzMs > 0;
  return (
    <header className="relative z-10 flex h-20 shrink-0 items-center gap-3 border-b-[3px] border-ink bg-panel px-3 shadow-[0_4px_0_rgb(15_10_20/0.55)]">
      <div className="flex shrink-0 items-center gap-2">
        <PieceSprite type="n" color="w" scale={2} flip className="-mt-1" />
        <h1 className={`ig-heading text-[20px] leading-none whitespace-nowrap uppercase ${blitz ? "sr-only" : ""}`}>Idle Gambit</h1>
      </div>

      <div className="ig-inset flex h-[52px] w-[176px] shrink-0 items-center gap-2 pr-2 pl-1.5" aria-label="Gold" title="Gold">
        <Icon name="coinStack" scale={2} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Rolling
            value={gold}
            perSecond={goldRate}
            format={formatAmount}
            gold
            testId="gold-value"
            className="ig-text-outline inline-block origin-left text-[24px] leading-none font-bold text-brass"
          />
          <span
            className="text-[15px] leading-none whitespace-nowrap text-muted"
            data-testid="gold-rate"
            title="Gold per second your workshops keep up on their own (carving and attacking by hand come on top)"
          >
            {formatPerSecond(goldRate)}
          </span>
        </div>
      </div>

      {trophies !== null ? <TrophyChip count={trophies} bumpKey={trophies} className="shrink-0" /> : null}

      <div className="ig-inset flex h-[70px] min-w-0 flex-1 flex-col justify-center gap-0.5 pr-2.5 pl-1.5">
        <div
          className="flex h-[44px] min-w-0 items-center gap-2"
          aria-label={`Checkmates ${formatWhole(mates)} of ${formatWhole(target)}`}
          title="Checkmates: the goal is one million"
        >
          <PieceSprite type="k" color="b" scale={2} className="shrink-0" />
          {/* The biggest number on screen (SPEC §13.4): the count at full bar height, the goal and the rate beside it. */}
          <Rolling
            value={mates}
            perSecond={mateRate}
            format={formatWhole}
            testId="mates-value"
            className="ig-text-outline ig-fx3-mates inline-block shrink-0 origin-left leading-none font-bold text-good"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[17px] leading-none text-muted" data-testid="mates-target">
                / {formatWhole(target)}
              </span>
              <span
                className="ml-auto text-[15px] leading-none font-bold text-good"
                data-testid="mate-rate"
                title="Checkmates per second your workshops keep up on their own (carving and attacking by hand come on top)"
              >
                {formatPerSecond(mateRate)}
              </span>
            </div>
            <ProgressBar value={fraction} label="Progress to one million checkmates" className="h-3.5" color="var(--good)" segment={8} />
          </div>
        </div>
        {/* Tempo's row is reserved from the start: the meter appears without moving anything. */}
        <div
          className="flex h-5 items-center pl-0.5"
          data-testid="tempo-slot"
          title={tempo ? "Tempo: play by hand to heat it up; it cools down after 3 s without" : undefined}
        >
          {tempo ? <TempoMeter value={tempo.value} multiplier={tempo.multiplier} onFire={tempo.onFire} /> : null}
        </div>
      </div>

      <div className="flex w-[240px] shrink-0 items-center gap-2" data-testid="league-block">
        <span className="ig-tile h-11 w-11">
          <Sprite sprite={leagueCrest(Math.min(league, 7))} palette={FACTORY_PALETTE} scale={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-[17px] leading-tight font-bold text-text">{leagueName}</span>
          <span className={`truncate text-[15px] leading-tight ${atGate ? "font-bold text-bad" : "text-brass"}`} data-testid="league-line">
            {leagueLine}
          </span>
        </div>
      </div>

      {blitz ? <BlitzChip remainingMs={blitzMs} totalMs={props.blitzTotalMs} multiplier={props.blitzFactor} /> : null}

      <div className="flex shrink-0 items-center gap-2 pb-1">
        <Button
          icon
          aria-label={muted ? "Unmute sound" : "Mute sound"}
          aria-pressed={muted}
          title={muted ? "Unmute" : "Mute"}
          onClick={props.onToggleMute}
        >
          <Icon name={muted ? "speakerMuted" : "speaker"} scale={2} />
        </Button>
        <Button icon aria-label="Settings" title="Settings" onClick={props.onOpenSettings}>
          <Icon name="cog" scale={2} />
        </Button>
      </div>
    </header>
  );
});
