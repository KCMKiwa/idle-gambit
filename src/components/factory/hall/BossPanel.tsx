"use client";

// The boss panel at the foot of the hall (SPEC §13.4): who waits at the end of the league. On the
// road: the boss (about 96 px), his league, the league's progress bar (start → gate), what beating
// him unlocks and, from 80 % of the league on, his taunts in a speech bubble. At the gate the same
// panel is the challenge card: the pulsing CHALLENGE button (or the rematch countdown), the strikes
// in stock (green when enough, red when short), hits and fuse, and a hint while the stock is short.
// With 5–8 boards it collapses to a strip; in the Hall of Fame it shows the beaten Champion and
// "Start season N" (SPEC §14.5; the root asks for confirmation).
// The first-minutes coach rings it on its last step (`data-factory-tutorial="gate"`).
import { memo } from "react";
import { bossCard, bossTauntsActive, formatMultiplier, gateStatus, leagueInfo, seasonView, type BossCard, type BossId, type FactoryState } from "@/lib/factory";
import { Character, Icon, type Mood } from "@/components/art";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatSeconds, formatWhole, tauntAt, unlockList } from "../view";

export interface BossPanelProps {
  state: FactoryState;
  /** 5–8 boards: one strip of about 56 px instead of the full panel. */
  compact: boolean;
  onChallenge: () => void;
  /** Hall of Fame: "Start season N" (opens the confirm dialog). Without it there is no button. */
  onStartSeason?: () => void;
}

function SeasonButton({ state, compact, onStartSeason }: { state: FactoryState; compact: boolean; onStartSeason: () => void }) {
  const season = seasonView(state);
  return (
    <span className="shrink-0" title={season.canStart ? `Start over with workshops and prize money ${formatMultiplier(season.nextMultiplier)} all season` : "Not during a fight"}>
      <button
        type="button"
        className={`ig-btn ${compact ? "ig-btn-sm" : ""} ig-btn-crown`}
        disabled={!season.canStart}
        onClick={onStartSeason}
        data-testid="start-season"
      >
        <Icon name="crown" scale={compact ? 1 : 2} />
        Start season {season.nextSeason}
      </button>
    </span>
  );
}

export const SHORT_STOCK_HINT = "Keep producing: the boards are closed, your pieces pile up for the fight.";
export const HALL_OF_FAME_LINE = "Hall of Fame: no more gates";

type Mode = "road" | "gate" | "fame";

interface PanelView {
  mode: Mode;
  boss: BossId;
  mood: Mood;
  name: string;
  shortName: string;
  leagueName: string;
  mates: number;
  gate: number | null;
  progress: number;
  unlocks: string | null;
  taunt: string | null;
  card: BossCard | null;
}

function panelView(state: FactoryState): PanelView {
  const info = leagueInfo(state);
  const gate = gateStatus(state);
  const card = bossCard(state);
  if (info.hallOfFame || !info.bossId) {
    return {
      mode: "fame",
      boss: "champion",
      mood: "sad",
      name: "The Champion",
      shortName: "The Champion",
      leagueName: info.name,
      mates: state.mates,
      gate: null,
      progress: 1,
      unlocks: null,
      taunt: null,
      card: null,
    };
  }
  const mode: Mode = info.atGate && card ? "gate" : "road";
  const taunt = mode === "road" && bossTauntsActive(state) ? tauntAt(info.bossId, state.lastSeen) : null;
  return {
    mode,
    boss: info.bossId,
    mood: mode === "gate" || taunt ? "angry" : "idle",
    name: info.bossName ?? "",
    shortName: gate.bossShortName ?? info.bossName ?? "",
    leagueName: info.name,
    mates: state.mates,
    gate: info.gate,
    progress: info.progress,
    unlocks: info.unlocks,
    taunt,
    card,
  };
}

function ChallengeButton({ card, shortName, compact, onChallenge }: { card: BossCard; shortName: string; compact: boolean; onChallenge: () => void }) {
  const cooling = card.cooldownMs > 0;
  // It pulses once the strikes are in stock: short of them, the fight is all but lost.
  const ready = !cooling && card.strikesInStock >= card.strikesNeeded;
  return (
    <button
      type="button"
      className={`ig-btn ${compact ? "" : "ig-btn-lg"} ig-btn-bad ig-fx3-challenge ${ready ? "ig-fx3-pulse" : ""}`}
      disabled={!card.canChallenge}
      title={
        cooling
          ? `${shortName} is catching breath: rematch in ${Math.ceil(card.cooldownMs / 1000)} s`
          : ready
            ? `Start the fight against ${shortName}`
            : `Start the fight against ${shortName} (only ${card.strikesInStock} of ${card.strikesNeeded} strikes in stock)`
      }
      onClick={onChallenge}
    >
      <Icon name="swords" scale={2} />
      {cooling ? `Rematch in ${Math.ceil(card.cooldownMs / 1000)} s` : `CHALLENGE ${shortName.toUpperCase()}`}
    </button>
  );
}

function Strikes({ card, compact }: { card: BossCard; compact: boolean }) {
  const enough = card.strikesInStock >= card.strikesNeeded;
  return (
    <span className={`font-bold whitespace-nowrap ${enough ? "text-good" : "text-bad"}`} data-testid="strikes-in-stock" data-enough={enough}>
      {formatWhole(card.strikesInStock)} / {card.strikesNeeded} {compact ? "strikes" : "strikes in stock"}
    </span>
  );
}

function LeagueBar({ view }: { view: PanelView }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[15px] leading-none whitespace-nowrap text-muted" data-testid="boss-progress-label">
        <span className="font-bold text-text">{formatWhole(view.mates)}</span> / {formatWhole(view.gate ?? 0)} checkmates
      </span>
      <ProgressBar value={view.progress} label={`${view.leagueName}: progress to the gate`} className="h-3.5" color="var(--brass)" segment={8} />
    </div>
  );
}

export const BossPanel = memo(function BossPanel({ state, compact, onChallenge, onStartSeason }: BossPanelProps) {
  const view = panelView(state);
  const { mode, card } = view;
  const short = card ? card.strikesInStock < card.strikesNeeded && card.cooldownMs === 0 : false;
  const label = mode === "fame" ? HALL_OF_FAME_LINE : mode === "gate" ? `${view.name} blocks the way` : `Next boss: ${view.name}`;

  const face = (
    <span className={`ig-tile ig-fx3-boss-face ${compact ? "ig-fx3-boss-face-sm" : ""} ${mode === "fame" ? "ig-grey" : ""}`}>
      <Character character={view.boss} mood={view.mood} scale={compact ? 2 : 4} />
    </span>
  );

  if (compact) {
    return (
      <section
        className="ig-panel ig-fx3-boss ig-fx3-boss-strip"
        aria-label={label}
        data-testid="boss-panel"
        data-variant="strip"
        data-mode={mode}
        data-factory-tutorial="gate"
      >
        {face}
        {mode === "gate" && card ? (
          <>
            <ChallengeButton card={card} shortName={view.shortName} compact onChallenge={onChallenge} />
            <span className="flex min-w-0 flex-col gap-0.5 text-[15px] leading-none">
              <Strikes card={card} compact />
              <span className="whitespace-nowrap text-muted">
                {card.hits} hits · {formatSeconds(card.fuseMs)}
              </span>
            </span>
          </>
        ) : mode === "fame" ? (
          <>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[15px] leading-tight">
              <span className="truncate font-bold text-text">{view.name}, beaten</span>
              <span className="truncate text-brass">{HALL_OF_FAME_LINE}</span>
            </span>
            {onStartSeason ? <SeasonButton state={state} compact onStartSeason={onStartSeason} /> : null}
          </>
        ) : (
          <>
            <span className="flex w-[160px] shrink-0 flex-col gap-0.5 text-[15px] leading-tight">
              <span className="truncate font-bold text-text">{view.name}</span>
              <span className="truncate text-muted">{view.leagueName}</span>
            </span>
            <div className="min-w-0 flex-1">
              <LeagueBar view={view} />
            </div>
          </>
        )}
      </section>
    );
  }

  return (
    <section
      className="ig-panel ig-fx3-boss"
      aria-label={label}
      data-testid="boss-panel"
      data-variant="full"
      data-mode={mode}
      data-factory-tutorial="gate"
    >
      {face}
      {mode === "gate" && card ? (
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
          <div className="flex items-center">
            <ChallengeButton card={card} shortName={view.shortName} compact={false} onChallenge={onChallenge} />
          </div>
          <p className="text-[15px] leading-tight text-muted">
            <Strikes card={card} compact={false} /> · {card.hits} hits · {formatSeconds(card.fuseMs)} fuse
          </p>
          {short ? (
            <p className="text-[15px] leading-tight text-brass" data-testid="boss-hint">
              {SHORT_STOCK_HINT}
            </p>
          ) : null}
        </div>
      ) : mode === "fame" ? (
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
          <span className="text-[17px] leading-tight font-bold text-text">{view.name}</span>
          <span className="text-[15px] leading-tight text-muted">Beaten. The million is yours.</span>
          <span className="flex items-center gap-1.5 text-[17px] leading-tight font-bold text-brass">
            <Icon name="trophy" scale={2} />
            {HALL_OF_FAME_LINE}
          </span>
          {onStartSeason ? (
            <span className="flex">
              <SeasonButton state={state} compact={false} onStartSeason={onStartSeason} />
            </span>
          ) : null}
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
          <div className="flex min-h-10 items-start gap-3">
            <span className="flex shrink-0 flex-col gap-0.5">
              <span className="text-[17px] leading-tight font-bold text-text">{view.name}</span>
              <span className="text-[15px] leading-tight text-muted">Boss of the {view.leagueName}</span>
            </span>
            {view.taunt ? (
              <span key={view.taunt} className="ig-fx3-say ig-pop" role="status" data-testid="boss-say">
                {view.taunt}
              </span>
            ) : null}
          </div>
          <LeagueBar view={view} />
          {view.boss === "champion" ? (
            <p className="text-[15px] leading-tight text-brass" data-testid="boss-unlocks">
              Beat {view.shortName} and the million is yours.
            </p>
          ) : view.unlocks ? (
            <p className="text-[15px] leading-tight text-brass" data-testid="boss-unlocks">
              Beat {view.shortName} to unlock: <span className="font-bold">{unlockList(view.unlocks)}</span>
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
});
