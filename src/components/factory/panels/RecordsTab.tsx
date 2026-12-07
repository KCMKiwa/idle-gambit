"use client";

// The Records tab (SPEC §13.4): the league ladder (crest, boss, checkmate range, what beating
// the boss unlocks; done / current / locked), the statistics and the achievements.
import { HALL_OF_FAME_NAME, formatDuration, formatNumber, recordsView, type FactoryState } from "@/lib/factory";
import { FACTORY_PALETTE, Icon, Sprite, leagueCrest } from "@/components/art";
import { formatWhole } from "../view";

export interface RecordsTabProps {
  state: FactoryState;
}

export function RecordsTab({ state }: RecordsTabProps) {
  const r = recordsView(state);
  const stats: [string, string][] = [
    ["Time played", formatDuration(r.timePlayedMs)],
    ["Checkmates", formatWhole(r.mates)],
    ["Gold earned", formatNumber(r.goldEarned)],
    ["Clicks at the bench", formatWhole(r.clicks)],
    ["Pieces made", formatWhole(r.piecesMade)],
    ["Attacks", formatWhole(r.attacks)],
    ["Workshops", formatWhole(r.workshops)],
    ["Boards", String(r.boards)],
    ["Coaches", String(r.coaches)],
    ["Bosses beaten", String(r.bossesWon)],
    ["Boss fights lost", String(r.bossesLost)],
    ["Checks blocked", `${r.checksBlocked} of ${r.checksBlocked + r.checksMissed}`],
    ["Brilliancies solved", String(r.brilliancySolved)],
    ["Golden Knights caught", String(r.goldenKnights)],
  ];
  return (
    <div className="flex flex-col gap-2">
      <h2 className="ig-heading text-[20px] leading-none">League ladder</h2>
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
                <span className="text-[15px] leading-tight font-bold text-text">{l.name}</span>
                <span className="text-[15px] leading-tight text-muted" data-testid="ladder-range">
                  {formatWhole(l.start)}–{formatWhole(l.gate)} checkmates
                </span>
                <span className="text-[15px] leading-tight text-muted">Boss: {l.bossName}</span>
                <span className="text-[15px] leading-tight text-brass">Unlocks: {l.unlocks}</span>
              </div>
              <span className="w-5 shrink-0" aria-label={status === "done" ? "Beaten" : status === "current" ? "Current league" : "Locked"}>
                {status === "done" ? <Icon name="check" scale={2} /> : status === "locked" ? <Icon name="lock" scale={2} /> : <Icon name="swords" scale={2} />}
              </span>
            </li>
          );
        })}
        {state.league >= 8 ? (
          <li className="ig-card ig-card-active p-2 text-[15px] font-bold text-brass" data-status="current">
            {HALL_OF_FAME_NAME}: no gates, the counter runs on.
          </li>
        ) : null}
      </ol>

      <h2 className="ig-heading mt-1 text-[20px] leading-none">Statistics</h2>
      <dl className="ig-inset grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 px-2 py-1.5 text-[15px] leading-tight" aria-label="Statistics">
        {stats.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-bold text-text">{v}</dd>
          </div>
        ))}
      </dl>

      <h2 className="ig-heading mt-1 text-[20px] leading-none">
        Achievements {r.achievementsEarned} / {r.achievements.length}
      </h2>
      <ul className="flex flex-col gap-1" aria-label="Achievements">
        {r.achievements.map((a) => (
          <li key={a.id} className={`flex items-start gap-2 px-1 py-0.5 ${a.earned ? "" : "opacity-60"}`} data-earned={a.earned || undefined}>
            <Icon name={a.earned ? "trophy" : "lock"} scale={2} className={`mt-0.5 shrink-0 ${a.earned ? "" : "ig-grey"}`} />
            <span className="flex min-w-0 flex-col">
              <span className={`text-[15px] leading-tight font-bold ${a.earned ? "text-brass" : "text-text"}`}>{a.name}</span>
              <span className="text-[15px] leading-tight text-muted">{a.description}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
