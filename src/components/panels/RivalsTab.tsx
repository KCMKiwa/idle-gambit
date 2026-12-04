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
import { Character, Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { lessonPiece } from "@/components/ui/lessonPiece";

export interface RivalsTabProps {
  state: GameState;
  /** Current time (the last tick), for the cooldown. */
  now: number;
  onPlayMatch: (rivalId: RivalId) => void;
}

function PoolIcons({ state, pool }: { state: GameState; pool: readonly LessonId[] }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Lessons in this match">
      {pool.map((id) => {
        const learned = masteryLevel(state, id) >= 1;
        const name = LESSON_CONTENT[id].name;
        const label = learned ? name : `${name} (not learned yet)`;
        return (
          <li key={id} title={label} aria-label={label} className="ig-tile h-7 w-7 border-2!">
            <PieceSprite type={lessonPiece(id)} color="w" scale={1} className={learned ? "" : "opacity-40 grayscale"} />
          </li>
        );
      })}
    </ul>
  );
}

function StatusChip({ row }: { row: RivalRow }) {
  if (row.status === "beaten") return <Chip tone="good" icon={<Icon name="check" scale={1} />}>Beaten</Chip>;
  if (row.status === "current") return <Chip tone="bad" icon={<Icon name="flame" scale={1} />}>Next</Chip>;
  return <Chip icon={<Icon name="lock" scale={1} />}>Locked</Chip>;
}

/** The rival as a portrait: beaten = sad and grey with a trophy, next = angry, locked = a silhouette. */
function Portrait({ row }: { row: RivalRow }) {
  const { rival, status } = row;
  const current = status === "current";
  return (
    <div
      aria-hidden="true"
      className={`ig-tile relative z-[1] ${current ? "h-[100px] w-[88px] bg-bad-dark!" : "h-[72px] w-[64px]"}`}
    >
      <Character
        character={rival.id}
        mood={status === "beaten" ? "sad" : current ? "angry" : "idle"}
        scale={current ? 3 : 2}
        blink={status !== "upcoming"}
        className={status === "beaten" ? "ig-grey" : status === "upcoming" ? "ig-silhouette" : ""}
      />
      {status === "beaten" ? (
        <span className="absolute -right-3 -bottom-3">
          <Icon name="trophy" scale={2} />
        </span>
      ) : status === "upcoming" ? (
        <span className="absolute -right-3 -bottom-3">
          <Icon name="lock" scale={2} />
        </span>
      ) : null}
    </div>
  );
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
        <Button variant="danger" size="lg" onClick={() => onPlayMatch(rivalId)}>
          <Icon name="flame" scale={2} />
          Play match
        </Button>
        <span className="flex items-center gap-1 text-[15px] text-muted">
          <Icon name="hourglass" scale={1} />
          {match.timerSeconds} s per exercise
        </span>
      </div>
    );
  }
  const lines = steps.length > 0 ? steps : [match.message];
  return (
    <ul className="ig-inset mt-2 flex flex-col gap-1 px-3 py-2 text-[15px] text-muted" aria-label="Still needed">
      {lines.map((line) => (
        <li key={line} className="flex items-start gap-2">
          <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 bg-brass" />
          {line}
        </li>
      ))}
    </ul>
  );
}

/** The rival ladder, rival 1 at the top: portraits on a wooden rail. */
export function RivalsTab({ state, now, onPlayMatch }: RivalsTabProps) {
  const ladder = rivalLadder(state);
  const match = matchStatus(state, now);
  const steps = nextGoal(state, now).rivalSteps;
  return (
    <ol className="relative flex flex-col gap-3 pb-1">
      <span
        aria-hidden="true"
        className="absolute top-4 bottom-4 left-[51px] w-3 border-x-[3px] border-ink bg-wood"
      />
      {ladder.map((row) => {
        const { rival } = row;
        const current = row.status === "current";
        const upcoming = row.status === "upcoming";
        return (
          <li
            key={rival.id}
            aria-label={rival.name}
            className={`ig-card flex items-start gap-3 p-2.5 ${current ? "ig-card-active" : ""} ${upcoming ? "bg-panel!" : ""}`}
          >
            <div className="flex w-[88px] shrink-0 justify-center">
              <Portrait row={row} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className={`min-w-0 text-[17px] leading-tight font-bold ${upcoming ? "text-muted" : "text-text"}`}>
                  {rival.name}
                </h3>
                <StatusChip row={row} />
              </div>
              <p className="mt-0.5 text-[15px] leading-snug text-muted">
                <span className="font-bold text-brass">{rival.elo} Elo</span> · Title:{" "}
                <span className="text-text">{rival.title}</span>
              </p>
              <p className="text-[15px] leading-snug text-muted">
                {rival.questions} exercises, {rival.allowedMistakes === 1 ? "1 mistake" : `${rival.allowedMistakes} mistakes`}{" "}
                allowed
              </p>
              {row.concedes ? <p className="mt-1 text-[15px] text-info">Concedes when you reach {rival.elo} Elo</p> : null}
              <PoolIcons state={state} pool={rival.pool} />
              {current ? <CurrentAction match={match} steps={steps} rivalId={rival.id} onPlayMatch={onPlayMatch} /> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
