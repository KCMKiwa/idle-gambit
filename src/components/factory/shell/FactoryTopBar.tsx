"use client";

// The top bar of the Board screen (SPEC §15.9), 64 px, one line that never wraps: a small logo ·
// the gold chip (coin, 30 px digits that roll and bump when gold arrives; the coins of a capture
// land on it, `data-gold-counter`) with "+x /s" under it · the Trophies chip (opens Records) · the
// goal in the middle: checkmates in 36 px display type (exact, never rolling, so it matches the boss card), "/ 1,000,000" and a bar · league crest,
// name and "Boss in N" (red at the gate) · the Blitz chip while it runs · sound · settings.
import { memo, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "@/components/fx";
import { FACTORY_PALETTE, Icon, PieceSprite, Sprite, leagueCrest } from "@/components/art";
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
  league: number;
  leagueName: string;
  /** "Boss in 655", "Pete blocks the way", "No gates: play on". */
  leagueLine: string;
  /** The league line is a warning (at the gate). */
  atGate: boolean;
  /** Blitz time left (0 = none). */
  blitzMs: number;
  /** Length of one Blitz and its gold factor (`blitzView`). */
  blitzTotalMs: number;
  blitzFactor: number;
  /** Trophies on hand. */
  trophies: number;
  /** Opens Records (achievements, seasons, statistics, the league ladder). */
  onOpenRecords: () => void;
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

/**
 * The checkmate counter: always the exact number of this render (the boss card shows the same
 * count in the same frame, so it never rolls behind it), with a small bump when it rises.
 */
function MatesCounter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useLayoutEffect(() => {
    const el = ref.current;
    const rose = value > prev.current;
    prev.current = value;
    if (!el || !rose || prefersReducedMotion()) return;
    el.classList.remove("ig-bump");
    void el.offsetWidth;
    el.classList.add("ig-bump");
  }, [value]);
  return (
    <span ref={ref} className="ig-text-outline ig-bs-mates inline-block shrink-0 origin-left" data-testid="mates-value">
      {formatWhole(value)}
    </span>
  );
}

export const FactoryTopBar = memo(function FactoryTopBar(props: FactoryTopBarProps) {
  const { gold, goldRate, mates, target, fraction, league, leagueName, leagueLine, atGate, blitzMs, muted, trophies } = props;
  const blitz = blitzMs > 0;
  return (
    <header className="ig-bs-topbar" data-testid="top-bar">
      <div className="flex shrink-0 items-center gap-1.5" title="Idle Gambit">
        <PieceSprite type="n" color="w" scale={2} flip />
        <span className="sr-only">Idle Gambit</span>
      </div>

      <div className="ig-inset ig-bs-gold" aria-label="Gold" title="Gold: captures and checkmates pay it; spend it in Up next and the Opening Tree">
        <Icon name="coin" scale={3} />
        <div className="flex min-w-0 flex-col">
          <Rolling
            value={gold}
            perSecond={goldRate}
            format={formatAmount}
            gold
            testId="gold-value"
            className="ig-text-outline ig-bs-gold-value inline-block origin-left"
          />
          <span className="text-[18px] leading-none whitespace-nowrap text-muted" data-testid="gold-rate" title="Gold per second, measured over the last seconds">
            {formatPerSecond(goldRate)}
          </span>
        </div>
      </div>

      <button
        type="button"
        className="ig-btn ig-bs-trophies"
        onClick={props.onOpenRecords}
        aria-label={`Trophies ${formatWhole(trophies)}: open Records`}
        title="Records: achievements, seasons, statistics, the league ladder"
        data-testid="trophy-chip"
      >
        <Icon name="trophy" scale={2} />
        <span className="text-[24px] leading-none tabular-nums">{formatWhole(trophies)}</span>
      </button>

      <div
        className="ig-bs-goal"
        aria-label={`Checkmates ${formatWhole(mates)} of ${formatWhole(target)}`}
        title="The goal: one million checkmates"
      >
        <PieceSprite type="k" color="b" scale={2} className="shrink-0" />
        <MatesCounter value={mates} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[20px] leading-none whitespace-nowrap text-muted" data-testid="mates-target">
            / {formatWhole(target)}
          </span>
          <ProgressBar value={fraction} label="Progress to one million checkmates" className="h-3.5" color="var(--good)" segment={8} />
        </div>
      </div>

      <div className="flex max-w-[324px] min-w-[264px] shrink-0 items-center gap-2" data-testid="league-block">
        <span className="ig-tile h-11 w-11 shrink-0">
          <Sprite sprite={leagueCrest(Math.min(league, 7))} palette={FACTORY_PALETTE} scale={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-[20px] leading-none text-text">{leagueName}</span>
          <span className={`truncate text-[18px] leading-none ${atGate ? "text-bad" : "text-brass"}`} data-testid="league-line">
            {leagueLine}
          </span>
        </div>
      </div>

      {blitz ? <BlitzChip remainingMs={blitzMs} totalMs={props.blitzTotalMs} multiplier={props.blitzFactor} /> : null}

      <div className="flex shrink-0 items-center gap-2 pb-1">
        <Button icon aria-label={muted ? "Unmute sound" : "Mute sound"} aria-pressed={muted} title={muted ? "Unmute" : "Mute"} onClick={props.onToggleMute}>
          <Icon name={muted ? "speakerMuted" : "speaker"} scale={2} />
        </Button>
        <Button icon aria-label="Settings" title="Settings" onClick={props.onOpenSettings}>
          <Icon name="cog" scale={2} />
        </Button>
      </div>
    </header>
  );
});
