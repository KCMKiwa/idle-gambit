"use client";

// The opponent card at the top of the run column (SPEC §16.2), red tab "OPPONENT". Before the gate:
// the boss's portrait (64 px), his name (24 px, may wrap), "37 / 100 checkmates" with a bar of fixed
// width and what beating him unlocks (up to two lines, never clipped). At the gate the CHALLENGE
// button (key C); after a lost fight the cooldown. In a fight the tab reads "BOSS FIGHT" and the
// card holds the chess clock (40 px digits), "CHECK! 0 / 2 parried" and the king's bar; the boss's
// line is the speech bubble over the board (`BossSpeech`). After the fight the result for a moment.
// In the Hall of Fame (no boss) the card offers the next season. Everything comes from
// `bossCardView`. Anchors: `data-boss-portrait` (the portrait), `data-clock` (the clock).
import { memo } from "react";
import { HALL_OF_FAME_NAME, type BossCardView } from "@/lib/factory";
import { Character, Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ChessClock, formatClock } from "../art";
import { formatCompact } from "../view";
import { StageCard } from "./StageCard";

export interface OpponentCardProps {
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

/** The 64 px portrait tile. */
function Portrait({ card, mood }: { card: BossCardView; mood: "idle" | "angry" | "happy" | "sad" }) {
  return (
    <span className="ig-st-portrait" data-boss-portrait="" data-boss={card.bossId}>
      <Character character={card.bossId} mood={mood} scale={2} />
    </span>
  );
}

function HallOfFameCard({ nextSeason, onStartSeason, paused }: { nextSeason: number | null; onStartSeason?: () => void; paused: boolean }) {
  return (
    <StageCard tab={HALL_OF_FAME_NAME} tone="purple" className="ig-st-opponent" testId="hall-of-fame">
      <div className="ig-st-opp-top">
        <span className="ig-st-portrait">
          <Character character="champion" mood="happy" scale={2} />
        </span>
        <p className="ig-st-opp-lines">
          <span className="text-text">No gates: the counter runs on.</span>
        </p>
      </div>
      <p className="ig-st-opp-unlock text-muted">A new season starts over, faster.</p>
      {nextSeason !== null && onStartSeason ? (
        <Button variant="crown" onClick={onStartSeason} disabled={paused} data-testid="start-season" className="ig-st-opp-action">
          Start season {nextSeason}
        </Button>
      ) : null}
    </StageCard>
  );
}

export const OpponentCard = memo(function OpponentCard({ card, burnKey, burnText, paused, onChallenge, nextSeason = null, onStartSeason }: OpponentCardProps) {
  if (!card) return <HallOfFameCard nextSeason={nextSeason} onStartSeason={onStartSeason} paused={paused} />;

  if (card.fight) {
    const f = card.fight;
    return (
      <StageCard tab="Boss fight" tone="red" label={`Boss fight: ${card.name}`} className="ig-st-opponent" testId="boss-card" data={{ "data-state": "fight" }}>
        <div className="ig-st-opp-top">
          <Portrait card={card} mood="angry" />
          <h3 className="ig-st-opp-name">{card.name}</h3>
        </div>
        <div className="ig-st-opp-clock" data-clock="">
          <ChessClock msLeft={f.msLeft} burnKey={burnKey} burnText={burnText} />
        </div>
        <p className="ig-st-opp-line" data-testid="boss-checks">
          <span className="text-bad">CHECK!</span> {f.checksParried} / {f.checksTotal} parried
        </p>
        {f.wavesLeft > 0 ? <p className="ig-st-opp-line text-muted">{f.wavesLeft === 1 ? "One more army to come" : `${f.wavesLeft} more armies to come`}</p> : null}
        <div className="ig-st-opp-king">
          <span className="ig-st-opp-king-label">King</span>
          <ProgressBar value={f.kingHpShare} label={`${card.shortName}'s king`} color="var(--bad)" segment={8} />
        </div>
      </StageCard>
    );
  }

  const result = card.result;
  const cooling = card.cooldownMs > 0;
  const state = result ? (result.won ? "won" : "lost") : card.canChallenge ? "ready" : "progress";
  return (
    <StageCard tab="Opponent" tone="red" label={`Opponent: ${card.name}`} className="ig-st-opponent" testId="boss-card" data={{ "data-state": state }}>
      <div className="ig-st-opp-top">
        <Portrait card={card} mood={result ? (result.won ? "sad" : "happy") : card.atGate ? "angry" : "idle"} />
        <h3 className="ig-st-opp-name">{card.name}</h3>
      </div>
      {result ? (
        <p className={`ig-st-opp-result ${result.won ? "text-good" : "text-bad"}`} data-testid="boss-result">
          {result.won ? `Won with ${formatClock(result.clockLeftMs)} left!` : "Flag fell."}
        </p>
      ) : (
        <>
          <p className="ig-st-opp-line" data-testid="boss-progress">
            {bossProgressText(card.mates, card.gate)}
          </p>
          <span className="ig-st-opp-bar" data-testid="boss-bar">
            <ProgressBar value={card.progress} label={`Checkmates to ${card.shortName}`} color="var(--info)" segment={8} />
          </span>
          <p className="ig-st-opp-unlock" data-testid="boss-unlock">
            {card.unlockLine}
          </p>
        </>
      )}
      {card.canChallenge ? (
        <button
          type="button"
          className="ig-btn ig-btn-bad ig-st-challenge ig-st-opp-action"
          onClick={onChallenge}
          disabled={paused}
          data-testid="boss-challenge"
          aria-keyshortcuts="C"
        >
          <Icon name="swords" scale={2} />
          <span>CHALLENGE</span>
          <span className="ig-st-key">C</span>
        </button>
      ) : card.atGate && cooling ? (
        <p className="ig-st-opp-action ig-st-cooldown" data-testid="boss-cooldown">
          Again in {seconds(card.cooldownMs)} s
        </p>
      ) : null}
    </StageCard>
  );
});
