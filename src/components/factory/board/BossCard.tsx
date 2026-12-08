"use client";

// The boss card at the top of the right column (SPEC §15.6, §15.9), about 132 px high. Before the
// gate: the boss's portrait, name, "8 / 10 checkmates" (compact: "182.4K / 250K") with a bar of
// fixed width, and what beating him unlocks (it wraps to a second line rather than being cut). At
// the gate a big pulsing CHALLENGE button (key C); after a lost fight it shows the cooldown. During
// a fight the card is the chess clock (48 px digits), the boss's line, "CHECK! 1 / 3 parried" and
// the boss king's guard bar; after it, the result for a moment. In the Hall of Fame (no boss) the
// card offers the next season. Everything comes from `bossCardView`.
import { memo } from "react";
import { HALL_OF_FAME_NAME, type BossCardView } from "@/lib/factory";
import { Character, Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ChessClock, formatClock } from "../art";
import { bossLine } from "../drama/lines";
import { formatCompact } from "../view";

export interface BossCardProps {
  /** `bossCardView(state, now)`; null in the Hall of Fame. */
  card: BossCardView | null;
  /** The clock's burn (a missed CHECK!) from the effects. */
  burnKey?: number;
  burnText?: string;
  paused: boolean;
  onChallenge: () => void;
  /** Hall of Fame: "Start season N" is possible, and the season it would be. */
  nextSeason?: number | null;
  onStartSeason?: () => void;
}

/** "182.4K / 250K checkmates": compact, so the line keeps its length whatever the gate. */
export function bossProgressText(mates: number, gate: number): string {
  return `${formatCompact(mates)} / ${formatCompact(gate)} checkmates`;
}

/** Whole seconds, rounded up. */
const seconds = (ms: number) => Math.max(0, Math.ceil(ms / 1000));

function HallOfFameCard({ nextSeason, onStartSeason, paused }: { nextSeason: number | null; onStartSeason?: () => void; paused: boolean }) {
  return (
    <section className="ig-panel ig-bs-boss" aria-label="Hall of Fame" data-testid="hall-of-fame">
      <span className="ig-bs-boss-portrait">
        <Character character="champion" mood="happy" scale={4} />
      </span>
      <div className="ig-bs-boss-main">
        <h2 className="ig-bs-boss-name text-crown">{HALL_OF_FAME_NAME}</h2>
        <p className="text-[20px] leading-tight text-text">No gates: the counter runs on.</p>
        <p className="text-[18px] leading-tight text-muted">A new season starts over, faster.</p>
      </div>
      {nextSeason !== null && onStartSeason ? (
        <Button variant="crown" size="lg" onClick={onStartSeason} disabled={paused} data-testid="start-season" className="ig-bs-boss-action">
          Season {nextSeason}
        </Button>
      ) : null}
    </section>
  );
}

export const BossCard = memo(function BossCard({ card, burnKey, burnText, paused, onChallenge, nextSeason = null, onStartSeason }: BossCardProps) {
  if (!card) return <HallOfFameCard nextSeason={nextSeason} onStartSeason={onStartSeason} paused={paused} />;

  if (card.fight) {
    const f = card.fight;
    return (
      <section className="ig-panel ig-bs-boss ig-bs-boss-fight" aria-label={`Boss fight: ${card.name}`} data-testid="boss-card" data-state="fight">
        <span className="ig-bs-boss-portrait ig-bs-boss-portrait-sm">
          <Character character={card.bossId} mood="angry" scale={3} />
        </span>
        <ChessClock msLeft={f.msLeft} burnKey={burnKey} burnText={burnText} className="ig-bs-clock" />
        <div className="ig-bs-boss-main">
          <p className="ig-bs-speech" data-testid="boss-line">
            {bossLine(card.bossId, card.line.moment, card.line.n)}
          </p>
          <p className="text-[20px] leading-none text-text" data-testid="boss-checks">
            <span className="text-bad">CHECK!</span> {f.checksParried} / {f.checksTotal} parried
            {f.wavesLeft > 0 ? <span className="text-muted"> · {f.wavesLeft === 1 ? "one more army" : `${f.wavesLeft} more armies`}</span> : null}
          </p>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[18px] leading-none text-muted">King</span>
            <ProgressBar value={f.kingHpShare} label={`${card.shortName}'s king`} color="var(--bad)" segment={8} className="h-3.5" />
          </div>
        </div>
      </section>
    );
  }

  const result = card.result;
  const cooling = card.cooldownMs > 0;
  return (
    <section className="ig-panel ig-bs-boss" aria-label={`Boss: ${card.name}`} data-testid="boss-card" data-state={result ? (result.won ? "won" : "lost") : card.canChallenge ? "ready" : "progress"}>
      <span className="ig-bs-boss-portrait">
        <Character character={card.bossId} mood={result ? (result.won ? "sad" : "happy") : card.atGate ? "angry" : "idle"} scale={4} />
      </span>
      <div className="ig-bs-boss-main">
        <h2 className="ig-bs-boss-name">{card.name}</h2>
        {result ? (
          <>
            <p className={`text-[24px] leading-none ${result.won ? "text-good" : "text-bad"}`} data-testid="boss-result">
              {result.won ? `Won with ${formatClock(result.clockLeftMs)} left!` : "Flag fell."}
            </p>
            <p className="ig-bs-speech" data-testid="boss-line">
              {bossLine(card.bossId, card.line.moment, card.line.n)}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <span className="shrink-0 text-[20px] leading-none whitespace-nowrap text-text tabular-nums" data-testid="boss-progress">
                {bossProgressText(card.mates, card.gate)}
              </span>
              <span className="ig-bs-boss-bar" data-testid="boss-bar">
                <ProgressBar value={card.progress} label={`Checkmates to ${card.shortName}`} color={card.atGate ? "var(--bad)" : "var(--good)"} segment={8} className="h-3.5" />
              </span>
            </div>
            <p className="ig-bs-boss-unlock" data-testid="boss-unlock">
              {card.unlockLine}
            </p>
          </>
        )}
      </div>
      {card.canChallenge ? (
        <button
          type="button"
          className="ig-btn ig-btn-lg ig-btn-bad ig-bs-challenge ig-bs-boss-action"
          onClick={onChallenge}
          disabled={paused}
          data-testid="boss-challenge"
          aria-keyshortcuts="C"
        >
          <Icon name="swords" scale={2} />
          <span>CHALLENGE</span>
          <span className="ig-bs-key">C</span>
        </button>
      ) : card.atGate && cooling ? (
        <span className="ig-bs-boss-action ig-bs-cooldown" data-testid="boss-cooldown">
          Again in {seconds(card.cooldownMs)} s
        </span>
      ) : null}
    </section>
  );
});
