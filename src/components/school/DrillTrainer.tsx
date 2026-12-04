"use client";

// Drill chapters (safety, tactics, mates, principles): a prompt, the board, the answer by moving a
// piece, the same feedback and effects as the lesson screen. A mate in two plays Black's reply and
// then asks for the mating move; it is paid once at the end.
import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Icon } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { useBeats } from "@/components/training/beats";
import { Board, squarePoint, type BoardRing, type BoardWobble } from "@/components/training/Board";
import { NEXT_EXERCISE_MS, SKIP_GUARD_MS, isTypingTarget } from "@/components/training/exercise";
import { moveStamps } from "@/components/training/motion";
import { hasMoveStamp, landingMs, showMove, stampSpot } from "@/components/training/moveShow";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import type { Move } from "@/lib/chess";
import {
  GRADE_WINDOWS_MS,
  chapterReward,
  formatMultiplier,
  formatNumber,
  gradeFor,
  gradeMultiplier,
  type GameAction,
  type GameState,
  type SolveGrade,
} from "@/lib/game";
import type { Rng } from "@/lib/puzzles";
import {
  CHAPTERS,
  PRINCIPLES,
  checkDrillAnswer,
  continueDrill,
  generateDrill,
  type Drill,
  type DrillChapterId,
  type DrillContinuation,
} from "@/lib/school";
import { playSfx } from "@/lib/sfx";
import { Coach, payout, type Feedback, type FeedbackTag } from "./parts";
import { NO_SQUARES, moveView, onlyMover, replyDelay, sanOf, type MoveView } from "./view";

export interface DrillTrainerProps {
  chapterId: DrillChapterId;
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** No input, no keys, the answer clock stands still. */
  paused: boolean;
  rng: Rng;
  /** Makes each new drill. Default `generateDrill(chapterId, rng)`; tests force a kind. */
  generate?: (rng: Rng) => Drill;
  /** Test hook: called with every drill shown (both steps of a mate in two). */
  onDrill?: (drill: Drill) => void;
}

/** Coins that fly for a solve, by speed grade; a hinted solve sends `HINTED_COINS`. */
const GRADE_COINS: readonly number[] = [3, 5, 8];
const HINTED_COINS = 2;

const GRADE_TAGS: readonly (FeedbackTag | null)[] = [
  null,
  { text: `Great ! ${formatMultiplier(gradeMultiplier(1))}`, tone: "good" },
  { text: `Brilliant !! ${formatMultiplier(gradeMultiplier(2))}`, tone: "brass" },
];

interface Session {
  /** The drill on the board (the second step of a mate in two replaces the first). */
  drill: Drill;
  /** Counts the drills: restarts the pieces' entrance and the speed meter. */
  serial: number;
  selected: number | null;
  /** Hint used or a mistake made in any step: the solve is dispatched as hinted. */
  hinted: boolean;
  /** 0 none, 1 the piece is shown, 2 the target too. */
  hintLevel: 0 | 1 | 2;
  /** The last move on the board (the answer, or Black's reply of a mate in two). */
  shown: MoveView | null;
  /** Mate in two: the first move is right, Black's reply comes next. */
  reply: DrillContinuation | null;
  /** Solved: the next drill is on its way. */
  done: boolean;
  feedback: Feedback | null;
  wobble: BoardWobble | null;
  ring: BoardRing | null;
}

function freshSession(drill: Drill, serial: number): Session {
  return {
    drill,
    serial,
    selected: onlyMover(drill.position, "w"),
    hinted: false,
    hintLevel: 0,
    shown: null,
    reply: null,
    done: false,
    feedback: null,
    wobble: null,
    ring: null,
  };
}

interface SpeedMeterProps {
  serial: number;
  running: boolean;
  off: boolean;
}

/** The speed bonus as a draining bar (the lesson screen's meter, same classes). */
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
      <span className="sr-only">{off ? "No speed bonus for this drill." : "Speed bonus running."}</span>
    </div>
  );
});

export function DrillTrainer({ chapterId, state, dispatch, paused, rng, generate, onDrill }: DrillTrainerProps) {
  const fx = useFx();
  const beats = useBeats();
  const boardRef = useRef<HTMLDivElement>(null);
  const nextTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const motionId = useRef(0);
  const serial = useRef(1);
  const solvedAt = useRef(0);
  /** Answer clock: time the drill has been answerable, without pauses and without Black's reply. */
  const clock = useRef<{ active: number; since: number | null }>({ active: 0, since: null });

  const make = useCallback((): Drill => (generate ? generate(rng) : generateDrill(chapterId, rng)), [generate, rng, chapterId]);
  const [session, setSession] = useState<Session>(() => freshSession(make(), 1));
  const [shake, setShake] = useState(0);

  const waiting = session.reply !== null;
  const clockRuns = !paused && !session.done && !waiting;

  // The clock stands still while paused, after the answer and during Black's reply.
  useEffect(() => {
    const c = clock.current;
    const now = Date.now();
    if (!clockRuns) {
      if (c.since !== null) c.active += now - c.since;
      c.since = null;
    } else if (c.since === null) {
      c.since = now;
    }
  }, [clockRuns]);

  useEffect(
    () => () => {
      clearTimeout(nextTimer.current);
      fx.clearStamps();
    },
    [fx],
  );

  const drill = session.drill;
  const emitDrill = useEffectEvent((d: Drill) => onDrill?.(d));
  useEffect(() => {
    emitDrill(drill);
  }, [drill]);

  function isReduced(): boolean {
    return state.settings.reducedMotion || prefersReducedMotion();
  }

  function elapsedMs(): number {
    const c = clock.current;
    return c.active + (c.since !== null ? Date.now() - c.since : 0);
  }

  function loadNext() {
    clearTimeout(nextTimer.current);
    fx.clearStamps();
    serial.current += 1;
    clock.current = { active: 0, since: null };
    setSession(freshSession(make(), serial.current));
  }

  function skipAhead() {
    beats.skip();
    loadNext();
  }

  /** Black's reply of a mate in two, after the first move has landed. Nothing runs while paused. */
  const playReply = useEffectEvent(() => {
    const cont = session.reply;
    if (!cont || !session.shown) return;
    const before = session.shown.position;
    motionId.current += 1;
    const shown = moveView(before, cont.reply, motionId.current);
    const event = shown.motion?.event;
    if (event) showMove({ fx, beats, root: boardRef.current, event, settings: state.settings, reduced: isReduced() });
    const san = sanOf(before, cont.reply);
    setSession((s) =>
      s.reply === cont
        ? {
            ...s,
            drill: cont.next,
            shown,
            reply: null,
            hintLevel: 0,
            selected: onlyMover(cont.next.position, "w"),
            feedback: { tone: "info", text: `Black answers ${san}. ${cont.next.prompt}` },
            ring: null,
            wobble: null,
          }
        : s,
    );
  });
  const reducedSetting = state.settings.reducedMotion;
  useEffect(() => {
    if (!waiting || paused) return;
    const id = setTimeout(() => playReply(), replyDelay(reducedSetting || prefersReducedMotion()));
    return () => clearTimeout(id);
  }, [waiting, paused, reducedSetting]);

  function solve(s: Session, move: Move, message: string) {
    const { settings } = state;
    const reduced = isReduced();
    const cont = continueDrill(s.drill, move);
    motionId.current += 1;
    const shown = moveView(s.drill.position, move, motionId.current, s.drill.markers);
    const event = shown.motion?.event ?? null;
    const root = boardRef.current;
    playSfx("correct", settings);

    if (cont) {
      // First move of a mate in two: Black answers, then the mating move is asked. Paid at the end.
      if (event) showMove({ fx, beats, root, event, settings, reduced });
      setSession((cur) =>
        cur.drill === s.drill
          ? { ...cur, shown, reply: cont, selected: null, feedback: { tone: "good", text: message }, ring: null, wobble: null }
          : cur,
      );
      return;
    }

    const grade: SolveGrade | undefined = s.hinted ? undefined : gradeFor(elapsedMs());
    const amount = chapterReward(state, { hinted: s.hinted, grade });
    const mates = s.drill.kind === "mate2" ? ({ mates: 2 } as const) : {};
    dispatch(
      s.hinted
        ? { type: "chapterSolve", chapterId, hinted: true, ...mates }
        : { type: "chapterSolve", chapterId, grade, ...mates },
    );

    const tags: FeedbackTag[] = [];
    const gradeTag = GRADE_TAGS[grade ?? 0];
    if (gradeTag) tags.push(gradeTag);
    if (reduced && event) for (const text of moveStamps(event)) tags.push({ text, tone: "info" });
    setSession((cur) =>
      cur.drill === s.drill
        ? { ...cur, shown, done: true, selected: null, feedback: { tone: "good", text: message, tags }, ring: { square: move.to, tone: "good" }, wobble: null }
        : cur,
    );
    solvedAt.current = Date.now();
    clearTimeout(nextTimer.current);
    nextTimer.current = setTimeout(loadNext, NEXT_EXERCISE_MS);

    const graded = !reduced && (grade ?? 0) > 0;
    if (event) showMove({ fx, beats, root, event, settings, reduced, graded });
    const land = landingMs(reduced);
    payout({ fx, beats, root, square: move.to, amount, coins: s.hinted ? HINTED_COINS : GRADE_COINS[grade ?? 0], settings, at: land });
    if (grade) {
      beats.at(
        land,
        () => {
          const edge = stampSpot(root, event, "grade", hasMoveStamp(event));
          const at = squarePoint(root, move.to);
          if (grade === 2) {
            playSfx("brilliant", settings);
            if (at) fx.burst(at, "sparkle", { count: 28 });
            if (edge && !reduced) fx.stamp(edge, "BRILLIANT !!", "brass");
          } else if (edge && !reduced) {
            fx.stamp(edge, "GREAT !", "good");
          }
        },
        true,
      );
    }
  }

  function wrong(s: Session, to: number, message: string) {
    const { settings } = state;
    dispatch({ type: "chapterMistake", chapterId });
    playSfx("wrong", settings);
    setShake((n) => n + 1);
    const at = squarePoint(boardRef.current, to);
    if (at) fx.burst(at, "puffRed");
    setSession((cur) => {
      if (cur.drill !== s.drill) return cur;
      const hintFrom = cur.hintLevel > 0 ? cur.drill.solutions[0].from : null;
      const selected = hintFrom ?? onlyMover(cur.drill.position, "w");
      const shaken = s.selected ?? selected;
      return {
        ...cur,
        hinted: true,
        selected,
        feedback: { tone: "bad", text: message },
        wobble: shaken !== null ? { square: shaken, n: (cur.wobble?.n ?? 0) + 1 } : null,
        ring: { square: to, tone: "bad" },
      };
    });
  }

  function handleSquare(sq: number) {
    if (paused) return;
    const s = session;
    if (s.done) {
      // A click during the short beat after a solve skips to the next drill (not a double click's tail).
      if (Date.now() - solvedAt.current >= SKIP_GUARD_MS) skipAhead();
      return;
    }
    if (s.reply) return;
    const piece = s.drill.position.board[sq];
    if (piece && piece.color === "w") {
      setSession((cur) => (cur.drill === s.drill ? { ...cur, selected: cur.selected === sq ? null : sq, ring: null } : cur));
      return;
    }
    if (s.selected === null) return;
    const from = s.selected;
    const result = checkDrillAnswer(s.drill, { from, to: sq });
    if (result.correct) {
      const move = s.drill.solutions.find((m) => m.from === from && m.to === sq) ?? { from, to: sq };
      solve(s, move, result.message);
    } else {
      wrong(s, sq, result.message);
    }
  }

  function hint() {
    if (paused || session.done || session.reply) return;
    setSession((s) => {
      if (s.done || s.reply) return s;
      const level = s.hintLevel === 0 ? 1 : 2;
      return { ...s, hinted: true, hintLevel: level, selected: s.drill.solutions[0].from, ring: null };
    });
  }

  const handleRef = useRef(handleSquare);
  useLayoutEffect(() => {
    handleRef.current = handleSquare;
  });
  const onSquareClick = useCallback((sq: number) => handleRef.current(sq), []);

  // H: hint. Enter or Space skips the beat after a solve.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTypingTarget(e.target)) return;
    const key = e.key.toLowerCase();
    if (key === "h") {
      e.preventDefault();
      hint();
    } else if ((key === "enter" || key === " ") && session.done) {
      if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
      if (Date.now() - solvedAt.current < SKIP_GUARD_MS) return;
      e.preventDefault();
      skipAhead();
    }
  });
  useEffect(() => {
    if (paused) return;
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [paused]);

  const solution = drill.solutions[0];
  const after = session.done || waiting;
  const position = after && session.shown ? session.shown.position : drill.position;
  const pulse = after ? null : session.hintLevel === 2 ? solution.to : session.hintLevel === 1 ? solution.from : null;
  const highlights = !after && session.hintLevel === 2 ? [solution.from] : NO_SQUARES;
  const reward = chapterReward(state, { hinted: session.hinted });
  const openingName = drill.kind === "principle" ? PRINCIPLES.find((p) => p.id === drill.principleId)?.name : undefined;
  const stepChip = drill.kind === "mate2" ? (drill.step === 2 ? "Mate in two · move 2" : "Mate in two · move 1") : null;

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4">
      <div className="order-2 flex w-full justify-center lg:order-none lg:min-h-0 lg:min-w-0 lg:flex-1 lg:justify-start lg:[container-type:size]">
        <div ref={boardRef} className="ig-tr-boardbox" data-testid="board-frame">
          <Board
            position={position}
            markers={drill.markers}
            selected={after ? null : session.selected}
            lastMove={session.shown?.lastMove ?? null}
            ring={session.ring}
            highlights={highlights}
            pulse={pulse}
            shake={shake}
            motion={session.shown?.motion ?? null}
            wobble={session.wobble}
            setKey={session.serial}
            onSquareClick={onSquareClick}
            label="Master Class board"
          />
        </div>
      </div>

      <div className="ig-tr-info ig-sc-info contents lg:flex lg:shrink-0 lg:flex-col lg:gap-2.5">
        <div className="order-1 flex flex-col gap-2 lg:order-none">
          {openingName || stepChip ? (
            <div className="flex flex-wrap gap-2">
              {openingName ? <Chip tone="info">{openingName}</Chip> : null}
              {stepChip ? <Chip tone="brass">{stepChip}</Chip> : null}
            </div>
          ) : null}
          <p className="ig-tr-prompt" data-testid="prompt">
            {drill.prompt}
          </p>
          <span className="flex items-center gap-1.5 self-start text-[17px] font-semibold text-brass tabular-nums">
            <Icon name="insight" scale={2} />
            <span data-testid="reward-preview">+{formatNumber(reward)} Insight</span>
          </span>
          <SpeedMeter serial={session.serial} running={clockRuns} off={session.hinted} />
        </div>

        <div className="order-3 lg:order-none lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
          <Coach feedback={session.feedback} tip={CHAPTERS[chapterId].tip} beat={`${session.serial}-${shake}-${session.done}`} compact />
        </div>

        <div className="order-4 grid grid-cols-1 gap-2 pb-1 lg:order-none lg:mt-auto">
          <Button size="sm" onClick={hint} aria-keyshortcuts="H" disabled={session.done || waiting} title="Hint (H): pays half">
            {session.hintLevel === 1 ? "Hint: show the square" : "Hint"}
          </Button>
        </div>
      </div>
    </div>
  );
}
