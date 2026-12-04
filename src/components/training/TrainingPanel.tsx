"use client";

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { Character, Icon, PieceSprite, type IconName } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import type { Move } from "@/lib/chess";
import {
  ENGINE_INTERVAL_MS,
  ENGINE_PAUSE_MS,
  GRADE_WINDOWS_MS,
  comboInfo,
  comboMultiplier,
  formatMultiplier,
  formatNumber,
  gradeFor,
  gradeMultiplier,
  hasEngine,
  learningMode,
  lessonStatus,
  manualReward,
  manualRewardPreview,
  masteryProgress,
  type ComboInfo,
  type GameAction,
  type GameState,
  type SolveGrade,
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
import { useBeats } from "./beats";
import { Board, squarePoint, type BoardRing, type BoardWobble } from "./Board";
import {
  EMPTY_POSITION,
  FLOAT_MS,
  NEXT_EXERCISE_MS,
  NO_SQUARES,
  SKIP_GUARD_MS,
  autoSelect,
  isTypingTarget,
  lessonPieceType,
  revealMove,
  solutionFor,
  type Reveal,
} from "./exercise";
import { LessonCard } from "./LessonCard";
import { moveStamps } from "./motion";
import { hasMoveStamp, landingMs, showMove, stampSpot } from "./moveShow";

export interface TrainingPanelProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** The lesson shown on the board. Owned by Game.tsx so the Academy can switch it. */
  activeLesson: LessonId;
  onSelectLesson: (id: LessonId) => void;
  /** True while a match or another modal is open: no engine auto-solve, no keyboard shortcuts. */
  paused: boolean;
  /**
   * The panel stays mounted (hidden) while another mode is on the centre stage: no keyboard or
   * pointer input, no effects, no sounds, no lesson card, but the Analysis Engine keeps solving at
   * its normal rate (its income must not stop in the other modes). Default false.
   */
  background?: boolean;
  /** RNG seed for the exercises (tests). Default: the clock, read once after mount. */
  seed?: number;
  /** Called with every new exercise (test hook). */
  onExercise?: (exercise: Exercise) => void;
}

/** Where the coins of a reward fly to: the Insight counter in the top bar. */
export const INSIGHT_TARGET = '[data-testid="insight-value"]';

/** Coins that fly for a manual solve, by speed grade (hinted solves: `HINTED_COINS`). */
const GRADE_COINS: readonly number[] = [3, 5, 8];
const HINTED_COINS = 2;
/** The coin sound climbs this many semitones from an empty combo to a full one. */
const COMBO_PITCH_STEPS = 12;

type TagTone = "brass" | "good" | "bad" | "info";

interface FeedbackTag {
  text: string;
  tone: TagTone;
}

interface Feedback {
  tone: "good" | "bad";
  text: string;
  tags: readonly FeedbackTag[];
}

interface Session {
  ex: Exercise;
  /** Counts the exercises of this panel: restarts the pieces' entrance and the speed meter. */
  serial: number;
  selected: number | null;
  /** Pays half: Hint used or a mistake made on this exercise. */
  hinted: boolean;
  /** Hint used: pulse the piece and show its targets. */
  hintShown: boolean;
  /** Set after a correct answer while the next exercise is pending. */
  reveal: Reveal | null;
  feedback: Feedback | null;
  /** The piece that shakes its head after a wrong answer. */
  wobble: BoardWobble | null;
  /** The square of the last wrong answer, until the next click. */
  badRing: BoardRing | null;
}

function freshSession(ex: Exercise, serial: number): Session {
  return {
    ex,
    serial,
    selected: autoSelect(ex),
    hinted: false,
    hintShown: false,
    reveal: null,
    feedback: null,
    wobble: null,
    badRing: null,
  };
}

const GRADE_TAGS: readonly (FeedbackTag | null)[] = [
  null,
  { text: `Great ! ${formatMultiplier(gradeMultiplier(1))}`, tone: "good" },
  { text: `Brilliant !! ${formatMultiplier(gradeMultiplier(2))}`, tone: "brass" },
];

const TAG_CLASSES: Record<TagTone, string> = {
  brass: "bg-brass text-on-brass",
  good: "bg-good text-[#0b2a10]",
  bad: "bg-bad text-[#2c0709]",
  info: "bg-info text-[#06213a]",
};

/** The small badge that tells the tactics lessons apart (they reuse the six piece sprites). */
const LESSON_BADGES: Partial<Record<LessonId, IconName>> = {
  capture: "cross",
  check: "flame",
  escape: "heart",
  values: "coin",
  mate1: "crown",
  special: "star",
  fork: "trophy",
};

interface LessonStripProps {
  activeLesson: LessonId;
  /** One entry per lesson: null when unlocked, else what it requires. */
  locks: readonly (string | null)[];
  onSelectLesson: (id: LessonId) => void;
}

/** The lessons as a strip of piece buttons; the open lesson shows its name. */
const LessonStrip = memo(function LessonStrip({ activeLesson, locks, onSelectLesson }: LessonStripProps) {
  return (
    <nav aria-label="Lessons" className="shrink-0">
      <ul className="flex flex-wrap gap-1">
        {LESSON_IDS.map((id, i) => {
          const content = LESSON_CONTENT[id];
          const requirement = locks[i];
          const locked = requirement !== null;
          const active = id === activeLesson;
          const badge = LESSON_BADGES[id];
          return (
            <li key={id}>
              <button
                type="button"
                className={`ig-btn ig-tr-chip ${active ? "ig-btn-brass" : ""}`}
                aria-current={active ? "true" : undefined}
                aria-disabled={locked ? true : undefined}
                data-tutorial={id === "rook" ? TUTORIAL_ANCHOR.rookLesson : undefined}
                aria-label={locked ? `${content.name}, locked: ${requirement}` : content.name}
                title={locked ? requirement : content.name}
                onClick={() => {
                  if (!locked && !active) onSelectLesson(id);
                }}
              >
                <span className="ig-tr-chip-art" aria-hidden="true">
                  <PieceSprite type={lessonPieceType(id)} color="w" scale={1} />
                  {locked ? (
                    <Icon name="lock" scale={1} className="ig-tr-chip-badge" />
                  ) : badge ? (
                    <Icon name={badge} scale={1} className="ig-tr-chip-badge" />
                  ) : null}
                </span>
                {active ? <span>{content.name}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
});

/** The prompt with every ★ drawn as the star sprite of the board; the plain text stays readable. */
const PromptText = memo(function PromptText({ text }: { text: string }) {
  const parts = text.split("★");
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {parts.map((part, i) => (
          <span key={i}>
            {i > 0 ? <Icon name="star" scale={2} className="ig-tr-inline-icon" /> : null}
            {part}
          </span>
        ))}
      </span>
    </>
  );
});

/** Flame size (CSS pixels per sprite pixel) for a streak: it grows in steps and peaks at the cap. */
function flameScale(combo: ComboInfo): number {
  if (combo.streak <= 0) return 2;
  if (combo.atCap || combo.streak >= 8) return 4;
  return combo.streak >= 3 ? 3 : 2;
}

interface ComboFlameProps {
  combo: ComboInfo;
  /** Counts lost combos: a new value plays the "puffs out" animation. */
  breaks: number;
  flameRef: RefObject<HTMLSpanElement | null>;
}

const ComboFlame = memo(function ComboFlame({ combo, breaks, flameRef }: ComboFlameProps) {
  const lit = combo.streak > 0;
  const scale = flameScale(combo);
  const step = Math.floor(combo.multiplier + 1e-9);
  return (
    <div className="ig-tr-anim flex items-end gap-3" data-testid="combo">
      <span ref={flameRef} className="ig-tr-flame-box" aria-hidden="true" data-lit={lit ? "" : undefined} data-scale={scale}>
        {lit ? (
          <span key={`lit-${scale}`} className={`ig-tr-flame ${combo.atCap ? "ig-tr-flame-max" : ""}`}>
            <Icon name="flame" scale={scale} />
          </span>
        ) : (
          <span className="ig-tr-flame-cold">
            <Icon name="flame" scale={2} />
          </span>
        )}
        {!lit && breaks > 0 ? (
          <span key={`out-${breaks}`} className="ig-tr-flame-out" data-testid="combo-break">
            <Icon name="flame" scale={3} />
          </span>
        ) : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[15px] font-semibold text-muted">Combo</span>
          <span
            key={`${combo.multiplier}-${step}`}
            className={`ig-tr-combo-value ${lit ? "ig-tr-pop text-brass" : "text-muted"}`}
            data-testid="combo-value"
          >
            {formatMultiplier(combo.multiplier)}
            {combo.atCap ? <span className="ml-1 text-[15px] text-bad">MAX</span> : null}
          </span>
        </div>
        <ProgressBar value={combo.fraction} label="Combo" color="#ff9a3c" />
      </div>
    </div>
  );
});

interface SpeedMeterProps {
  /** Restarts the meter. */
  serial: number;
  running: boolean;
  /** Hint used or a mistake made: no speed grade for this exercise. */
  off: boolean;
}

/**
 * The speed bonus as a draining bar: the brass part is "Brilliant !!", the green part "Great !".
 * One CSS animation per exercise, paused with the game; it only shows what the clock in the
 * panel measures.
 */
const SpeedMeter = memo(function SpeedMeter({ serial, running, off }: SpeedMeterProps) {
  const [great, brilliant] = GRADE_WINDOWS_MS;
  const style = {
    "--speed-ms": `${great}ms`,
    "--speed-split": `${Math.round((1 - brilliant / great) * 100)}%`,
    animationPlayState: running ? "running" : "paused",
  } as CSSProperties;
  return (
    <div className="ig-tr-anim flex items-center gap-2" data-testid="speed-meter" data-off={off ? "" : undefined}>
      <Icon name="hourglass" scale={2} className={off ? "opacity-40" : ""} />
      <div className={`ig-tr-speed ${off ? "ig-tr-speed-off" : ""}`} aria-hidden="true">
        {off ? null : <span key={serial} className="ig-tr-speed-fill" style={style} />}
        <span className="ig-tr-speed-mark ig-tr-speed-great">!</span>
        <span className="ig-tr-speed-mark ig-tr-speed-brilliant">!!</span>
      </div>
      <span className="sr-only">
        {off
          ? "No speed bonus for this exercise."
          : `Speed bonus: ${formatMultiplier(gradeMultiplier(2))} within ${brilliant / 1000} s, ${formatMultiplier(gradeMultiplier(1))} within ${great / 1000} s.`}
      </span>
    </div>
  );
});

export function TrainingPanel({
  state,
  dispatch,
  activeLesson,
  onSelectLesson,
  paused,
  background = false,
  seed,
  onExercise,
}: TrainingPanelProps) {
  const fx = useFx();
  const beats = useBeats();
  const rngRef = useRef<Rng | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const flameRef = useRef<HTMLSpanElement>(null);
  const nextTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const floatTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const floatKey = useRef(0);
  const serial = useRef(0);
  const motionId = useRef(0);
  /** Time of the last manual board input (pauses the Analysis Engine). */
  const lastInput = useRef(0);
  /** Time of the last solve: a click right after it does not skip the reveal. */
  const solvedAt = useRef(0);
  /** Answer clock: time the current exercise has been answerable, without pauses. */
  const clock = useRef<{ active: number; since: number | null }>({ active: 0, since: null });
  const pausedRef = useRef(true);
  /** Hidden behind another mode: no stamps are cleared (they belong to the shown mode). */
  const backgroundRef = useRef(background);

  const [session, setSession] = useState<Session | null>(null);
  const [shake, setShake] = useState(0);
  const [breaks, setBreaks] = useState(0);
  const [float, setFloat] = useState<{ key: number; amount: number } | null>(null);
  const [engineActive, setEngineActive] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const introPending = !state.introSeen.includes(activeLesson);
  const cardOpen = !paused && !background && (introPending || notesOpen);
  const inputPaused = paused || background || cardOpen;
  // In the background the open notes do not stop the engine (they are not shown); an unseen
  // lesson still waits for its card, as on the stage.
  const engineOn = hasEngine(state) && !paused && !(background ? introPending : cardOpen);

  // Hidden: effects still on their way (coins to the top bar, stamps on the board) would start
  // from an invisible board, so they are dropped (the rewards were dispatched already), and the
  // board's stamps go, as when the panel was unmounted.
  const dropEffects = useEffectEvent(() => {
    beats.clear();
    fx.clearStamps();
  });
  useLayoutEffect(() => {
    backgroundRef.current = background;
    if (background) dropEffects();
  }, [background]);

  // The answer clock stands still while the game is paused or a lesson card is open.
  useEffect(() => {
    const c = clock.current;
    const now = Date.now();
    pausedRef.current = inputPaused;
    if (inputPaused) {
      if (c.since !== null) c.active += now - c.since;
      c.since = null;
    } else if (c.since === null) {
      c.since = now;
    }
  }, [inputPaused]);

  function elapsedMs(): number {
    const c = clock.current;
    return c.active + (c.since !== null ? Date.now() - c.since : 0);
  }

  // A new exercise whenever the lesson changes (and on mount). The RNG lives for the panel's life.
  useEffect(() => {
    rngRef.current ??= mulberry32(seed ?? Date.now());
    const ex = generateExercise(activeLesson, rngRef.current);
    serial.current += 1;
    clock.current = { active: 0, since: pausedRef.current ? null : Date.now() };
    setSession(freshSession(ex, serial.current));
    return () => {
      clearTimeout(nextTimer.current);
      if (backgroundRef.current) {
        beats.clear();
        return;
      }
      beats.skip();
      // Another lesson: the old exercise's stamps go with it.
      fx.clearStamps();
    };
  }, [activeLesson, seed, beats, fx]);

  useEffect(() => () => clearTimeout(floatTimer.current), []);

  const exercise = session?.ex;
  const emitExercise = useEffectEvent((ex: Exercise) => onExercise?.(ex));
  useEffect(() => {
    if (exercise) emitExercise(exercise);
  }, [exercise]);

  /** The next exercise: a clean board, no feedback (and no stamps) from the last one. */
  function loadNext(lessonId: LessonId) {
    if (!backgroundRef.current) fx.clearStamps();
    rngRef.current ??= mulberry32(seed ?? Date.now());
    const ex = generateExercise(lessonId, rngRef.current);
    serial.current += 1;
    clock.current = { active: 0, since: pausedRef.current ? null : Date.now() };
    setSession(freshSession(ex, serial.current));
  }

  function scheduleNext(lessonId: LessonId) {
    clearTimeout(nextTimer.current);
    nextTimer.current = setTimeout(() => loadNext(lessonId), NEXT_EXERCISE_MS);
  }

  /** Ends the reveal now (a click or key during it): rewards still land, the next exercise shows. */
  function skipAhead(lessonId: LessonId) {
    clearTimeout(nextTimer.current);
    beats.skip();
    loadNext(lessonId);
  }

  function isReduced(): boolean {
    return state.settings.reducedMotion || prefersReducedMotion();
  }

  function noteInput() {
    lastInput.current = Date.now();
    setEngineActive(false);
  }

  function showReveal(ex: Exercise, reveal: Reveal, feedback: Feedback) {
    setSession((s) => (s && s.ex === ex ? { ...s, selected: null, reveal, feedback, wobble: null, badRing: null } : s));
    solvedAt.current = Date.now();
    scheduleNext(ex.lessonId);
  }

  function solveByHand(s: Session, move: Move, message: string) {
    const { ex } = s;
    const { settings } = state;
    const reduced = isReduced();
    // The grade and the reward are worked out with the same options the reducer gets.
    const grade: SolveGrade | undefined = s.hinted ? undefined : gradeFor(elapsedMs());
    const amount = manualReward(state, ex.lessonId, { hinted: s.hinted, grade });
    const combo = comboInfo(state);
    const comboAfter = s.hinted ? combo.multiplier : comboMultiplier(state, state.combo + 1);
    const comboStep = Math.floor(comboAfter + 1e-9);
    const comboUp = comboStep > Math.floor(combo.multiplier + 1e-9);
    dispatch(
      s.hinted
        ? { type: "solve", lessonId: ex.lessonId, hinted: true }
        : { type: "solve", lessonId: ex.lessonId, hinted: false, grade },
    );
    playSfx("correct", settings);

    motionId.current += 1;
    const reveal = revealMove(ex, move, "good", true, motionId.current);
    const event = reveal.motion?.event ?? null;
    const tags: FeedbackTag[] = [];
    const gradeTag = GRADE_TAGS[grade ?? 0];
    if (gradeTag) tags.push(gradeTag);
    if (reduced) {
      // Without motion there are no stamps: what happened is said in words instead.
      if (event) for (const text of moveStamps(event)) tags.push({ text, tone: "info" });
      if (comboUp) tags.push({ text: `Combo ${formatMultiplier(comboStep)}`, tone: "brass" });
    }
    showReveal(ex, reveal, { tone: "good", text: message, tags });

    const root = boardRef.current;
    const graded = !reduced && (grade ?? 0) > 0;
    if (event) showMove({ fx, beats, root, event, settings, reduced, graded });
    const land = landingMs(reduced);
    const pitch = Math.round(combo.fraction * COMBO_PITCH_STEPS);
    // Kept beats: a skipped reveal still pays out on screen.
    beats.at(
      land,
      () => {
        const at = squarePoint(root, move.to);
        if (!at) return;
        fx.floatText(at, `+${formatNumber(amount)}`, "brass");
        fx.coins(at, INSIGHT_TARGET, s.hinted ? HINTED_COINS : GRADE_COINS[grade ?? 0], {
          onLand: (i) => playSfx("coin", settings, { step: pitch + i }),
        });
        // The grade stamp sits on an edge of the board, clear of the move and the next exercise.
        const edge = stampSpot(root, event, "grade", hasMoveStamp(event));
        if (grade === 2) {
          playSfx("brilliant", settings);
          fx.burst(at, "sparkle", { count: 28 });
          fx.burst(at, "coin");
          if (edge && !reduced) fx.stamp(edge, "BRILLIANT !!", "brass");
        } else if (grade === 1 && edge && !reduced) {
          fx.stamp(edge, "GREAT !", "good");
        }
      },
      true,
    );
    if (comboUp) {
      beats.at(
        land + 140,
        () => {
          playSfx("combo", settings);
          const flame = flameRef.current;
          if (flame && !reduced) fx.stamp(flame, `COMBO ${formatMultiplier(comboStep)}`, "brass");
          if (flame) fx.burst(flame, "sparkle", { count: 12, colors: ["#ff9a3c", "#ffc94a", "#ffe58a"] });
        },
        true,
      );
    }
  }

  function answerWrong(s: Session, to: number, message: string) {
    const { ex } = s;
    const { settings } = state;
    dispatch({ type: "mistake" });
    playSfx("wrong", settings);
    setShake((n) => n + 1);
    const at = squarePoint(boardRef.current, to);
    if (at) fx.burst(at, "puffRed");
    if (state.combo > 0) {
      // The streak is gone: the flame puffs out.
      setBreaks((n) => n + 1);
      beats.at(140, () => playSfx("comboBreak", settings), true);
      const flame = flameRef.current;
      if (flame) {
        fx.burst(flame, "puffRed", { colors: ["#b9a9c9", "#51426a", "#fff4dc"], count: 12 });
        fx.floatText(flame, "Combo lost", "bad");
      }
    }
    setSession((cur) => {
      if (!cur || cur.ex !== ex) return cur;
      const selected = cur.hintShown ? ex.solutions[0].from : autoSelect(ex);
      const shaken = s.selected ?? selected;
      return {
        ...cur,
        hinted: true,
        selected,
        feedback: { tone: "bad", text: message, tags: [] },
        wobble: shaken !== null ? { square: shaken, n: (cur.wobble?.n ?? 0) + 1 } : null,
        badRing: { square: to, tone: "bad" },
      };
    });
  }

  function handleSquare(sq: number) {
    if (!session || background) return;
    if (session.reveal) {
      // A second click skips to the next exercise (not the tail of a double click).
      if (Date.now() - solvedAt.current < SKIP_GUARD_MS) return;
      noteInput();
      skipAhead(session.ex.lessonId);
      return;
    }
    noteInput();
    const piece = session.ex.position.board[sq];
    if (piece && piece.color === "w") {
      setSession((s) =>
        s && s.ex === session.ex ? { ...s, selected: s.selected === sq ? null : sq, badRing: null } : s,
      );
      return;
    }
    if (session.selected === null) return;
    const from = session.selected;
    const result = checkAnswer(session.ex, { from, to: sq });
    if (result.correct) solveByHand(session, solutionFor(session.ex, from, sq), result.message);
    else answerWrong(session, sq, result.message);
  }

  function hint() {
    if (!session || session.reveal || background) return;
    noteInput();
    setSession((s) =>
      s && s.ex === session.ex
        ? { ...s, hinted: true, hintShown: true, selected: s.ex.solutions[0].from, badRing: null }
        : s,
    );
  }

  // Stable click handler for the memoised board; it always runs the latest `handleSquare`.
  const handleRef = useRef(handleSquare);
  useLayoutEffect(() => {
    handleRef.current = handleSquare;
  });
  const onSquareClick = useCallback((sq: number) => handleRef.current(sq), []);

  // Analysis Engine: demonstrates the first solution when the board was left alone long enough.
  // The quiet form of a solve: the move, a soft sound, one coin, a small "+N" by the reward.
  const onEngineTick = useEffectEvent(() => {
    if (!session || session.reveal) return;
    if (Date.now() - lastInput.current < ENGINE_PAUSE_MS) return;
    const { ex } = session;
    const move = ex.solutions[0];
    const amount = manualRewardPreview(state, ex.lessonId).engine;
    const reduced = isReduced();
    dispatch({ type: "solve", lessonId: ex.lessonId, source: "engine" });
    setEngineActive(true);
    motionId.current += 1;
    const reveal = revealMove(ex, move, "good", true, motionId.current);
    showReveal(ex, reveal, { tone: "good", text: checkAnswer(ex, move).message, tags: [] });
    // Hidden behind another mode: the solve and the next exercise only, no sound, no effects.
    if (background) return;

    const root = boardRef.current;
    const event = reveal.motion?.event;
    if (event) showMove({ fx, beats, root, event, settings: state.settings, light: true, reduced });
    beats.at(
      landingMs(reduced),
      () => {
        const at = squarePoint(root, move.to);
        if (at) fx.coins(at, INSIGHT_TARGET, 1, { pulse: false });
      },
      true,
    );
    floatKey.current += 1;
    setFloat({ key: floatKey.current, amount });
    clearTimeout(floatTimer.current);
    floatTimer.current = setTimeout(() => setFloat(null), FLOAT_MS);
  });
  useEffect(() => {
    if (!engineOn) return;
    const id = setInterval(() => onEngineTick(), ENGINE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [engineOn]);

  // Keyboard: H hint, N lesson notes; Enter or Space skips the reveal after a solve.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTypingTarget(e.target)) return;
    const key = e.key.toLowerCase();
    if (key === "h") {
      e.preventDefault();
      hint();
    } else if (key === "n") {
      e.preventDefault();
      setNotesOpen(true);
    } else if ((key === "enter" || key === " ") && session?.reveal) {
      // On a button the key is a click already (a board square skips through `handleSquare`).
      if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
      if (Date.now() - solvedAt.current < SKIP_GUARD_MS) return;
      e.preventDefault();
      noteInput();
      skipAhead(session.ex.lessonId);
    }
  });
  useEffect(() => {
    if (inputPaused) return;
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [inputPaused]);

  // Learning mode (SPEC §12.5): a movement lesson at mastery 0 shows the selected piece's legal
  // squares for free, the way the Hint shows them, without making the solve hinted.
  const learning = learningMode(state, activeLesson);

  const view = useMemo(() => {
    if (!session) return null;
    const { ex, reveal, hintShown, selected, serial: setKey } = session;
    if (reveal) {
      return { ...reveal, markers: ex.markers, selected: null, pulse: null, wobble: null, setKey };
    }
    const hintFrom = hintShown ? ex.solutions[0].from : null;
    const shownFrom = hintFrom ?? (learning ? selected : null);
    return {
      position: ex.position,
      markers: ex.markers,
      selected,
      lastMove: null,
      dots: shownFrom !== null ? legalTargets(ex, shownFrom) : NO_SQUARES,
      ring: session.badRing,
      pulse: hintFrom,
      motion: null,
      wobble: session.wobble,
      setKey,
    };
  }, [session, learning]);

  function closeCard() {
    if (introPending) dispatch({ type: "markIntroSeen", lessonId: activeLesson });
    setNotesOpen(false);
  }

  const lockKey = LESSON_IDS.map((id) => lessonStatus(state, id).requirement ?? "").join("|");
  const locks = useMemo(() => lockKey.split("|").map((r) => (r === "" ? null : r)), [lockKey]);

  const preview = manualRewardPreview(state, activeLesson);
  const reward = session?.hinted ? preview.hinted : preview.normal;
  const combo = comboInfo(state);
  const mastery = masteryProgress(state, activeLesson);
  const toHire = Math.max(0, mastery.nextAt - mastery.points);
  const masteryText = `${formatNumber(mastery.points)} / ${formatNumber(mastery.nextAt)}`;
  const masteryHint =
    mastery.level === 0 ? `${formatNumber(toHire)} more ${toHire === 1 ? "solve" : "solves"} to hire students` : undefined;
  const feedback = session?.feedback ?? null;
  const engineShown = engineOn && engineActive;
  const speedRunning = !inputPaused && !!session && !session.reveal;

  return (
    <section aria-label="Training" className="flex h-full min-h-0 flex-col gap-2.5">
      <LessonStrip activeLesson={activeLesson} locks={locks} onSelectLesson={onSelectLesson} />

      {/* Below lg: one stacked column (prompt, board, feedback, footer, via `order`).
          From lg: the board on the left, the info column on the right. */}
      <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4">
        <div className="order-2 flex w-full justify-center lg:order-none lg:min-h-0 lg:min-w-0 lg:flex-1 lg:justify-start lg:[container-type:size]">
          <div
            ref={boardRef}
            className="ig-tr-boardbox"
            data-testid="board-frame"
            data-tutorial={TUTORIAL_ANCHOR.board}
          >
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
                motion={view.motion}
                wobble={view.wobble}
                setKey={view.setKey}
                onSquareClick={onSquareClick}
                label="Training board"
              />
            ) : (
              <Board position={EMPTY_POSITION} label="Training board" />
            )}
          </div>
        </div>

        <div
          className="ig-tr-info contents lg:flex lg:shrink-0 lg:flex-col lg:gap-2.5"
          data-tutorial={TUTORIAL_ANCHOR.lessonInfo}
        >
          <div className="order-1 flex flex-col gap-2 lg:order-none">
            <p className="ig-tr-prompt" data-testid="prompt">
              {session ? <PromptText text={session.ex.prompt} /> : "\u00a0"}
            </p>
            {learning ? (
              <p
                className="rounded-[6px] border-[3px] border-ink bg-info px-2 pt-0.5 pb-1 text-[15px] leading-snug font-semibold text-[#06213a]"
                data-testid="learning-mode"
              >
                Learning mode: legal squares are shown.{" "}
                <span className="whitespace-nowrap tabular-nums">
                  {formatNumber(toHire)} more {toHire === 1 ? "solve" : "solves"} until it ends
                </span>
              </p>
            ) : null}
            <div className="flex items-end gap-2.5">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="relative flex items-center gap-1.5 self-start text-[17px] font-semibold text-brass tabular-nums">
                  <Icon name="insight" scale={2} />
                  <span data-testid="reward-preview">+{formatNumber(reward)} Insight</span>
                  {float ? (
                    <span
                      key={float.key}
                      aria-hidden="true"
                      className="ig-float-up pointer-events-none absolute top-0 left-full ml-2 text-[17px] font-semibold whitespace-nowrap text-brass tabular-nums"
                    >
                      +{formatNumber(float.amount)}
                    </span>
                  ) : null}
                </span>
                {engineShown ? (
                  <span className="ig-tr-engine">Analysis Engine demonstrating</span>
                ) : session ? (
                  <SpeedMeter serial={session.serial} running={speedRunning} off={session.hinted} />
                ) : null}
              </div>
              <span
                key={feedback ? `${session?.serial}-${feedback.tone}-${shake}` : "idle"}
                className={`ig-tr-anim ig-tr-coach ${feedback ? (feedback.tone === "good" ? "ig-tr-coach-yes" : "ig-tr-coach-no") : ""}`}
                aria-hidden="true"
              >
                <Character
                  character="coach"
                  mood={feedback ? (feedback.tone === "good" ? "happy" : "sad") : "idle"}
                  scale={2}
                />
              </span>
            </div>
          </div>

          <div className="ig-tr-bubble order-3 lg:order-none">
            <p aria-live="polite" className={`ig-tr-feedback ${feedback?.tone === "bad" ? "text-bad" : "text-good"}`}>
              {feedback?.tags.map((tag) => (
                <Fragment key={tag.text}>
                  <span className={`ig-tr-tag ${TAG_CLASSES[tag.tone]}`} data-testid="feedback-tag">
                    {tag.text}
                  </span>{" "}
                </Fragment>
              ))}
              {feedback?.text ?? ""}
            </p>
            {feedback ? null : (
              <p className="ig-tr-tip" data-testid="coach-tip">
                <span className="font-semibold text-brass">Tip: </span>
                {LESSON_CONTENT[activeLesson].tip}
              </p>
            )}
          </div>

          <div className="order-4 flex flex-col gap-2.5 lg:order-none lg:mt-auto">
            {/* Learning mode needs the room for its banner: the combo keeps counting, unseen. */}
            {learning ? null : <ComboFlame combo={combo} breaks={breaks} flameRef={flameRef} />}
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-[15px]" title={masteryHint}>
                <span className="font-semibold text-muted">Mastery {mastery.level}</span>
                <span className="text-right text-muted tabular-nums">{masteryText}</span>
              </div>
              <ProgressBar value={mastery.fraction} label="Mastery" />
            </div>
            <div className="grid grid-cols-2 gap-2 pb-1">
              <Button size="sm" onClick={hint} aria-keyshortcuts="H" disabled={!session} title="Hint (H): pays half">
                Hint
              </Button>
              <Button size="sm" onClick={() => setNotesOpen(true)} aria-keyshortcuts="N" title="Lesson notes (N)">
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
