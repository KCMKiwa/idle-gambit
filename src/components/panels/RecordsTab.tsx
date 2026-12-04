"use client";

import {
  ACHIEVEMENT_BONUS,
  achievementRows,
  formatDuration,
  formatMultiplier,
  formatNumber,
  multiplierBreakdown,
  totalStars,
  type GameState,
} from "@/lib/game";
import { formatCheckmates } from "@/components/road/format";
import { Icon, type IconName } from "@/components/art";

export interface RecordsTabProps {
  state: GameState;
}

const ACHIEVEMENT_PERCENT = Math.round(ACHIEVEMENT_BONUS * 100);

function Heading({ icon, children }: { icon: IconName; children: string }) {
  return (
    <h2 className="flex items-center gap-2 text-[20px]">
      <Icon name={icon} scale={2} />
      <span className="ig-heading">{children}</span>
    </h2>
  );
}

/** Stats, the multiplier breakdown and the medal wall of achievements. */
export function RecordsTab({ state }: RecordsTabProps) {
  const s = state.stats;
  const stats: [string, string][] = [
    ["Insight earned", formatNumber(s.totalInsight)],
    ["Time played", formatDuration(s.timePlayedMs)],
    ["Solved by hand", formatNumber(s.manualSolves)],
    ["Hinted", formatNumber(s.hintedSolves)],
    ["Engine solves", formatNumber(s.engineSolves)],
    ["Mistakes", formatNumber(s.mistakes)],
    ["Best combo", formatNumber(s.bestCombo)],
    ["Students hired", formatNumber(s.studentsHired)],
    ["Matches won", formatNumber(s.matchesWon)],
    ["Matches lost", formatNumber(s.matchesLost)],
    ["Flawless wins", formatNumber(s.perfectMatches)],
    ["Promotions", formatNumber(s.promotions)],
    ["Checkmates", formatCheckmates(s.checkmates)],
    ["Games played", formatNumber(s.gamesPlayed)],
    ["Games won", formatNumber(s.gamesWon)],
    ["Master Class stars", formatNumber(totalStars(state))],
  ];
  const m = multiplierBreakdown(state);
  const multipliers: [string, string][] = [
    [`Titles (${m.titles.count})`, formatMultiplier(m.titles.factor)],
    [`Crowns earned (${formatNumber(m.crowns.count)})`, formatMultiplier(m.crowns.factor)],
    [`Achievements (${m.achievements.count})`, formatMultiplier(m.achievements.factor)],
    ["All production", formatMultiplier(m.global)],
    ["Simultaneous Exhibition", formatMultiplier(m.simultaneousExhibition)],
    [`Checkmate milestones (${m.mission.count})`, formatMultiplier(m.mission.factor)],
    ["Students in total", formatMultiplier(m.students)],
    ["Sharper Focus", formatMultiplier(m.sharperFocus)],
    ["Grandmaster's Intuition", formatMultiplier(m.intuition)],
    ["Manual rewards (on top of all production)", formatMultiplier(m.manual)],
  ];
  const achievements = achievementRows(state);
  const earned = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="flex flex-col gap-5 pb-1">
      <section aria-label="Stats">
        <Heading icon="hourglass">Stats</Heading>
        <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {stats.map(([label, value]) => (
            <div key={label} className="ig-inset px-2.5 py-1.5">
              <dt className="truncate text-[15px] leading-tight text-muted">{label}</dt>
              <dd className="mt-0.5 text-[20px] leading-tight font-bold text-text tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Multipliers">
        <Heading icon="insight">Multipliers</Heading>
        <dl className="ig-inset mt-2 px-3 py-1">
          {multipliers.map(([label, value], i) => (
            <div
              key={label}
              className={`flex items-center justify-between gap-3 py-1 text-[15px] ${i > 0 ? "border-t-2 border-raised" : ""}`}
            >
              <dt className="text-muted">{label}</dt>
              <dd className="font-bold text-brass tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Achievements">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <Heading icon="trophy">Achievements</Heading>
          <span className="text-[15px] text-muted">
            {earned} / {achievements.length} · +{ACHIEVEMENT_PERCENT} % production each
          </span>
        </div>
        <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {achievements.map(({ def, unlocked }) => (
            <li
              key={def.id}
              data-earned={unlocked}
              className={`ig-card flex items-start gap-3 p-2.5 ${unlocked ? "" : "bg-panel!"}`}
            >
              <span aria-hidden="true" className={`ig-medal ${unlocked ? "" : "ig-medal-locked"}`}>
                <Icon name={unlocked ? "star" : "lock"} scale={2} className={unlocked ? "" : "opacity-70"} />
              </span>
              <div className={`min-w-0 ${unlocked ? "" : "opacity-60"}`}>
                <div className={`text-[17px] leading-tight font-bold ${unlocked ? "text-brass" : "text-muted"}`}>
                  {def.name}
                </div>
                <div className="text-[15px] leading-snug text-muted">{def.description}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
