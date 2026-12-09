"use client";

// The run column of the Stage (SPEC §16.2: x 16, 256 px wide): where am I, what is my goal. From the
// top: the opponent card (`OpponentCard`), the checkmates card (blue tab with "of 1,000,000", the
// total in 40 px display digits and a thin bar), the power chips (red "HAND 6.1", blue "ARMY
// 148/s") over the Tempo meter, the gold card (gold tab with "+39 /s", coin and the amount in 32 px) with the Trophies
// chip beside it (opens Records), the league ladder (hidden during a boss fight), and the footer
// (Records, sound, settings as 40 px buttons). Props in, callbacks out; no game maths.
// Anchors: `data-mates-counter` (the checkmates total), `data-gold-counter` (the gold amount).
import { memo, useLayoutEffect, useRef, type ReactNode } from "react";
import type { LadderView, TempoView } from "@/lib/factory";
import { prefersReducedMotion } from "@/components/fx";
import { Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { TempoMeter } from "../art";
import { formatAmount, formatPerSecond, formatWhole } from "../view";
import { LeagueLadder } from "./LeagueLadder";
import { StageCard } from "./StageCard";
import { useCountRoll } from "./useCountRoll";

/**
 * The checkmate total, with a small bump when it rises; it rolls to a new total over 300 ms
 * (`useCountRoll`). The rolling digits are hidden from assistive technology; the exact total sits
 * beside them, visually hidden, at all times.
 */
function MatesCounter({ value }: { value: number }) {
  const outer = useRef<HTMLSpanElement>(null);
  const digits = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useCountRoll(digits, value, formatWhole);
  useLayoutEffect(() => {
    const el = outer.current;
    const rose = value > prev.current;
    prev.current = value;
    if (!el || !rose || prefersReducedMotion()) return;
    el.classList.remove("ig-bump");
    void el.offsetWidth;
    el.classList.add("ig-bump");
  }, [value]);
  const exact = formatWhole(value);
  return (
    <span ref={outer} className="ig-st-mates-value" data-mates-counter="">
      <span ref={digits} aria-hidden="true" data-testid="mates-value">
        {exact}
      </span>
      <span className="sr-only" data-testid="mates-exact">
        {exact}
      </span>
    </span>
  );
}

export interface MatesCardProps {
  mates: number;
  target: number;
  /** Progress to the million, 0..1. */
  fraction: number;
}

export const MatesCard = memo(function MatesCard({ mates, target, fraction }: MatesCardProps) {
  const f = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  return (
    <StageCard
      tab="Checkmates"
      tone="blue"
      label={`Checkmates ${formatWhole(mates)} of ${formatWhole(target)}`}
      className="ig-st-mates"
      testId="mates-card"
      aside={
        <span className="ig-st-card-aside ig-st-mates-target" data-testid="mates-target">
          of {formatWhole(target)}
        </span>
      }
    >
      <MatesCounter value={mates} />
      <span className="ig-st-thinbar" role="progressbar" aria-label="Progress to one million checkmates" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f * 100)}>
        <span className="ig-st-thinbar-fill" style={{ transform: `scaleX(${f})` }} />
      </span>
    </StageCard>
  );
});

export interface PowerChipsProps {
  hand: number;
  army: number;
  tempo: TempoView;
}

/** "HAND 6.1" and "ARMY 148/s" side by side, the Tempo meter under them. */
export const PowerChips = memo(function PowerChips({ hand, army, tempo }: PowerChipsProps) {
  return (
    <section className="ig-st-power" aria-label="Power">
      <div className="ig-st-power-chips">
        <span className="ig-st-chip" data-tone="red" title="Hand: the damage of one hit" data-testid="power-hand">
          HAND {formatAmount(hand)}
        </span>
        <span className="ig-st-chip" data-tone="blue" title="Army: damage per second of your white pieces" data-testid="power-army">
          ARMY {formatAmount(army)}/s
        </span>
      </div>
      {tempo.unlocked ? (
        <span className="ig-st-tempo" title="Tempo: hit by hand to heat it up; it cools down after 3 s without">
          <TempoMeter value={tempo.value} multiplier={tempo.goldMult} onFire={tempo.onFire} />
        </span>
      ) : null}
    </section>
  );
});

/** The gold amount: rolls to a new value over 300 ms (`useCountRoll`); the exact amount is the accessible text. */
function GoldAmount({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useCountRoll(ref, value, formatAmount);
  const exact = formatAmount(value);
  return (
    <span className="ig-st-gold-value" data-gold-counter="">
      <span ref={ref} aria-hidden="true" data-testid="gold-value">
        {exact}
      </span>
      <span className="sr-only" data-testid="gold-exact">
        {exact}
      </span>
    </span>
  );
}

export interface GoldCardProps {
  gold: number;
  goldRate: number;
  trophies: number;
  onOpenRecords: () => void;
}

/** The gold card and the Trophies chip beside it (opens Records). */
export const GoldCard = memo(function GoldCard({ gold, goldRate, trophies, onOpenRecords }: GoldCardProps) {
  return (
    <div className="ig-st-gold-row">
      <StageCard
        tab="Gold"
        tone="gold"
        className="ig-st-gold"
        testId="gold-card"
        aside={
          <span className="ig-st-card-aside ig-st-gold-rate" data-testid="gold-rate" title="Gold per second, measured over the last seconds">
            {formatPerSecond(goldRate)}
          </span>
        }
      >
        <div className="ig-st-gold-body" title="Gold: captures and checkmates pay it; spend it in the shop and the Opening Tree">
          <Icon name="coin" scale={3} />
          <GoldAmount value={gold} />
        </div>
      </StageCard>
      <button
        type="button"
        className="ig-st-trophies"
        onClick={onOpenRecords}
        aria-label={`Trophies ${formatWhole(trophies)}: open Records`}
        title="Trophies: open Records (achievements, seasons, statistics)"
        data-testid="trophy-chip"
      >
        <Icon name="trophy" scale={3} />
        <span className="ig-st-trophies-count">{formatWhole(trophies)}</span>
      </button>
    </div>
  );
});

export interface RunFooterProps {
  muted: boolean;
  onOpenRecords: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
}

export const RunFooter = memo(function RunFooter({ muted, onOpenRecords, onToggleMute, onOpenSettings }: RunFooterProps) {
  return (
    <footer className="ig-st-footer">
      <Button onClick={onOpenRecords} className="ig-st-footer-records" data-testid="records-button" title="Records: achievements, seasons, statistics">
        Records
      </Button>
      <Button icon aria-label={muted ? "Unmute sound" : "Mute sound"} aria-pressed={muted} title={muted ? "Unmute" : "Mute"} onClick={onToggleMute}>
        <Icon name={muted ? "speakerMuted" : "speaker"} scale={2} />
      </Button>
      <Button icon aria-label="Settings" title="Settings" onClick={onOpenSettings}>
        <Icon name="cog" scale={2} />
      </Button>
    </footer>
  );
});

export interface RunColumnProps {
  /** The opponent card (it owns the fight's clock and CHALLENGE). */
  opponent: ReactNode;
  mates: MatesCardProps;
  power: PowerChipsProps;
  gold: Omit<GoldCardProps, "onOpenRecords">;
  ladder: LadderView;
  /** A boss fight runs: the ladder steps aside for the clock. */
  fight: boolean;
  footer: Omit<RunFooterProps, "onOpenRecords">;
  onOpenRecords: () => void;
}

export function RunColumn({ opponent, mates, power, gold, ladder, fight, footer, onOpenRecords }: RunColumnProps) {
  return (
    <div className="ig-st-run" data-testid="run-column">
      {opponent}
      <MatesCard {...mates} />
      <PowerChips {...power} />
      <GoldCard {...gold} onOpenRecords={onOpenRecords} />
      {fight ? null : <LeagueLadder view={ladder} />}
      <RunFooter {...footer} onOpenRecords={onOpenRecords} />
    </div>
  );
}
