"use client";

// Line chapters (italian, e4e5, qgd): the opening lines of the chapter played on the board. A line
// is first played in "learn" (the move is shown with its idea), then in "recall" (no help; a wrong
// move restarts the line). A round is every line played clean in recall; it lives in this
// component's state only.
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { useBeats } from "@/components/training/beats";
import { Board, squarePoint, type BoardRing, type BoardWobble } from "@/components/training/Board";
import { showMove } from "@/components/training/moveShow";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import type { Move } from "@/lib/chess";
import { chapterReward, chapterStatus, formatNumber, type GameAction, type GameState } from "@/lib/game";
import {
  CHAPTERS,
  OPENINGS,
  applyPlayerMove,
  autoReply,
  expectedMove,
  isLineDone,
  isPlayerTurn,
  lineMoves,
  linePositions,
  startLine,
  type LineRun,
  type OpeningId,
} from "@/lib/school";
import { playSfx } from "@/lib/sfx";
import { Coach, celebrateRound, type Feedback } from "./parts";
import { NEXT_LINE_MS, NO_SQUARES, REPLY_MS, legalMove, moveView, replyDelay, sanOf, targetsFrom, type MoveView } from "./view";

export type LineMode = "learn" | "recall";

/** Key of a line in the "learned this session" set. */
export function lineKey(openingId: OpeningId, lineIndex: number): string {
  return `${openingId}:${lineIndex}`;
}

/** After a wrong recall move the line starts again after this beat. */
export const RESTART_MS = 900;

export interface LineTrainerProps {
  openingId: OpeningId;
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** No input, no keys, no opponent moves. */
  paused: boolean;
  /** Lines completed in learn mode this session (`lineKey`). */
  learned: ReadonlySet<string>;
  onLearned: (key: string) => void;
}

type Phase = "play" | "restart" | "next";

interface LineSession {
  lineIndex: number;
  run: LineRun;
  mode: LineMode;
  phase: Phase;
  /** With phase "next": the line that comes next and its mode. */
  next: { lineIndex: number; mode: LineMode } | null;
  shown: MoveView | null;
  selected: number | null;
  feedback: Feedback | null;
  wobble: BoardWobble | null;
  ring: BoardRing | null;
  /** Counts the runs: the pieces pop in again on a new run. */
  serial: number;
}

function startSession(openingId: OpeningId, lineIndex: number, mode: LineMode, serial: number, feedback: Feedback | null = null): LineSession {
  return {
    lineIndex,
    run: startLine(openingId, lineIndex),
    mode,
    phase: "play",
    next: null,
    shown: null,
    selected: null,
    feedback,
    wobble: null,
    ring: null,
    serial,
  };
}

/** The moves of a line in notation, ply by ply. */
function lineSans(openingId: OpeningId, lineIndex: number): string[] {
  const positions = linePositions(openingId, lineIndex);
  return lineMoves(openingId, lineIndex).map((m, i) => sanOf(positions[i], m));
}

export function LineTrainer({ openingId, state, dispatch, paused, learned, onLearned }: LineTrainerProps) {
  const fx = useFx();
  const beats = useBeats();
  const boardRef = useRef<HTMLDivElement>(null);
  const motionId = useRef(0);
  const serial = useRef(1);
  const opening = OPENINGS[openingId];
  const lineCount = opening.lines.length;
  const progress = chapterStatus(state, openingId).progress;

  function modeFor(lineIndex: number): LineMode {
    return progress >= 1 || learned.has(lineKey(openingId, lineIndex)) ? "recall" : "learn";
  }

  const [session, setSession] = useState<LineSession>(() => startSession(openingId, 0, modeFor(0), 1));
  const [ticks, setTicks] = useState<boolean[]>(() => opening.lines.map(() => false));
  const [shake, setShake] = useState(0);

  useEffect(() => () => fx.clearStamps(), [fx]);

  function isReduced(): boolean {
    return state.settings.reducedMotion || prefersReducedMotion();
  }

  function newRun(lineIndex: number, mode: LineMode, feedback: Feedback | null = null) {
    serial.current += 1;
    fx.clearStamps();
    setSession(startSession(openingId, lineIndex, mode, serial.current, feedback));
  }

  /** The line has been played to its end: learn → recall of the same line; recall → a tick. */
  function finish(s: LineSession): LineSession {
    const base = { ...s, phase: "next" as const, selected: null };
    if (s.mode === "learn") {
      onLearned(lineKey(openingId, s.lineIndex));
      return {
        ...base,
        next: { lineIndex: s.lineIndex, mode: "recall" },
        feedback: { tone: "good", text: "Line learned! Now play it from memory: no help this time." },
      };
    }
    const done = ticks.map((t, i) => t || i === s.lineIndex);
    if (done.every(Boolean)) {
      const amount = chapterReward(state, { round: true });
      dispatch({ type: "chapterRound", chapterId: openingId });
      setTicks(opening.lines.map(() => false));
      celebrateRound({
        fx,
        beats,
        root: boardRef.current,
        square: s.shown?.lastMove.to ?? 27,
        amount,
        settings: state.settings,
        at: replyDelay(isReduced()),
        reduced: isReduced(),
        text: "ROUND CLEAR!",
      });
      return {
        ...base,
        next: { lineIndex: (s.lineIndex + 1) % lineCount, mode: "recall" },
        feedback: { tone: "good", text: `Round complete! Every line played clean. +${formatNumber(amount)} Insight.` },
      };
    }
    setTicks(done);
    let nextIndex = s.lineIndex;
    for (let k = 1; k <= lineCount; k++) {
      const i = (s.lineIndex + k) % lineCount;
      if (!done[i]) {
        nextIndex = i;
        break;
      }
    }
    playSfx("correct", state.settings);
    return {
      ...base,
      next: { lineIndex: nextIndex, mode: modeFor(nextIndex) },
      feedback: { tone: "good", text: "Clean! That line is ticked for this round." },
    };
  }

  /** The opponent's move, the restart after a mistake, or the next line. Nothing runs while paused. */
  const step = useEffectEvent(() => {
    const s = session;
    if (s.phase === "restart") {
      newRun(s.lineIndex, s.mode, s.feedback);
      return;
    }
    if (s.phase === "next" && s.next) {
      newRun(s.next.lineIndex, s.next.mode, s.feedback);
      return;
    }
    const reply = autoReply(s.run);
    if (!reply) return;
    motionId.current += 1;
    const shown = moveView(s.run.position, reply.move, motionId.current);
    const event = shown.motion?.event;
    if (event) showMove({ fx, beats, root: boardRef.current, event, settings: state.settings, reduced: isReduced() });
    const san = sanOf(s.run.position, reply.move);
    let next: LineSession = {
      ...s,
      run: reply.run,
      shown,
      ring: null,
      wobble: null,
      feedback: { tone: "info", text: reply.note ? `${san}: ${reply.note}` : `${opening.playerColor === "w" ? "Black" : "White"} plays ${san}.` },
    };
    if (isLineDone(reply.run)) next = finish(next);
    setSession(next);
  });

  const opponentToMove = session.phase === "play" && !isLineDone(session.run) && !isPlayerTurn(session.run);
  const waitMs =
    session.phase === "restart"
      ? RESTART_MS
      : session.phase === "next"
        ? NEXT_LINE_MS
        : opponentToMove
          ? session.run.ply === 0
            ? REPLY_MS
            : replyDelay(state.settings.reducedMotion)
          : null;
  useEffect(() => {
    if (paused || waitMs === null) return;
    const id = setTimeout(() => step(), waitMs);
    return () => clearTimeout(id);
  }, [paused, waitMs, session]);

  function playerMove(s: LineSession, move: Move) {
    const { settings } = state;
    const expected = expectedMove(s.run);
    const res = applyPlayerMove(s.run, move);
    if (res.correct) {
      motionId.current += 1;
      const shown = moveView(s.run.position, move, motionId.current);
      const event = shown.motion?.event;
      if (event) showMove({ fx, beats, root: boardRef.current, event, settings, reduced: isReduced() });
      let next: LineSession = {
        ...s,
        run: res.run,
        shown,
        selected: null,
        ring: { square: move.to, tone: "good" },
        wobble: null,
        feedback: { tone: "good", text: res.idea },
      };
      if (isLineDone(res.run)) next = finish(next);
      setSession(next);
      return;
    }
    const san = expected ? sanOf(s.run.position, expected.move) : "";
    playSfx("wrong", settings);
    setShake((n) => n + 1);
    const at = squarePoint(boardRef.current, move.to);
    if (at) fx.burst(at, "puffRed");
    const wobble = { square: move.from, n: (s.wobble?.n ?? 0) + 1 };
    if (s.mode === "learn") {
      setSession({ ...s, selected: null, wobble, ring: { square: move.to, tone: "bad" }, feedback: { tone: "bad", text: `Play ${san} here. ${res.idea}` } });
      return;
    }
    dispatch({ type: "chapterMistake", chapterId: openingId });
    setSession({
      ...s,
      phase: "restart",
      selected: null,
      wobble,
      ring: { square: move.to, tone: "bad" },
      feedback: { tone: "bad", text: `The move here is ${san}. ${res.idea} The line starts again.` },
    });
  }

  function handleSquare(sq: number) {
    const s = session;
    if (paused || s.phase !== "play" || !isPlayerTurn(s.run)) return;
    const piece = s.run.position.board[sq];
    if (piece && piece.color === opening.playerColor) {
      setSession({ ...s, selected: s.selected === sq ? null : sq, ring: null });
      return;
    }
    if (s.selected === null) return;
    const move = legalMove(s.run.position, s.selected, sq);
    if (!move) {
      setSession({ ...s, selected: null });
      return;
    }
    playerMove(s, move);
  }

  const handleRef = useRef(handleSquare);
  useLayoutEffect(() => {
    handleRef.current = handleSquare;
  });
  const onSquareClick = useCallback((sq: number) => handleRef.current(sq), []);

  function showAgain() {
    if (paused) return;
    newRun(session.lineIndex, "learn");
  }

  function pickLine(i: number) {
    if (paused) return;
    newRun(i, modeFor(i));
  }

  const sans = useMemo(() => lineSans(openingId, session.lineIndex), [openingId, session.lineIndex]);
  const { run, mode, phase, selected } = session;
  const myTurn = phase === "play" && isPlayerTurn(run);
  const expected = myTurn ? expectedMove(run) : null;
  const guide = mode === "learn" && expected ? expected.move : null;
  const highlights = guide ? [guide.from, guide.to] : NO_SQUARES;
  const pulse = guide ? (selected === guide.from ? guide.to : guide.from) : null;
  const dots = myTurn && selected !== null ? targetsFrom(run.position, selected) : NO_SQUARES;
  const line = opening.lines[session.lineIndex];
  const opponent = opening.playerColor === "w" ? "Black" : "White";
  const roundReward = chapterReward(state, { round: true });

  let prompt: string;
  if (phase === "restart") prompt = "Not that move. The line starts again from the beginning.";
  else if (phase === "next") prompt = "Line complete.";
  else if (expected && mode === "learn") prompt = `Learn: play ${sans[run.ply]}. ${expected.idea}`;
  else if (expected) prompt = "Recall: play the next move from memory.";
  else prompt = `${opponent} is about to move.`;

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4">
      <div className="order-2 flex w-full justify-center lg:order-none lg:min-h-0 lg:min-w-0 lg:flex-1 lg:justify-start lg:[container-type:size]">
        <div ref={boardRef} className="ig-tr-boardbox" data-testid="board-frame">
          <Board
            position={run.position}
            orientation={opening.playerColor === "w" ? "white" : "black"}
            selected={myTurn ? selected : null}
            lastMove={session.shown?.lastMove ?? null}
            dots={dots}
            ring={session.ring}
            highlights={highlights}
            pulse={pulse}
            shake={shake}
            motion={session.shown?.motion ?? null}
            wobble={session.wobble}
            setKey={session.serial}
            onSquareClick={onSquareClick}
            label="Opening board"
          />
        </div>
      </div>

      <div className="ig-tr-info ig-sc-info ig-sc-snug contents lg:flex lg:shrink-0 lg:flex-col lg:gap-1.5 lg:overflow-y-auto">
        <div className="order-1 flex flex-col gap-2 lg:order-none lg:gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={mode === "learn" ? "info" : "brass"}>{mode === "learn" ? "Learn" : "Recall"}</Chip>
            <span className="text-[15px] text-muted">You play {opening.playerColor === "w" ? "White" : "Black"}</span>
            <Button size="sm" className="ml-auto" onClick={showAgain} disabled={paused}>
              Show me again
            </Button>
          </div>
          <p className="ig-tr-prompt" data-testid="prompt">
            {prompt}
          </p>
        </div>

        <div className="order-3 flex flex-col gap-2 lg:order-none lg:gap-1.5">
          <ul className="flex flex-col gap-1 lg:gap-0.5" aria-label="Lines of this round" data-testid="line-list">
            {opening.lines.map((l, i) => {
              const current = i === session.lineIndex;
              return (
                <li key={l.name}>
                  <button
                    type="button"
                    className={`ig-inset flex w-full items-center gap-2 px-2 py-1 text-left lg:py-0.5 text-[15px] ${current ? "outline-3 outline-brass" : ""}`}
                    aria-current={current ? "true" : undefined}
                    aria-label={`${l.name}${ticks[i] ? ", played clean this round" : ""}`}
                    onClick={() => pickLine(i)}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center" data-testid={`line-tick-${i}`} data-ticked={ticks[i] ? "" : undefined}>
                      {ticks[i] ? <Icon name="check" scale={2} /> : <span className="h-3 w-3 border-3 border-line" />}
                    </span>
                    <span className={`min-w-0 ${current ? "text-text" : "text-muted"}`}>{l.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <ol className="ig-inset flex flex-wrap gap-x-2 gap-y-1 px-2 py-1.5 text-[15px] lg:py-1 tabular-nums" aria-label={`Moves of ${line.name}`} data-testid="move-list">
            {sans.map((san, i) => {
              if (i > run.ply) return null;
              const current = i === run.ply && phase === "play";
              if (i === run.ply && !current) return null;
              const number = i % 2 === 0 ? `${i / 2 + 1}.` : "";
              const text = current ? (mode === "learn" || !line.plies[i].player ? san : "?") : san;
              return (
                <li key={i} className="flex gap-1">
                  {number ? <span className="text-muted">{number}</span> : null}
                  <span
                    className={current ? "bg-brass px-1 text-on-brass" : "text-text"}
                    data-testid={current ? "move-current" : undefined}
                    aria-current={current ? "step" : undefined}
                  >
                    {text}
                  </span>
                </li>
              );
            })}
          </ol>

          <Coach feedback={session.feedback} tip={CHAPTERS[openingId].tip} beat={`${session.serial}-${run.ply}-${shake}`} compact />
        </div>

        <div className="order-4 flex flex-col gap-2 pb-1 lg:order-none lg:mt-auto lg:pb-0.5">
          <span className="flex items-center gap-1.5 text-[15px] text-brass tabular-nums">
            <Icon name="insight" scale={2} />
            <span data-testid="round-reward">+{formatNumber(roundReward)} Insight per clean round</span>
          </span>
        </div>
      </div>
    </div>
  );
}
