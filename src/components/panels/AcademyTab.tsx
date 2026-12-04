"use client";

import type { CSSProperties } from "react";
import {
  academyRows,
  coachPlan,
  formatDuration,
  formatMultiplier,
  formatNumber,
  formatRate,
  hasManager,
  lessonDef,
  masteryThreshold,
  MILESTONE_FACTOR,
  totalProduction,
  totalStudents,
  type AcademyRow,
  type GameAction,
  type GameState,
  type LessonId,
} from "@/lib/game";
import { LESSONS as LESSON_CONTENT } from "@/lib/puzzles";
import { Character, Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { BuyButton } from "@/components/ui/BuyButton";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Switch } from "@/components/ui/Switch";
import { lessonPiece } from "@/components/ui/lessonPiece";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";

export interface AcademyTabProps {
  state: GameState;
  act: (action: GameAction) => void;
  activeLesson: LessonId;
  onSelectLesson: (id: LessonId) => void;
}

const FIRST_LEVEL = masteryThreshold(1);

/** At most this many students are drawn at a desk; the rest show as "×N". */
export const MAX_DRAWN_STUDENTS = 5;

/**
 * Pace of the desk animation, 0 (nobody works) to 4, from the lesson's production and the student
 * milestones it has reached: more milestones, faster hops. A view mapping, not game maths.
 */
export function workTier(row: Pick<AcademyRow, "production" | "milestoneMultiplier">): 0 | 1 | 2 | 3 | 4 {
  if (!(row.production > 0)) return 0;
  const reached = Math.round(Math.log(Math.max(1, row.milestoneMultiplier)) / Math.log(MILESTONE_FACTOR));
  if (reached <= 0) return 1;
  if (reached === 1) return 2;
  if (reached <= 3) return 3;
  return 4;
}

function LessonTile({ id, dim = false }: { id: LessonId; dim?: boolean }) {
  return (
    <span aria-hidden="true" className="ig-tile h-12 w-12">
      <PieceSprite type={lessonPiece(id)} color="w" scale={2} className={dim ? "opacity-50 grayscale" : ""} />
    </span>
  );
}

/** The wooden desk: students hop and toss coins at the lesson's pace; the coach stands at the end. */
function Desk({ row }: { row: AcademyRow }) {
  const tier = workTier(row);
  const drawn = Math.min(MAX_DRAWN_STUDENTS, row.students);
  const coach = row.coach.owned;
  return (
    <div className={`ig-desk mt-2 ${tier > 0 ? `ig-work-${tier}` : ""}`} data-work={tier} aria-hidden="true">
      <div className="absolute inset-x-2 bottom-1 flex items-end gap-1">
        {Array.from({ length: drawn }, (_, i) => (
          <span key={i} className="ig-student" style={{ "--i": i } as CSSProperties}>
            <Character character="student" mood={tier > 0 ? "happy" : "idle"} scale={2} blinkDelay={-i * 0.7} />
            <Icon name="coin" scale={1} className="ig-coin" />
          </span>
        ))}
      </div>
      <div className="ig-desk-top" />
      {drawn === 0 ? (
        <span className="absolute inset-x-3 top-3 text-[15px] text-muted">Empty desk: hire your first student</span>
      ) : null}
      {coach ? (
        <span className="absolute right-2 bottom-1">
          <Character
            character="coach"
            mood={row.coach.enabled ? "happy" : "idle"}
            scale={2}
            className={row.coach.enabled ? "" : "opacity-60"}
          />
        </span>
      ) : null}
    </div>
  );
}

function LockedCard({ row, act }: { row: AcademyRow; act: (action: GameAction) => void }) {
  const { status } = row;
  return (
    <li className="ig-card flex items-center gap-3 bg-panel! p-2.5" aria-label={`${row.name} (locked)`}>
      <div className="relative">
        <LessonTile id={row.id} dim />
        <span className="absolute -right-2 -bottom-2">
          <Icon name="lock" scale={2} />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-[17px] font-semibold text-muted">{row.name}</h3>
        <p className="truncate text-[15px] text-muted">
          {status.unlockable ? LESSON_CONTENT[row.id].summary : status.requirement}
        </p>
      </div>
      {status.unlockable ? (
        <BuyButton
          size="sm"
          label="Unlock"
          data-tutorial={row.id === "rook" ? TUTORIAL_ANCHOR.unlockRook : undefined}
          cost={status.unlockCost}
          affordable={status.affordable}
          onBuy={() => act({ type: "unlockLesson", lessonId: row.id })}
          className="shrink-0"
        />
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
    <li className={`ig-card p-2.5 ${active ? "ig-card-active" : ""}`} aria-label={row.name}>
      <div className="flex items-center gap-3">
        <LessonTile id={row.id} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-[17px] font-bold text-text">{row.name}</h3>
            <Button
              size="sm"
              variant={active ? "good" : learned ? "secondary" : "primary"}
              aria-pressed={active}
              className="shrink-0"
              onClick={() => onSelectLesson(row.id)}
            >
              {active ? "Training" : "Train"}
            </Button>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[15px] text-muted">
            <span className="shrink-0 font-semibold text-brass">Lv {mastery.level}</span>
            <ProgressBar value={mastery.fraction} label={`${row.name} mastery`} className="h-3.5 flex-1" segment={8} />
            <span className="shrink-0 tabular-nums">
              {formatNumber(mastery.points)} / {formatNumber(mastery.nextAt)}
            </span>
          </div>
        </div>
      </div>

      {learned ? (
        <>
          <Desk row={row} />
          <div className="mt-2 flex items-center justify-between gap-2 text-[15px] text-muted">
            <span className="flex items-center gap-1.5">
              <Icon name="student" scale={2} />
              <span className="font-bold text-text tabular-nums">×{formatNumber(row.students)}</span>
              <span className="font-semibold text-brass">{formatRate(row.production)}</span>
              {row.masteryMultiplier > 1 ? <span>· mastery {formatMultiplier(row.masteryMultiplier)}</span> : null}
            </span>
            <span className="shrink-0">
              {row.nextMilestone !== null
                ? `${formatMultiplier(MILESTONE_FACTOR)} at ${row.nextMilestone}`
                : "All milestones"}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <BuyButton
              size="sm"
              label="Hire 1"
              data-tutorial={row.id === "pawn" ? TUTORIAL_ANCHOR.hirePawn : undefined}
              cost={hire.one.cost}
              affordable={hire.one.affordable}
              onBuy={() => act({ type: "hire", lessonId: row.id, amount: 1 })}
            />
            <BuyButton
              size="sm"
              label="×10"
              cost={hire.ten.cost}
              affordable={hire.ten.affordable}
              onBuy={() => act({ type: "hire", lessonId: row.id, amount: 10 })}
            />
            <BuyButton
              size="sm"
              label={`Max (${formatNumber(hire.max.count)})`}
              cost={null}
              affordable={hire.max.affordable}
              onBuy={() => act({ type: "hire", lessonId: row.id, amount: "max" })}
            />
          </div>
        </>
      ) : (
        <p className="ig-inset mt-2 px-3 py-2 text-[15px] text-muted">
          Solve {FIRST_LEVEL} exercises by hand before you can teach this lesson.
        </p>
      )}

      {coach.available ? (
        <div className="mt-2 flex items-center justify-between gap-2 border-t-[3px] border-ink/60 pt-2">
          {coach.owned ? (
            <Switch
              label="Coach"
              checked={coach.enabled}
              onChange={(v) => act({ type: "toggleCoach", lessonId: row.id, enabled: v })}
            />
          ) : (
            <BuyButton
              size="sm"
              label="Hire coach"
              cost={coach.cost}
              affordable={coach.affordable}
              onBuy={() => act({ type: "buyCoach", lessonId: row.id })}
            />
          )}
          <span className="text-right text-[15px] text-muted">
            {coach.owned ? (coach.enabled ? "Hires students when affordable" : "Paused") : "Auto-hires students"}
          </span>
        </div>
      ) : null}
    </li>
  );
}

/** Header: the whole academy at a glance, with the Academy Manager once hired. */
function Summary({ state }: { state: GameState }) {
  const manager = hasManager(state);
  return (
    <div className="ig-panel-wood mb-3 flex items-center gap-3 rounded-[6px] border-[3px] border-ink px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="ig-text-outline text-[17px] font-bold text-text">Your academy</div>
        <div className="flex flex-wrap items-center gap-x-3 text-[15px] font-semibold text-text">
          <span className="flex items-center gap-1">
            <Icon name="student" scale={2} />
            {formatNumber(totalStudents(state))} students
          </span>
          <span className="flex items-center gap-1">
            <Icon name="insight" scale={2} />
            {formatRate(totalProduction(state))}
          </span>
        </div>
      </div>
      {manager ? (
        <div className="flex shrink-0 items-center gap-2" title="Academy Manager: buys upgrades and unlocks for you">
          <span className="text-right text-[15px] leading-tight font-semibold text-text">
            Manager
            <br />
            at work
          </span>
          <Character character="manager" mood="happy" scale={2} label="Academy Manager" />
        </div>
      ) : null}
    </div>
  );
}

/**
 * What the coaches, buying as one Head Coach (SPEC §12.2), do next: save for the student with the
 * best payback, or hire it. Shown once a coach is owned and switched on.
 */
function HeadCoachLine({ state }: { state: GameState }) {
  const working = Object.values(state.lessons).some((l) => l.coach && l.coachEnabled);
  const plan = working ? coachPlan(state) : null;
  if (!plan) return null;
  const name = lessonDef(plan.lessonId).name;
  let text: string;
  if (plan.missing > 0) {
    const eta = plan.etaSeconds !== null ? ` · ${formatDuration(Math.ceil(plan.etaSeconds) * 1000)}` : "";
    text = `saving for ${name} student (${formatNumber(plan.cost - plan.missing)} of ${formatNumber(plan.cost)}${eta})`;
  } else {
    text = `hiring ${name} students`;
  }
  return (
    <p className="ig-inset mb-3 flex items-center gap-2 px-2 py-1 text-[15px] leading-snug text-text" data-testid="head-coach">
      <Character character="coach" mood={plan.missing > 0 ? "idle" : "happy"} scale={1} className="shrink-0" />
      <span className="min-w-0">
        <span className="font-bold text-brass">Head Coach:</span> {text}
      </span>
    </p>
  );
}

/** One card per lesson: mastery, the desk with its students, hiring, coach, or the unlock. */
export function AcademyTab({ state, act, activeLesson, onSelectLesson }: AcademyTabProps) {
  const rows = academyRows(state);
  return (
    <div>
      <Summary state={state} />
      <HeadCoachLine state={state} />
      <ul className="flex flex-col gap-3 pb-1">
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
    </div>
  );
}
