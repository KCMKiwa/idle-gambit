"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import {
  matchLessons,
  matchTimerSeconds,
  rivalById,
  type GameAction,
  type GameState,
  type RivalId,
} from "@/lib/game";
import type { LessonId } from "@/lib/lessonIds";
import {
  LESSONS as LESSON_CONTENT,
  checkAnswer,
  generateExercise,
  mulberry32,
  type Exercise,
} from "@/lib/puzzles";
import { playSfx } from "@/lib/sfx";
import { Board } from "./Board";
import { NEXT_QUESTION_MS, autoSelect, revealMove, solutionFor, type Reveal } from "./exercise";

export interface MatchModalProps {
  state: GameState;
  rivalId: RivalId;
  /** The modal dispatches `matchResult` itself when the match ends. */
  dispatch: (action: GameAction) => void;
  onClose: () => void;
  /** RNG seed for lessons and exercises (tests). Default: the clock when the match starts. */
  seed?: number;
  /** Called with every question as it starts (test hook). */
  onExercise?: (exercise: Exercise, index: number) => void;
}

type Outcome = "pending" | "correct" | "wrong" | "timeout";

interface Question {
  lessonId: LessonId;
  ex: Exercise;
  outcome: Outcome;
}

interface Answered {
  correct: boolean;
  reveal: Reveal;
  message: string;
  /** Time of the answer: freezes the timer bar. */
  at: number;
}

interface Match {
  questions: Question[];
  index: number;
  selected: number | null;
  deadline: number;
  answered: Answered | null;
}

interface MatchEnd {
  won: boolean;
  mistakes: number;
  missed: LessonId[];
}

const TIMER_STEP_MS = 100;

const mistakesOf = (qs: Question[]) => qs.filter((q) => q.outcome === "wrong" || q.outcome === "timeout").length;
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="text-text tabular-nums">{value}</dd>
    </>
  );
}

/** Rival match: intro, timed questions (one attempt each), result. */
export function MatchModal({ state, rivalId, dispatch, onClose, seed, onExercise }: MatchModalProps) {
  const rival = rivalById(rivalId);
  const seconds = matchTimerSeconds(state);
  const allowed = rival?.allowedMistakes ?? 0;

  const [match, setMatch] = useState<Match | null>(null);
  const [end, setEnd] = useState<MatchEnd | null>(null);
  const [now, setNow] = useState(0);
  const nextTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finished = useRef(false);

  useEffect(() => () => clearTimeout(nextTimer.current), []);

  const current = match ? match.questions[match.index] : null;
  const currentEx = current?.ex;
  const currentIndex = match?.index ?? -1;
  const emitExercise = useEffectEvent((ex: Exercise, index: number) => onExercise?.(ex, index));
  useEffect(() => {
    if (currentEx) emitExercise(currentEx, currentIndex);
  }, [currentEx, currentIndex]);

  function start() {
    if (!rival) return;
    const rng = mulberry32(seed ?? Date.now());
    const questions = matchLessons(rival.id, rng).map((lessonId) => ({
      lessonId,
      ex: generateExercise(lessonId, rng),
      outcome: "pending" as Outcome,
    }));
    if (questions.length === 0) return;
    const t = Date.now();
    setNow(t);
    setMatch({ questions, index: 0, selected: autoSelect(questions[0].ex), deadline: t + seconds * 1000, answered: null });
  }

  function finish(won: boolean, questions: Question[]) {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(nextTimer.current);
    const mistakes = mistakesOf(questions);
    const missed = [
      ...new Set(questions.filter((q) => q.outcome === "wrong" || q.outcome === "timeout").map((q) => q.lessonId)),
    ];
    dispatch({ type: "matchResult", rivalId, won, mistakes, now: Date.now() });
    if (won) playSfx("title", state.settings);
    setEnd({ won, mistakes, missed });
  }

  function advance(m: Match) {
    const mistakes = mistakesOf(m.questions);
    const last = m.index >= m.questions.length - 1;
    if (mistakes > allowed || last) {
      finish(mistakes <= allowed, m.questions);
      return;
    }
    const index = m.index + 1;
    const t = Date.now();
    setNow(t);
    setMatch({ ...m, index, selected: autoSelect(m.questions[index].ex), deadline: t + seconds * 1000, answered: null });
  }

  function answer(m: Match, outcome: Exclude<Outcome, "pending">, message: string, move?: { from: number; to: number }) {
    const q = m.questions[m.index];
    const correct = outcome === "correct";
    const shown = correct && move ? solutionFor(q.ex, move.from, move.to) : q.ex.solutions[0];
    const questions = m.questions.map((x, i) => (i === m.index ? { ...x, outcome } : x));
    const t = Date.now();
    const next: Match = {
      ...m,
      questions,
      selected: null,
      answered: { correct, reveal: revealMove(q.ex, shown, "good", false), message, at: t },
    };
    setNow(t);
    setMatch(next);
    playSfx(correct ? "correct" : "wrong", state.settings);
    if (correct) {
      clearTimeout(nextTimer.current);
      nextTimer.current = setTimeout(() => advance(next), NEXT_QUESTION_MS);
    }
  }

  function handleSquare(sq: number) {
    if (!match || match.answered || end) return;
    const { ex } = match.questions[match.index];
    const piece = ex.position.board[sq];
    if (piece && piece.color === "w") {
      setMatch({ ...match, selected: match.selected === sq ? null : sq });
      return;
    }
    if (match.selected === null) return;
    const move = { from: match.selected, to: sq };
    const result = checkAnswer(ex, move);
    answer(match, result.correct ? "correct" : "wrong", result.message, move);
  }

  const handleRef = useRef(handleSquare);
  useLayoutEffect(() => {
    handleRef.current = handleSquare;
  });
  const onSquareClick = useCallback((sq: number) => handleRef.current(sq), []);

  // Question timer.
  const running = !!match && !match.answered && !end;
  const onTimerTick = useEffectEvent(() => {
    if (!match || match.answered || end) return;
    const t = Date.now();
    setNow(t);
    if (t >= match.deadline) {
      answer(match, "timeout", `Time is up. ${match.questions[match.index].ex.explain}`);
    }
  });
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => onTimerTick(), TIMER_STEP_MS);
    return () => clearInterval(id);
  }, [running]);

  if (!rival) return null;

  // ------------------------------------------------------------------ result
  if (end) {
    return (
      <Modal
        title={end.won ? "Match won" : "Match lost"}
        onClose={onClose}
        size="sm"
        footer={
          <Button variant="primary" onClick={onClose}>
            {end.won ? "Continue" : "Back to training"}
          </Button>
        }
      >
        {end.won ? (
          <div className="flex flex-col gap-2">
            <p className="text-text">You beat {rival.name}.</p>
            <p className="font-serif text-2xl text-brass">{rival.title}</p>
            <p className="text-sm text-text">All production is doubled.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 text-sm text-text">
            <p>
              {rival.name} allowed {plural(allowed, "mistake")}. You made {plural(end.mistakes, "mistake")}.
            </p>
            {end.missed.length > 0 ? (
              <p>
                <span className="text-muted">Missed: </span>
                {end.missed.map((id) => LESSON_CONTENT[id].name).join(", ")}
              </p>
            ) : null}
            <p className="text-muted">You can ask for a rematch after a short cooldown.</p>
          </div>
        )}
      </Modal>
    );
  }

  // ------------------------------------------------------------------ intro
  if (!match || !current) {
    return (
      <Modal
        title={rival.name}
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Not yet</Button>
            <Button variant="primary" onClick={start}>
              Start match
            </Button>
          </>
        }
      >
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <Fact label="Title at stake" value={rival.title} />
          <Fact label="Questions" value={String(rival.questions)} />
          <Fact label="Mistakes allowed" value={String(allowed)} />
          <Fact label="Time per question" value={`${seconds} s`} />
          <Fact label="Lessons" value={rival.pool.map((id) => LESSON_CONTENT[id].name).join(", ")} />
        </dl>
      </Modal>
    );
  }

  // ------------------------------------------------------------------ playing
  const { answered, questions, index } = match;
  const total = seconds * 1000;
  const remaining = Math.max(0, match.deadline - (answered ? answered.at : now));
  const fraction = Math.min(1, remaining / total);
  const correctCount = questions.filter((q) => q.outcome === "correct").length;
  const mistakes = mistakesOf(questions);
  const decided = mistakes > allowed || index >= questions.length - 1;
  const ex = current.ex;

  return (
    <Modal
      title={rival.name}
      footer={
        <>
          <Button variant="danger" onClick={() => finish(false, questions)}>
            Forfeit
          </Button>
          {answered && !answered.correct ? (
            <Button variant="primary" onClick={() => advance(match)}>
              {decided ? "See result" : "Next"}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm text-text tabular-nums">
            Question {index + 1} / {questions.length}
          </span>
          <span
            role="img"
            aria-label={`${plural(correctCount, "correct answer")}, ${plural(mistakes, "mistake")}`}
            className="flex gap-1.5"
          >
            {questions.map((q, i) => (
              <span
                key={i}
                className={`size-2.5 rounded-full ${
                  q.outcome === "correct"
                    ? "bg-good"
                    : q.outcome === "pending"
                      ? i === index
                        ? "border border-brass"
                        : "bg-line"
                      : "bg-bad"
                }`}
              />
            ))}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span
            role="progressbar"
            aria-label="Time left"
            aria-valuemin={0}
            aria-valuemax={seconds}
            aria-valuenow={Math.ceil(remaining / 1000)}
            className="h-1 flex-1 overflow-hidden rounded-full bg-line"
          >
            <span
              className={`block h-full rounded-full ${fraction < 0.25 ? "bg-bad" : "bg-brass"}`}
              style={{ width: `${fraction * 100}%` }}
            />
          </span>
          <span className="w-8 text-right text-xs text-muted tabular-nums">{Math.ceil(remaining / 1000)} s</span>
        </div>
        <p className="font-serif text-xl leading-7 text-text">{ex.prompt}</p>
        <div className="mx-auto w-[min(100%,max(14rem,calc(100dvh-24rem)))]">
          <Board
            position={answered ? answered.reveal.position : ex.position}
            markers={ex.markers}
            selected={answered ? null : match.selected}
            lastMove={answered ? answered.reveal.lastMove : null}
            ring={answered ? answered.reveal.ring : null}
            onSquareClick={onSquareClick}
            label="Match board"
          />
        </div>
        <div className="flex min-h-14 flex-col gap-1">
          <p aria-live="polite" className={`text-sm leading-5 ${answered?.correct ? "text-good" : "text-bad"}`}>
            {answered?.message ?? ""}
          </p>
          {answered && !answered.correct ? (
            <p className="text-xs text-muted">The board shows a correct move.</p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
