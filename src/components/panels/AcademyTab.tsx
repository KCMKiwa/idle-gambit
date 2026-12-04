"use client";

import {
  academyRows,
  formatMultiplier,
  formatNumber,
  formatRate,
  masteryThreshold,
  MILESTONE_FACTOR,
  type AcademyRow,
  type GameAction,
  type GameState,
  type LessonId,
} from "@/lib/game";
import { LESSONS as LESSON_CONTENT } from "@/lib/puzzles";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Switch } from "@/components/ui/Switch";
import { glyph } from "@/components/ui/glyph";

export interface AcademyTabProps {
  state: GameState;
  act: (action: GameAction) => void;
  activeLesson: LessonId;
  onSelectLesson: (id: LessonId) => void;
}

const FIRST_LEVEL = masteryThreshold(1);

function Icon({ id, dim = false }: { id: LessonId; dim?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-line bg-raised font-serif text-2xl leading-none ${
        dim ? "text-muted" : "text-text"
      }`}
    >
      {glyph(LESSON_CONTENT[id].icon)}
    </span>
  );
}

function LockedCard({ row, act }: { row: AcademyRow; act: (action: GameAction) => void }) {
  const { status } = row;
  return (
    <li className="flex items-center gap-3 rounded-[10px] border border-line p-3" aria-label={`${row.name} (locked)`}>
      <div className="flex min-w-0 flex-1 items-center gap-3 opacity-60">
        <Icon id={row.id} dim />
        <div className="min-w-0">
          <h3 className="truncate font-serif text-base text-text">{row.name}</h3>
          <p className="truncate text-xs text-muted">
            {status.unlockable ? LESSON_CONTENT[row.id].summary : status.requirement}
          </p>
        </div>
      </div>
      {status.unlockable ? (
        <Button
          size="sm"
          variant={status.affordable ? "primary" : "secondary"}
          disabled={!status.affordable}
          onClick={() => act({ type: "unlockLesson", lessonId: row.id })}
        >
          Unlock · {formatNumber(status.unlockCost)}
        </Button>
      ) : null}
    </li>
  );
}

function LessonCard({
  row,
  act,
  active,
  onSelectLesson,
}: {
  row: AcademyRow;
  act: (action: GameAction) => void;
  active: boolean;
  onSelectLesson: (id: LessonId) => void;
}) {
  const { mastery, hire, coach } = row;
  const learned = mastery.level >= 1;
  return (
    <li
      className={`rounded-[10px] border p-3 transition-colors duration-150 ease-out ${active ? "border-brass/60" : "border-line"}`}
      aria-label={row.name}
    >
      <div className="flex gap-3">
        <Icon id={row.id} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate font-serif text-base text-text">{row.name}</h3>
            <Button
              size="sm"
              variant={learned ? "ghost" : "primary"}
              aria-pressed={active}
              className={`-my-1 shrink-0 ${learned && active ? "text-brass!" : ""}`}
              onClick={() => onSelectLesson(row.id)}
            >
              {active ? "Training" : "Train"}
            </Button>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-muted">
            <span className="shrink-0">Mastery L{mastery.level}</span>
            <ProgressBar value={mastery.fraction} label={`${row.name} mastery`} className="h-1 flex-1" />
            <span className="shrink-0">
              {formatNumber(mastery.points)} / {formatNumber(mastery.nextAt)}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
            <span>
              <span className="font-semibold text-text">{formatNumber(row.students)}</span> student
              {row.students === 1 ? "" : "s"} · <span className="text-text">{formatRate(row.production)}</span>
              {row.masteryMultiplier > 1 ? ` · mastery ${formatMultiplier(row.masteryMultiplier)}` : ""}
            </span>
            <span>
              {row.nextMilestone !== null
                ? `${formatMultiplier(MILESTONE_FACTOR)} at ${row.nextMilestone}`
                : "All milestones reached"}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {learned ? (
          <>
            <Button
              size="sm"
              disabled={!hire.one.affordable}
              onClick={() => act({ type: "hire", lessonId: row.id, amount: 1 })}
            >
              Hire 1 · {formatNumber(hire.one.cost)}
            </Button>
            <Button
              size="sm"
              disabled={!hire.ten.affordable}
              onClick={() => act({ type: "hire", lessonId: row.id, amount: 10 })}
            >
              ×10 · {formatNumber(hire.ten.cost)}
            </Button>
            <Button
              size="sm"
              disabled={!hire.max.affordable}
              onClick={() => act({ type: "hire", lessonId: row.id, amount: "max" })}
            >
              Max ({formatNumber(hire.max.count)})
            </Button>
          </>
        ) : (
          <p className="text-xs text-muted">Solve {FIRST_LEVEL} exercises by hand before you can teach this lesson.</p>
        )}
      </div>

      {coach.available ? (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
          {coach.owned ? (
            <Switch
              label="Coach"
              checked={coach.enabled}
              onChange={(v) => act({ type: "toggleCoach", lessonId: row.id, enabled: v })}
            />
          ) : (
            <Button
              size="sm"
              disabled={!coach.affordable}
              onClick={() => act({ type: "buyCoach", lessonId: row.id })}
            >
              Hire coach · {formatNumber(coach.cost)}
            </Button>
          )}
          <span className="text-xs text-muted">
            {coach.owned ? (coach.enabled ? "Hires students when affordable" : "Paused") : "Auto-hires students"}
          </span>
        </div>
      ) : null}
    </li>
  );
}

/** One card per lesson: mastery, students, hiring, coach, or the unlock. */
export function AcademyTab({ state, act, activeLesson, onSelectLesson }: AcademyTabProps) {
  const rows = academyRows(state);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) =>
        row.status.unlocked ? (
          <LessonCard
            key={row.id}
            row={row}
            act={act}
            active={row.id === activeLesson}
            onSelectLesson={onSelectLesson}
          />
        ) : (
          <LockedCard key={row.id} row={row} act={act} />
        ),
      )}
    </ul>
  );
}
