"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Character, Icon, RIVAL_CHARACTERS, type Mood } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import {
  examCheckmates,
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
import { useBeats } from "./beats";
import { Board, squarePoint } from "./Board";
import { PLAYER_CHARACTER, RIVAL_GREETINGS, duelLine, type DuelMoment } from "./duel";
import { NEXT_QUESTION_MS, autoSelect, revealMove, solutionFor, type Reveal } from "./exercise";
import { moveStamps } from "./motion";
import { showMove } from "./moveShow";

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
  /** Time of the answer: freezes the fuse. */
  at: number;
  /** What the move did, said in words when motion is reduced (no stamps then). */
  tags: readonly string[];
}

/** What the two characters show: the rival's line and both moods. */
interface Scene {
  speech: string;
  rival: Mood;
  player: Mood;
}

interface Match {
  questions: Question[];
  index: number;
  selected: number | null;
  deadline: number;
  answered: Answered | null;
  scene: Scene;
}

interface MatchEnd {
  won: boolean;
  mistakes: number;
  missed: LessonId[];
  speech: string;
}

const TIMER_STEP_MS = 100;
/** Below this share of the time the fuse burns red. */
const FUSE_LOW = 0.25;

const mistakesOf = (qs: Question[]) => qs.filter((q) => q.outcome === "wrong" || q.outcome === "timeout").length;
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="text-text tabular-nums">{children}</dd>
    </>
  );
}

/** The mistakes the player may still make, as hearts; lost ones are broken. */
function Hearts({ allowed, mistakes }: { allowed: number; mistakes: number }) {
  const left = Math.max(0, allowed - mistakes);
  const label = allowed === 0 ? "No mistakes allowed" : `${plural(left, "mistake")} left`;
  return (
    <span role="img" aria-label={label} className="flex items-center gap-1" data-testid="duel-hearts" data-left={left}>
      {Array.from({ length: allowed }, (_, i) =>
        i < left ? (
          <Icon key={i} name="heart" scale={2} />
        ) : (
          <span key={`broken-${i}`} className="ig-duel-heart-lost" data-testid="duel-heart-broken">
            <Icon name="heartBroken" scale={2} />
          </span>
        ),
      )}
      {allowed === 0 ? <span className="text-[15px] font-semibold text-bad">No mistakes allowed</span> : null}
    </span>
  );
}

/** The rival with a speech bubble. The knight is drawn in profile and turns to the board. */
function RivalSide({ rivalId, mood, speech, scale }: { rivalId: RivalId; mood: Mood; speech: string; scale: number }) {
  return (
    <div className="ig-duel-rival">
      <span key={mood} className={`ig-duel-char ig-duel-mood-${mood}`}>
        <Character character={rivalId} mood={mood} scale={scale} flip={RIVAL_CHARACTERS[rivalId].piece === "n"} />
      </span>
      <p className="ig-duel-speech" data-testid="duel-speech">
        {speech}
      </p>
    </div>
  );
}

/** Rival match as a duel: intro, timed questions (one attempt each), result. */
export function MatchModal({ state, rivalId, dispatch, onClose, seed, onExercise }: MatchModalProps) {
  const rival = rivalById(rivalId);
  const seconds = matchTimerSeconds(state);
  const allowed = rival?.allowedMistakes ?? 0;
  const fx = useFx();
  const beats = useBeats();

  const [match, setMatch] = useState<Match | null>(null);
  const [end, setEnd] = useState<MatchEnd | null>(null);
  const [now, setNow] = useState(0);
  const [shake, setShake] = useState(0);
  const nextTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finished = useRef(false);
  const motionId = useRef(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const heartsRef = useRef<HTMLDivElement>(null);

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
    setMatch({
      questions,
      index: 0,
      selected: autoSelect(questions[0].ex),
      deadline: t + seconds * 1000,
      answered: null,
      scene: { speech: duelLine("start", rival.index), rival: "idle", player: "idle" },
    });
    playSfx("click", state.settings);
  }

  function finish(won: boolean, questions: Question[]) {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(nextTimer.current);
    beats.skip();
    const mistakes = mistakesOf(questions);
    const missed = [
      ...new Set(questions.filter((q) => q.outcome === "wrong" || q.outcome === "timeout").map((q) => q.lessonId)),
    ];
    dispatch({ type: "matchResult", rivalId, won, mistakes, now: Date.now() });
    if (won) {
      playSfx("title", state.settings);
      fx.burst({ x: window.innerWidth / 2, y: window.innerHeight * 0.55 }, "confetti");
    }
    setEnd({ won, mistakes, missed, speech: duelLine(won ? "won" : "lost", questions.length + mistakes) });
  }

  function advance(m: Match) {
    // The stamps of the answered question go before the next question or the result screen.
    fx.clearStamps();
    const mistakes = mistakesOf(m.questions);
    const last = m.index >= m.questions.length - 1;
    if (mistakes > allowed || last) {
      finish(mistakes <= allowed, m.questions);
      return;
    }
    const index = m.index + 1;
    const t = Date.now();
    setNow(t);
    setMatch({
      ...m,
      index,
      selected: autoSelect(m.questions[index].ex),
      deadline: t + seconds * 1000,
      answered: null,
      scene: { speech: duelLine("next", index), rival: "idle", player: "idle" },
    });
  }

  function answer(m: Match, outcome: Exclude<Outcome, "pending">, message: string, move?: { from: number; to: number }) {
    const q = m.questions[m.index];
    const correct = outcome === "correct";
    const shown = correct && move ? solutionFor(q.ex, move.from, move.to) : q.ex.solutions[0];
    const questions = m.questions.map((x, i) => (i === m.index ? { ...x, outcome } : x));
    const t = Date.now();
    const { settings } = state;
    const reduced = settings.reducedMotion || prefersReducedMotion();
    motionId.current += 1;
    const reveal = revealMove(q.ex, shown, "good", false, motionId.current);
    const event = reveal.motion?.event ?? null;

    // The duel: the rival reacts, a heart breaks on a mistake.
    const mistakes = mistakesOf(questions);
    let moment: DuelMoment = correct ? "correct" : outcome;
    if (!correct && mistakes === allowed) moment = "lastHeart";
    const scene: Scene = {
      speech: duelLine(moment, m.index + mistakes),
      rival: correct ? "sad" : "happy",
      player: correct ? "happy" : "sad",
    };
    const next: Match = {
      ...m,
      questions,
      selected: null,
      answered: { correct, reveal, message, at: t, tags: correct && reduced && event ? moveStamps(event) : [] },
      scene,
    };
    setNow(t);
    setMatch(next);
    playSfx(correct ? "correct" : "wrong", settings);

    const root = boardRef.current;
    // A right answer gets the full show; the solution shown after a mistake is played quietly.
    if (event) showMove({ fx, beats, root, event, settings, light: !correct, reduced });
    if (!correct) {
      setShake((n) => n + 1);
      const at = move ? squarePoint(root, move.to) : null;
      if (at) fx.burst(at, "puffRed");
      beats.at(160, () => playSfx("heartBreak", settings), true);
      if (heartsRef.current) fx.burst(heartsRef.current, "puffRed", { count: 10 });
    }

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

  // Game rivals (kind "game") are played as a full game on their own screen, not as an exam.
  if (rival.kind !== "exam") {
    return (
      <Modal
        title={rival.name}
        onClose={onClose}
        footer={
          <Button variant="primary" onClick={onClose}>
            Back to training
          </Button>
        }
      >
        <p className="text-[17px] leading-normal text-muted">This match is a full game against {rival.name}.</p>
      </Modal>
    );
  }

  // ------------------------------------------------------------------ result
  if (end) {
    return (
      <Modal
        title={end.won ? "Match won" : "Match lost"}
        tone={end.won ? "brass" : "bad"}
        onClose={onClose}
        footer={
          <Button variant="primary" onClick={onClose}>
            {end.won ? "Continue" : "Back to training"}
          </Button>
        }
      >
        <div className="ig-duel-anim flex flex-col gap-4">
          <div className="ig-duel-faceoff">
            <div className="flex flex-col items-center gap-1">
              <span className={`ig-duel-char ${end.won ? "ig-duel-mood-happy" : "ig-duel-mood-sad"}`}>
                <Character character={PLAYER_CHARACTER} mood={end.won ? "happy" : "sad"} scale={4} />
              </span>
              <span className="text-[15px] font-semibold text-muted">You</span>
              <Hearts allowed={allowed} mistakes={end.mistakes} />
            </div>
            <span className="ig-heading text-[26px]" aria-hidden="true">
              {end.won ? "WIN" : "VS"}
            </span>
            <div className="flex flex-col items-center gap-1">
              <span className={`ig-duel-char ${end.won ? "ig-duel-bow" : "ig-duel-mood-happy"}`}>
                <Character character={rivalId} mood={end.won ? "sad" : "happy"} scale={4} />
              </span>
              <span className="text-[15px] font-semibold text-muted">{rival.name}</span>
            </div>
          </div>
          <p className="ig-duel-speech ig-duel-speech-wide" data-testid="duel-speech">
            {end.speech}
          </p>
          {end.won ? (
            <div className="flex flex-col gap-1">
              <p className="text-text">You beat {rival.name}.</p>
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="ig-heading text-[28px] leading-tight">{rival.title}</span>
                {examCheckmates(rivalId) > 0 ? (
                  <span className="text-[20px] font-bold text-good tabular-nums" data-testid="exam-checkmates">
                    +{examCheckmates(rivalId)} checkmates
                  </span>
                ) : null}
              </p>
              <p className="text-text">All production is doubled.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2 text-text">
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
        </div>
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
        <div className="ig-duel-anim flex flex-col gap-4">
          <div className="ig-duel-faceoff">
            <div className="flex flex-col items-center gap-1">
              <span className="ig-duel-char">
                <Character character={PLAYER_CHARACTER} scale={4} />
              </span>
              <span className="text-[15px] font-semibold text-muted">You</span>
            </div>
            <span className="ig-heading text-[30px]" aria-hidden="true">
              VS
            </span>
            <div className="flex flex-col items-center gap-1">
              <span className="ig-duel-char ig-duel-mood-idle">
                <Character character={rivalId} scale={4} />
              </span>
              <span className="text-[15px] font-semibold text-muted">Elo {rival.elo}</span>
            </div>
          </div>
          <p className="ig-duel-speech ig-duel-speech-wide" data-testid="duel-speech">
            {RIVAL_GREETINGS[rivalId]}
          </p>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2">
            <Fact label="Title at stake">{rival.title}</Fact>
            <Fact label="Questions">{String(rival.questions)}</Fact>
            <Fact label="Mistakes allowed">
              <span className="flex items-center gap-2">
                <span>{String(allowed)}</span>
                <Hearts allowed={allowed} mistakes={0} />
              </span>
            </Fact>
            <Fact label="Time per question">{`${seconds} s`}</Fact>
            <Fact label="Lessons">{rival.pool.map((id) => LESSON_CONTENT[id].name).join(", ")}</Fact>
          </dl>
        </div>
      </Modal>
    );
  }

  // ------------------------------------------------------------------ playing
  const { answered, questions, index, scene } = match;
  const total = seconds * 1000;
  const remaining = Math.max(0, match.deadline - (answered ? answered.at : now));
  const fraction = Math.min(1, remaining / total);
  const correctCount = questions.filter((q) => q.outcome === "correct").length;
  const mistakes = mistakesOf(questions);
  const decided = mistakes > allowed || index >= questions.length - 1;
  const ex = current.ex;
  const low = fraction < FUSE_LOW;
  const burning = !answered && remaining > 0;

  return (
    <Modal
      title={rival.name}
      size="lg"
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
      <div className="ig-duel ig-duel-anim">
        <div className="ig-duel-hud">
          <div className="flex items-center gap-3">
            <span className="text-[17px] font-semibold whitespace-nowrap text-text tabular-nums">
              Question {index + 1} / {questions.length}
            </span>
            <span
              role="img"
              aria-label={`${plural(correctCount, "correct answer")}, ${plural(mistakes, "mistake")}`}
              className="flex gap-1"
              data-testid="duel-pips"
            >
              {questions.map((q, i) => (
                <span
                  key={i}
                  className={`ig-duel-pip ${
                    q.outcome === "correct"
                      ? "ig-duel-pip-good"
                      : q.outcome === "pending"
                        ? i === index
                          ? "ig-duel-pip-now"
                          : ""
                        : "ig-duel-pip-bad"
                  }`}
                />
              ))}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Icon name="hourglass" scale={2} />
            <div
              role="progressbar"
              aria-label="Time left"
              aria-valuemin={0}
              aria-valuemax={seconds}
              aria-valuenow={Math.ceil(remaining / 1000)}
              className={`ig-duel-fuse ${low ? "ig-duel-fuse-low" : ""}`}
              data-testid="duel-fuse"
            >
              <div className="ig-duel-fuse-rope" style={{ width: `${fraction * 100}%` }}>
                {burning ? (
                  <span className="ig-duel-fuse-spark">
                    <Icon name="flame" scale={2} />
                  </span>
                ) : null}
              </div>
            </div>
            <span className={`w-11 text-right text-[17px] font-semibold tabular-nums ${low ? "text-bad" : "text-text"}`}>
              {Math.ceil(remaining / 1000)} s
            </span>
          </div>
        </div>

        <div className="ig-duel-arena">
          <div className="ig-duel-side">
            <RivalSide rivalId={rivalId} mood={scene.rival} speech={scene.speech} scale={3} />
            <p className="ig-duel-prompt">{ex.prompt}</p>
            <div className="ig-duel-feedback">
              <p aria-live="polite" className={answered?.correct ? "text-good" : "text-bad"}>
                {answered?.tags.map((tag) => (
                  <Fragment key={tag}>
                    <span className="ig-tr-tag bg-info text-[#06213a]" data-testid="feedback-tag">
                      {tag}
                    </span>{" "}
                  </Fragment>
                ))}
                {answered?.message ?? ""}
              </p>
              {answered && !answered.correct ? (
                <p className="mt-1 text-[15px] text-muted">The board shows a correct move.</p>
              ) : null}
            </div>
            <div className="ig-duel-player">
              <span key={scene.player} className={`ig-duel-char ig-duel-mood-${scene.player}`}>
                <Character character={PLAYER_CHARACTER} mood={scene.player} scale={3} />
              </span>
              <div ref={heartsRef} className="flex flex-col gap-1">
                <span className="text-[15px] font-semibold text-muted">You</span>
                <Hearts allowed={allowed} mistakes={mistakes} />
              </div>
            </div>
          </div>

          <div ref={boardRef} className="ig-duel-boardbox">
            <Board
              position={answered ? answered.reveal.position : ex.position}
              markers={ex.markers}
              selected={answered ? null : match.selected}
              lastMove={answered ? answered.reveal.lastMove : null}
              ring={answered ? answered.reveal.ring : null}
              motion={answered ? answered.reveal.motion : null}
              shake={shake}
              setKey={index}
              onSquareClick={onSquareClick}
              label="Match board"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
