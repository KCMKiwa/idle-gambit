"use client";

import { LESSON_BY_ID, MATE_LESSON, MISSION_MILESTONE_BONUS, type Endings, type MissionStatus } from "@/lib/game";
import { Icon, PieceSprite } from "@/components/art";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { chapterName, formatCheckmates, formatMateRate, milestoneFraction, percent } from "./format";

export interface MissionPanelProps {
  mission: MissionStatus;
  endings: Endings;
}

function Badge({ done, label, sub }: { done: boolean; label: string; sub: string }) {
  return (
    <div
      data-done={done}
      className={`ig-card flex min-w-0 flex-1 items-center gap-2 p-2 ${done ? "" : "bg-panel!"}`}
    >
      <span aria-hidden="true" className={`ig-medal shrink-0 ${done ? "" : "ig-medal-locked"}`}>
        <Icon name={done ? "trophy" : "lock"} scale={2} className={done ? "" : "opacity-70"} />
      </span>
      <div className="min-w-0">
        <div className={`text-[17px] leading-tight font-bold ${done ? "text-brass" : "text-text"}`}>{label}</div>
        <div className={`text-[15px] leading-tight ${done ? "text-good" : "text-muted"}`}>{done ? "Done" : sub}</div>
      </div>
    </div>
  );
}

/**
 * The academy's mission (SPEC §12.6): the counter, the bar to the next milestone and its bonus, the
 * rate, how checkmates are made, and the two endings with the Chess Legend on top.
 */
export function MissionPanel({ mission, endings }: MissionPanelProps) {
  const rate = formatMateRate(mission.ratePerSecond);
  const mateLesson = LESSON_BY_ID[MATE_LESSON].name;
  return (
    <section aria-label="Mission" className="ig-card bg-panel! p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span aria-hidden="true" className="ig-tile h-[60px] w-[56px] shrink-0">
          <PieceSprite type="k" color="b" scale={3} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold tracking-wider text-muted uppercase">
            The mission: {formatCheckmates(mission.target)} checkmates
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="ig-text-outline text-[34px] leading-none font-bold text-good tabular-nums" data-testid="road-checkmates">
              {formatCheckmates(mission.checkmates)}
            </span>
            <span className="text-[20px] leading-none text-muted tabular-nums">/ {formatCheckmates(mission.target)}</span>
            {rate ? <span className="text-[17px] font-bold text-good tabular-nums">{rate}</span> : null}
          </div>
        </div>
      </div>
      <ProgressBar
        value={milestoneFraction(mission)}
        label="Progress to the next checkmate milestone"
        color="var(--good)"
        className="mt-2 h-4"
        segment={10}
      />
      <p className="mt-1 text-[15px] text-text">
        {mission.nextMilestone !== null
          ? `Next: ${formatCheckmates(mission.nextMilestone)} → student production ${percent(MISSION_MILESTONE_BONUS)}`
          : `Mission complete: your academy delivered ${formatCheckmates(mission.target)} checkmates.`}
      </p>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <h4 className="text-[17px] font-bold text-text">By hand</h4>
          <ul className="mt-1 flex flex-col gap-0.5 text-[15px] leading-snug text-muted">
            <li>· Beat a rival in an exam</li>
            <li>· Solve {mateLesson} exercises</li>
            <li>· Drills of {chapterName("mates")} in the Master Class</li>
            <li>· Win the endgames of {chapterName("endgames")}</li>
            <li>· Win full games by checkmate</li>
          </ul>
        </div>
        <div>
          <h4 className="text-[17px] font-bold text-text">Automatic</h4>
          <ul className="mt-1 flex flex-col gap-0.5 text-[15px] leading-snug text-muted">
            <li>· Students of {mateLesson} deliver checkmates</li>
            <li>· Master Class stars and beaten bots raise the rate</li>
          </ul>
          {!mission.unlocked && mission.requirement ? (
            <p className="mt-1 text-[15px] leading-snug font-semibold text-brass">{mission.requirement}</p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Badge done={endings.champion} label="Club Champion" sub="Beat The Club Champion" />
          <Badge done={endings.mission} label="100,000 checkmates" sub="Complete the mission" />
        </div>
        <p
          data-legend={endings.legend}
          className={`flex items-center justify-center gap-2 text-[17px] font-bold ${endings.legend ? "text-brass" : "text-muted"}`}
        >
          <Icon name="crown" scale={2} className={endings.legend ? "" : "opacity-60 grayscale"} />
          Both → Chess Legend
        </p>
      </div>
    </section>
  );
}
