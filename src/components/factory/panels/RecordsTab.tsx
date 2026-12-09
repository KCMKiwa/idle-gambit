"use client";

// The Records panel (SPEC §13.4, §15.9; shown in the Records dialog of the Trophies chip): the league ladder (crest, boss, checkmate range, what beating
// the boss unlocks; done / current / locked), the seasons (version 3.1: once in the Hall of Fame or
// after a finished season), the statistics, the achievements and the Trophies earned and spent.
import {
  HALL_OF_FAME,
  HALL_OF_FAME_NAME,
  formatDuration,
  formatMultiplier,
  recordsView,
  seasonView,
  trophyView,
  type FactoryState,
} from "@/lib/factory";
import { FACTORY_PALETTE, Icon, Sprite, leagueCrest } from "@/components/art";
import { formatAmount, formatWhole } from "../view";

export interface RecordsTabProps {
  state: FactoryState;
}

/** Trophies earned (achievements and finished seasons) and spent on Mastery nodes. */
export function trophyLedger(state: FactoryState): { earned: number; spent: number } {
  const t = trophyView(state);
  return { earned: t.earned, spent: t.spent };
}

function Seasons({ state }: { state: FactoryState }) {
  const s = seasonView(state);
  return (
    <>
      <h2 className="ig-heading mt-2 text-[24px] leading-none text-text">Seasons</h2>
      <div className="ig-inset flex flex-col gap-0.5 px-2 py-1.5 text-[20px] leading-tight" data-testid="records-seasons">
        <p className="flex justify-between gap-2" data-testid="season-current">
          <span className="text-crown">
            Season {s.season} · {formatMultiplier(s.multiplier)}
          </span>
          <span className="text-muted">{formatDuration(s.currentTimeMs)} so far</span>
        </p>
        {s.records.length > 0 ? (
          <ol className="flex flex-col gap-0.5" aria-label="Finished seasons">
            {s.records.map((rec) => (
              <li key={rec.season} className="flex justify-between gap-2" data-best={rec.best || undefined}>
                <span className="text-muted">Season {rec.season}</span>
                <span className={`${rec.best ? "text-good" : "text-text"}`}>
                  {formatDuration(rec.timeMs)}
                  {rec.best ? " · best" : ""}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted">No season finished yet.</p>
        )}
      </div>
    </>
  );
}

export function RecordsTab({ state }: RecordsTabProps) {
  const r = recordsView(state);
  const ledger = trophyLedger(state);
  const showSeasons = state.league >= HALL_OF_FAME || seasonView(state).seasonsFinished > 0;
  const stats: [string, string][] = [
    ["Time played", formatDuration(r.timePlayedMs)],
    ["Checkmates", formatWhole(r.mates)],
    ["Gold earned", formatAmount(r.goldEarned)],
    ["Hits", formatWhole(r.hits)],
    ["Captures", formatWhole(r.captures)],
    ["Captured by your hand", formatWhole(r.handCaptures)],
    ["Captured by your army", formatWhole(r.armyCaptures)],
    ["Hand's share of the damage", `${Math.round(r.handShare * 100)} %`],
    ["Games won", formatWhole(r.games)],
    ["Coach games won", formatWhole(r.coachGames)],
    ["White pieces", String(r.armySize)],
    ["Boards at once", String(r.simul)],
    ["Coaches", String(r.coaches)],
    ["Bosses beaten", String(r.bossesWon)],
    ["Boss fights lost", String(r.bossesLost)],
    ["Checks parried", `${r.checksBlocked} of ${r.checksBlocked + r.checksMissed}`],
    ["Brilliant hits", formatWhole(r.brilliants)],
    ["Immortal checkmates", formatWhole(r.immortals)],
    ["Brilliancies solved", String(r.brilliancySolved)],
    ["Golden Knights caught", String(r.goldenKnights)],
    ["Blunders punished", String(r.blunders)],
    ["Best sweep", formatWhole(r.bestSweep)],
  ];
  return (
    <div className="flex flex-col gap-2">
      <h2 className="ig-heading text-[24px] leading-none text-text">League ladder</h2>
      <ol className="flex flex-col gap-1.5" aria-label="League ladder">
        {r.ladder.map((l) => {
          const status = l.beaten ? "done" : l.current ? "current" : "locked";
          return (
            <li
              key={l.index}
              className={`ig-card flex items-center gap-2 p-1.5 ${l.current ? "ig-card-active" : ""} ${status === "locked" ? "opacity-70" : ""}`}
              data-status={status}
            >
              <span className={`ig-tile h-10 w-10 ${status === "locked" ? "ig-grey" : ""}`}>
                <Sprite sprite={leagueCrest(l.index)} palette={FACTORY_PALETTE} scale={2} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[20px] leading-tight text-text">{l.name}</span>
                <span className="text-[20px] leading-tight text-muted" data-testid="ladder-range">
                  {formatWhole(l.start)}–{formatWhole(l.gate)} checkmates
                </span>
                <span className="text-[20px] leading-tight text-muted">Boss: {l.bossName}</span>
                <span className="text-[20px] leading-tight text-good">Unlocks: {l.unlocks}</span>
              </div>
              <span className="w-5 shrink-0" aria-label={status === "done" ? "Beaten" : status === "current" ? "Current league" : "Locked"}>
                {status === "done" ? <Icon name="check" scale={2} /> : status === "locked" ? <Icon name="lock" scale={2} /> : <Icon name="swords" scale={2} />}
              </span>
            </li>
          );
        })}
        {state.league >= 8 ? (
          <li className="ig-card ig-card-active p-2 text-[20px] text-crown" data-status="current">
            {HALL_OF_FAME_NAME}: no gates, the counter runs on.
          </li>
        ) : null}
      </ol>

      {showSeasons ? <Seasons state={state} /> : null}

      <h2 className="ig-heading mt-2 text-[24px] leading-none text-text">Statistics</h2>
      <dl className="ig-inset grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 px-2 py-1.5 text-[20px] leading-tight" aria-label="Statistics">
        {stats.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right text-text">{v}</dd>
          </div>
        ))}
      </dl>

      <h2 className="ig-heading mt-2 text-[24px] leading-none text-text">
        Achievements {r.achievementsEarned} / {r.achievements.length}
      </h2>
      {ledger.earned > 0 ? (
        <p className="flex items-center gap-1.5 text-[20px] leading-tight text-muted" data-testid="records-trophies">
          <Icon name="trophy" scale={1} />
          Trophies: {formatWhole(ledger.earned)} earned · {formatWhole(ledger.spent)} spent
        </p>
      ) : null}
      <ul className="flex flex-col gap-1" aria-label="Achievements">
        {r.achievements.map((a) => (
          <li key={a.id} className={`flex items-start gap-2 px-1 py-0.5 ${a.earned ? "" : "opacity-60"}`} data-earned={a.earned || undefined}>
            <Icon name={a.earned ? "trophy" : "lock"} scale={2} className={`mt-0.5 shrink-0 ${a.earned ? "" : "ig-grey"}`} />
            <span className="flex min-w-0 flex-col">
              <span className={`text-[20px] leading-tight ${a.earned ? "text-good" : "text-text"}`}>{a.name}</span>
              <span className="text-[20px] leading-tight text-muted">{a.description}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
