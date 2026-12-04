"use client";

import {
  masteryLevel,
  matchStatus,
  nextGoal,
  rivalLadder,
  type GameState,
  type LessonId,
  type MatchStatus,
  type RivalId,
  type RivalRow,
} from "@/lib/game";
import { LESSONS as LESSON_CONTENT } from "@/lib/puzzles";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { glyph } from "@/components/ui/glyph";

export interface RivalsTabProps {
  state: GameState;
  /** Current time (the last tick), for the cooldown. */
  now: number;
  onPlayMatch: (rivalId: RivalId) => void;
}

function PoolIcons({ state, pool }: { state: GameState; pool: readonly LessonId[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1" aria-label="Lessons in this match">
      {pool.map((id) => {
        const learned = masteryLevel(state, id) >= 1;
        const name = LESSON_CONTENT[id].name;
        const label = learned ? name : `${name} (not learned yet)`;
        return (
          <li
            key={id}
            title={label}
            aria-label={label}
            className={`flex h-6 w-6 items-center justify-center rounded-[6px] border border-line bg-raised font-chess text-base leading-none ${
              learned ? "text-text" : "text-muted opacity-60"
            }`}
          >
            <span aria-hidden="true">{glyph(LESSON_CONTENT[id].icon)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function StatusChip({ row }: { row: RivalRow }) {
  if (row.status === "beaten") return <Chip tone="good">Beaten</Chip>;
  if (row.status === "current") return <Chip tone="brass">Next</Chip>;
  return <Chip>Locked</Chip>;
}

function CurrentAction({
  match,
  steps,
  rivalId,
  onPlayMatch,
}: {
  match: MatchStatus;
  /** Missing requirements, Elo first (from `nextGoal`, so they match the goal banner). */
  steps: string[];
  rivalId: RivalId;
  onPlayMatch: (id: RivalId) => void;
}) {
  if (match.canStart) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => onPlayMatch(rivalId)}>
          Play match
        </Button>
        <span className="text-xs text-muted">{match.timerSeconds} s per exercise</span>
      </div>
    );
  }
  const lines = steps.length > 0 ? steps : [match.message];
  return (
    <ul className="mt-3 flex flex-col gap-1 text-sm text-muted" aria-label="Still needed">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** The rival ladder, rival 1 at the top. */
export function RivalsTab({ state, now, onPlayMatch }: RivalsTabProps) {
  const ladder = rivalLadder(state);
  const match = matchStatus(state, now);
  const steps = nextGoal(state, now).rivalSteps;
  return (
    <ol className="flex flex-col gap-2">
      {ladder.map((row) => {
        const { rival } = row;
        const current = row.status === "current";
        return (
          <li
            key={rival.id}
            aria-label={rival.name}
            className={`rounded-[10px] border p-3 ${current ? "border-brass/60" : "border-line"} ${
              row.status === "upcoming" ? "opacity-70" : ""
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-12 shrink-0 text-right">
                <div className="text-lg leading-6 font-semibold text-text">{rival.elo}</div>
                <div className="text-[11px] tracking-wider text-muted uppercase">Elo</div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 font-serif text-base text-text">{rival.name}</h3>
                  <StatusChip row={row} />
                </div>
                <p className="text-xs text-muted">
                  Title: <span className="text-text">{rival.title}</span> · {rival.questions} exercises,{" "}
                  {rival.allowedMistakes === 1 ? "1 mistake" : `${rival.allowedMistakes} mistakes`} allowed
                </p>
                {row.concedes ? <p className="mt-1 text-xs text-info">Concedes when you reach {rival.elo} Elo</p> : null}
                <PoolIcons state={state} pool={rival.pool} />
                {current ? <CurrentAction match={match} steps={steps} rivalId={rival.id} onPlayMatch={onPlayMatch} /> : null}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
