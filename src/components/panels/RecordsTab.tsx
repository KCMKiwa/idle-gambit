"use client";

import {
  ACHIEVEMENT_BONUS,
  achievementRows,
  formatDuration,
  formatMultiplier,
  formatNumber,
  multiplierBreakdown,
  type GameState,
} from "@/lib/game";

export interface RecordsTabProps {
  state: GameState;
}

const ACHIEVEMENT_PERCENT = Math.round(ACHIEVEMENT_BONUS * 100);

function Heading({ children }: { children: string }) {
  return <h2 className="mb-2 font-serif text-base text-text">{children}</h2>;
}

/** Stats, the multiplier breakdown and achievements. */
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
  ];
  const m = multiplierBreakdown(state);
  const multipliers: [string, string][] = [
    [`Titles (${m.titles.count})`, formatMultiplier(m.titles.factor)],
    [`Crowns earned (${formatNumber(m.crowns.count)})`, formatMultiplier(m.crowns.factor)],
    [`Achievements (${m.achievements.count})`, formatMultiplier(m.achievements.factor)],
    ["All production", formatMultiplier(m.global)],
    ["Simultaneous Exhibition", formatMultiplier(m.simultaneousExhibition)],
    ["Students in total", formatMultiplier(m.students)],
    ["Sharper Focus", formatMultiplier(m.sharperFocus)],
    ["Grandmaster's Intuition", formatMultiplier(m.intuition)],
    ["Manual rewards (on top of all production)", formatMultiplier(m.manual)],
  ];
  const achievements = achievementRows(state);
  const earned = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Stats">
        <Heading>Stats</Heading>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-[8px] border border-line bg-raised px-3 py-2">
              <dt className="truncate text-[11px] tracking-wider text-muted uppercase">{label}</dt>
              <dd className="text-base font-semibold text-text">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Multipliers">
        <Heading>Multipliers</Heading>
        <dl className="divide-y divide-line rounded-[8px] border border-line">
          {multipliers.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3 px-3 py-1.5 text-sm">
              <dt className="text-muted">{label}</dt>
              <dd className="font-semibold text-text">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Achievements">
        <div className="mb-2 flex items-baseline justify-between">
          <Heading>Achievements</Heading>
          <span className="text-sm text-muted">
            {earned} / {achievements.length} · +{ACHIEVEMENT_PERCENT} % production each
          </span>
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {achievements.map(({ def, unlocked }) => (
            <li
              key={def.id}
              data-earned={unlocked}
              className={`rounded-[8px] border px-3 py-2 ${unlocked ? "border-brass/50 bg-raised" : "border-line opacity-50"}`}
            >
              <div className={`text-sm font-semibold ${unlocked ? "text-brass" : "text-muted"}`}>{def.name}</div>
              <div className="text-xs text-muted">{def.description}</div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
