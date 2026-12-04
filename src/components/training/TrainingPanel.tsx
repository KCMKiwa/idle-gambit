"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/Button";
import type { Move } from "@/lib/chess";
import {
  ENGINE_INTERVAL_MS,
  ENGINE_PAUSE_MS,
  comboInfo,
  formatMultiplier,
  formatNumber,
  hasEngine,
  lessonStatus,
  manualRewardPreview,
  masteryProgress,
  type GameAction,
  type GameState,
} from "@/lib/game";
import { LESSON_IDS, type LessonId } from "@/lib/lessonIds";
import {
  LESSONS as LESSON_CONTENT,
  checkAnswer,
  generateExercise,
  legalTargets,
  mulberry32,
  type Exercise,
  type Rng,
} from "@/lib/puzzles";
import { playSfx } from "@/lib/sfx";
import { Board } from "./Board";
import {
  EMPTY_POSITION,
  FLOAT_MS,
  NEXT_EXERCISE_MS,
  NO_SQUARES,
  autoSelect,
  isTypingTarget,
  revealMove,
  solutionFor,
  type Reveal,
} from "./exercise";
import { LessonCard } from "./LessonCard";

export interface TrainingPanelProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** The lesson shown on the board. Owned by Game.tsx so the Academy can switch it. */
  activeLesson: LessonId;
  onSelectLesson: (id: LessonId) => void;
  /** True while a match or another modal is open: no engine auto-solve, no keyboard shortcuts. */
  paused: boolean;
  /** RNG seed for the exercises (tests). Default: the clock, read once after mount. */
  seed?: number;
  /** Called with every new exercise (test hook). */
  onExercise?: (exercise: Exercise) => void;
}

interface Feedback {
  tone: "good" | "bad";
  text: string;
}

interface Session {
  ex: Exercise;
  selected: number | null;
  /** Pays half: Hint used or a mistake made on this exercise. */
  hinted: boolean;
  /** Hint used: pulse the piece and show its targets. */
  hintShown: boolean;
  /** Set after a correct answer while the next exercise is pending. */
  reveal: Reveal | null;
  feedback: Feedback | null;
}

function freshSession(ex: Exercise, feedback: Feedback | null): Session {
  return { ex, selected: autoSelect(ex), hinted: false, hintShown: false, reveal: null, feedback };
}


function Meter({ label, fraction, className = "" }: { label: string; fraction: number; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <span className="text-xs text-muted tabular-nums">{label}</span>
      <span className="h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <span className="block h-full rounded-full bg-brass" style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

export function TrainingPanel({
  state,
  dispatch,
  activeLesson,
  onSelectLesson,
  paused,
  seed,
  onExercise,
}: TrainingPanelProps) {
  const rngRef = useRef<Rng | null>(null);
  const nextTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const floatTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const floatKey = useRef(0);
  /** Time of the last manual board input (pauses the Analysis Engine). */
  const lastInput = useRef(0);

  const [session, setSession] = useState<Session | null>(null);
  const [shake, setShake] = useState(0);
  const [float, setFloat] = useState<{ key: number; amount: number } | null>(null);
  const [engineActive, setEngineActive] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const introPending = !state.introSeen.includes(activeLesson);
  const cardOpen = !paused && (introPending || notesOpen);
  const inputPaused = paused || cardOpen;
  const engineOn = hasEngine(state) && !inputPaused;

  // A new exercise whenever the lesson changes (and on mount). The RNG lives for the panel's life.
  useEffect(() => {
    rngRef.current ??= mulberry32(seed ?? Date.now());
    const ex = generateExercise(activeLesson, rngRef.current);
    setSession(freshSession(ex, null));
    return () => clearTimeout(nextTimer.current);
  }, [activeLesson, seed]);

  useEffect(() => () => clearTimeout(floatTimer.current), []);

  const exercise = session?.ex;
  const emitExercise = useEffectEvent((ex: Exercise) => onExercise?.(ex));
  useEffect(() => {
    if (exercise) emitExercise(exercise);
  }, [exercise]);

  function loadNext(lessonId: LessonId) {
    rngRef.current ??= mulberry32(seed ?? Date.now());
    const ex = generateExercise(lessonId, rngRef.current);
    setSession((prev) => freshSession(ex, prev?.feedback ?? null));
  }

  function showSolved(ex: Exercise, move: Move, message: string, amount: number) {
    setSession((s) =>
      s && s.ex === ex ? { ...s, selected: null, reveal: revealMove(ex, move, "good", true), feedback: { tone: "good", text: message } } : s,
    );
    floatKey.current += 1;
    setFloat({ key: floatKey.current, amount });
    clearTimeout(floatTimer.current);
    floatTimer.current = setTimeout(() => setFloat(null), FLOAT_MS);
    clearTimeout(nextTimer.current);
    nextTimer.current = setTimeout(() => loadNext(ex.lessonId), NEXT_EXERCISE_MS);
  }

  function noteInput() {
    lastInput.current = Date.now();
    setEngineActive(false);
  }

  function submit(s: Session, from: number, to: number) {
    const { ex } = s;
    const result = checkAnswer(ex, { from, to });
    if (result.correct) {
      const preview = manualRewardPreview(state, ex.lessonId);
      dispatch({ type: "solve", lessonId: ex.lessonId, hinted: s.hinted });
      playSfx("correct", state.settings);
      showSolved(ex, solutionFor(ex, from, to), result.message, s.hinted ? preview.hinted : preview.normal);
      return;
    }
    dispatch({ type: "mistake" });
    playSfx("wrong", state.settings);
    setShake((n) => n + 1);
    setSession((cur) =>
      cur && cur.ex === ex
        ? {
            ...cur,
            hinted: true,
            selected: cur.hintShown ? ex.solutions[0].from : autoSelect(ex),
            feedback: { tone: "bad", text: result.message },
          }
        : cur,
    );
  }

  function handleSquare(sq: number) {
    if (!session || session.reveal) return;
    noteInput();
    const piece = session.ex.position.board[sq];
    if (piece && piece.color === "w") {
      setSession((s) => (s && s.ex === session.ex ? { ...s, selected: s.selected === sq ? null : sq } : s));
      return;
    }
    if (session.selected === null) return;
    submit(session, session.selected, sq);
  }

  function hint() {
    if (!session || session.reveal) return;
    noteInput();
    setSession((s) =>
      s && s.ex === session.ex ? { ...s, hinted: true, hintShown: true, selected: s.ex.solutions[0].from } : s,
    );
  }

  // Stable click handler for the memoised board; it always runs the latest `handleSquare`.
  const handleRef = useRef(handleSquare);
  useLayoutEffect(() => {
    handleRef.current = handleSquare;
  });
  const onSquareClick = useCallback((sq: number) => handleRef.current(sq), []);

  // Analysis Engine: demonstrates the first solution when the board was left alone long enough.
  const onEngineTick = useEffectEvent(() => {
    if (!session || session.reveal) return;
    if (Date.now() - lastInput.current < ENGINE_PAUSE_MS) return;
    const { ex } = session;
    const move = ex.solutions[0];
    const amount = manualRewardPreview(state, ex.lessonId).engine;
    dispatch({ type: "solve", lessonId: ex.lessonId, source: "engine" });
    setEngineActive(true);
    showSolved(ex, move, checkAnswer(ex, move).message, amount);
  });
  useEffect(() => {
    if (!engineOn) return;
    const id = setInterval(() => onEngineTick(), ENGINE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [engineOn]);

  // Keyboard: H hint, N lesson notes.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTypingTarget(e.target)) return;
    const key = e.key.toLowerCase();
    if (key === "h") {
      e.preventDefault();
      hint();
    } else if (key === "n") {
      e.preventDefault();
      setNotesOpen(true);
    }
  });
  useEffect(() => {
    if (inputPaused) return;
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [inputPaused]);

  const view = useMemo(() => {
    if (!session) return null;
    const { ex, reveal, hintShown, selected } = session;
    if (reveal) {
      return { ...reveal, markers: ex.markers, selected: null, pulse: null };
    }
    const hintFrom = hintShown ? ex.solutions[0].from : null;
    return {
      position: ex.position,
      markers: ex.markers,
      selected,
      lastMove: null,
      dots: hintFrom !== null ? legalTargets(ex, hintFrom) : NO_SQUARES,
      ring: null,
      pulse: hintFrom,
    };
  }, [session]);

  function closeCard() {
    if (introPending) dispatch({ type: "markIntroSeen", lessonId: activeLesson });
    setNotesOpen(false);
  }

  const preview = manualRewardPreview(state, activeLesson);
  const reward = session?.hinted ? preview.hinted : preview.normal;
  const combo = comboInfo(state);
  const mastery = masteryProgress(state, activeLesson);
  const toHire = Math.max(0, mastery.nextAt - mastery.points);
  const masteryText =
    mastery.level === 0
      ? `Mastery 0 · ${formatNumber(toHire)} more ${toHire === 1 ? "solve" : "solves"} to hire students`
      : `Mastery ${mastery.level} · ${formatNumber(mastery.points)} / ${formatNumber(mastery.nextAt)}`;
  const feedback = session?.feedback ?? null;

  return (
    <section aria-label="Training" className="flex h-full min-h-0 flex-col gap-2 lg:gap-4">
      <nav aria-label="Lessons" className="shrink-0">
        <ul className="flex flex-wrap gap-1">
          {LESSON_IDS.map((id) => {
            const content = LESSON_CONTENT[id];
            const status = lessonStatus(state, id);
            const active = id === activeLesson;
            const locked = !status.unlocked;
            const tone = active
              ? "border-brass bg-raised text-text"
              : locked
                ? "cursor-not-allowed border-line text-muted opacity-40"
                : "border-line text-muted hover:border-muted hover:text-text";
            return (
              <li key={id}>
                <button
                  type="button"
                  className={`inline-flex h-7 items-center gap-1 rounded-[8px] border px-2 text-xs whitespace-nowrap transition-colors duration-150 ease-out ${tone}`}
                  aria-current={active ? "true" : undefined}
                  aria-disabled={locked ? true : undefined}
                  aria-label={locked ? `${content.name}, locked: ${status.requirement}` : content.name}
                  title={locked ? status.requirement : undefined}
                  onClick={() => {
                    if (!locked && !active) onSelectLesson(id);
                  }}
                >
                  <span aria-hidden="true" className="font-chess text-sm leading-none">
                    {`${content.icon}\uFE0E`}
                  </span>
                  {content.name}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Below lg: one stacked column (prompt, board, feedback, footer, via `order`).
          From lg: the board on the left, a 280 px info column on the right. */}
      <div className="flex flex-col gap-2 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4">
        <div className="order-2 flex w-full justify-center lg:order-none lg:min-h-0 lg:min-w-0 lg:flex-1 lg:items-start lg:[container-type:size]">
          <div className="w-full max-w-[75dvh] lg:w-[min(100cqw,100cqh)] lg:max-w-none" data-testid="board-frame">
            {view ? (
              <Board
                position={view.position}
                markers={view.markers}
                selected={view.selected}
                lastMove={view.lastMove}
                dots={view.dots}
                ring={view.ring}
                pulse={view.pulse}
                shake={shake}
                onSquareClick={onSquareClick}
                label="Training board"
              />
            ) : (
              <Board position={EMPTY_POSITION} label="Training board" />
            )}
          </div>
        </div>

        <div className="contents lg:flex lg:w-[280px] lg:shrink-0 lg:flex-col lg:gap-3 lg:overflow-hidden">
          <div className="order-1 flex flex-col gap-1 lg:order-none lg:gap-2">
            <p className="min-h-7 font-serif text-xl leading-7 text-text lg:text-[22px] lg:leading-8">
              {session?.ex.prompt ?? "\u00a0"}
            </p>
            <div className="flex flex-col items-start gap-1 lg:gap-2">
              <span className="relative text-sm text-brass tabular-nums">
                +{formatNumber(reward)} Insight
                {float ? (
                  <span
                    key={float.key}
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0 left-full ml-2 text-sm font-semibold whitespace-nowrap text-brass tabular-nums ig-float-up`}
                  >
                    +{formatNumber(float.amount)}
                  </span>
                ) : null}
              </span>
              {engineOn && engineActive ? (
                <span className="rounded-[8px] border border-info/50 px-2 py-0.5 text-xs text-info">
                  Analysis Engine demonstrating
                </span>
              ) : null}
            </div>
          </div>

          <p
            aria-live="polite"
            className={`order-3 h-15 shrink-0 overflow-hidden text-sm leading-5 line-clamp-3 sm:h-10 sm:line-clamp-2 lg:order-none lg:h-24 lg:overflow-y-auto lg:line-clamp-none ${
              feedback?.tone === "bad" ? "text-bad" : "text-good"
            }`}
          >
            {feedback?.text ?? ""}
          </p>

          <div className="order-4 flex flex-wrap items-center gap-x-6 gap-y-3 lg:order-none lg:mt-auto lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-3">
            <Meter label={`Combo ${formatMultiplier(combo.multiplier)}`} fraction={combo.fraction} className="w-32 lg:w-full" />
            <Meter label={masteryText} fraction={mastery.fraction} className="min-w-44 lg:w-full" />
            <div className="ml-auto flex gap-2 lg:ml-0 lg:grid lg:grid-cols-2">
              <Button size="sm" onClick={hint} aria-keyshortcuts="H" disabled={!session}>
                Hint
              </Button>
              <Button size="sm" onClick={() => setNotesOpen(true)} aria-keyshortcuts="N">
                Lesson notes
              </Button>
            </div>
          </div>
        </div>
      </div>

      {cardOpen ? <LessonCard lessonId={activeLesson} onClose={closeCard} /> : null}
    </section>
  );
}
