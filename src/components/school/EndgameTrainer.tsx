"use client";

// The endgame chapter: three endgames as cards (two rooks, queen, rook against a king). Pick one,
// read the method, then mate the lone king within the move limit against the defending bot. A
// round is all three won; it lives in this component's state only.
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Icon, PieceSprite } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { useBeats } from "@/components/training/beats";
import { Board } from "@/components/training/Board";
import { showMove } from "@/components/training/moveShow";
import { Button } from "@/components/ui/Button";
import { defendEndgame } from "@/lib/bot";
import { createGame, playMove, toFen, type Game, type PieceType } from "@/lib/chess";
import { chapterReward, formatNumber, type GameAction, type GameState } from "@/lib/game";
import type { Rng } from "@/lib/puzzles";
import {
  CHAPTERS,
  ENDGAME_INFO,
  ENDGAME_KINDS,
  endgameOutcome,
  generateEndgame,
  type EndgameKind,
  type EndgameOutcome,
  type EndgameSetup,
} from "@/lib/school";
import { playSfx } from "@/lib/sfx";
import { Coach, celebrateRound, type Feedback } from "./parts";
import { DEFEND_MS, NO_SQUARES, legalMove, moveView, targetsFrom, type MoveView } from "./view";

export interface EndgameTrainerProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** No input, no keys, the defender does not move. */
  paused: boolean;
  rng: Rng;
  /** Makes each starting position. Default `generateEndgame`; tests pass fixed positions. */
  generate?: (kind: EndgameKind, rng: Rng) => EndgameSetup;
}

/** The pieces drawn on each card (besides White's king). */
const CARD_PIECES: Record<EndgameKind, PieceType[]> = { KRRvK: ["r", "r"], KQvK: ["q"], KRvK: ["r"] };

function pieceWord(kind: EndgameKind): string {
  return kind === "KQvK" ? "queen" : "rook";
}

/** One sentence: what went wrong and what the method says. */
export function failureText(outcome: EndgameOutcome, setup: EndgameSetup): string {
  switch (outcome) {
    case "stalemate":
      return "Stalemate: the black king was not in check but had no legal move, so the game is a draw. The method says: always leave the king one square until the move that mates.";
    case "material-lost":
      return `The black king took your ${pieceWord(setup.kind)} because nothing protected it. The method says: when the king comes close, move the piece far away along its line, or guard it with your king.`;
    case "out-of-moves":
      return `You used all ${setup.moveLimit} moves without a mate. The method says: shrink the king's box one line at a time and bring your own king up instead of giving loose checks.`;
    default:
      return "";
  }
}

interface Play {
  setup: EndgameSetup;
  game: Game;
  whiteMoves: number;
  outcome: EndgameOutcome;
  shown: MoveView | null;
  selected: number | null;
  /** Counts the starts: the pieces pop in again. */
  serial: number;
}

type Ticks = Record<EndgameKind, boolean>;
const NO_TICKS: Ticks = { KRRvK: false, KQvK: false, KRvK: false };

export function EndgameTrainer({ state, dispatch, paused, rng, generate = generateEndgame }: EndgameTrainerProps) {
  const fx = useFx();
  const beats = useBeats();
  const boardRef = useRef<HTMLDivElement>(null);
  const motionId = useRef(0);
  const serial = useRef(0);
  const [ticks, setTicks] = useState<Ticks>(NO_TICKS);
  const [play, setPlay] = useState<Play | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  useEffect(() => () => fx.clearStamps(), [fx]);

  function isReduced(): boolean {
    return state.settings.reducedMotion || prefersReducedMotion();
  }

  function start(kind: EndgameKind) {
    if (paused) return;
    const setup = generate(kind, rng);
    serial.current += 1;
    fx.clearStamps();
    setFeedback({ tone: "info", text: setup.prompt });
    setPlay({ setup, game: createGame(toFen(setup.position)), whiteMoves: 0, outcome: "ongoing", shown: null, selected: null, serial: serial.current });
  }

  function backToCards() {
    if (paused) return;
    fx.clearStamps();
    setPlay(null);
    setFeedback(null);
  }

  /** Judges the position after a move: a win ticks the card, a failed try is a mistake. */
  function judge(p: Play): void {
    const { setup, outcome } = p;
    if (outcome === "won") {
      const next = { ...ticks, [setup.kind]: true };
      if (ENDGAME_KINDS.every((k) => next[k])) {
        const amount = chapterReward(state, { round: true });
        dispatch({ type: "chapterRound", chapterId: "endgames" });
        setTicks(NO_TICKS);
        celebrateRound({
          fx,
          beats,
          root: boardRef.current,
          square: p.shown?.lastMove.to ?? 27,
          amount,
          settings: state.settings,
          at: isReduced() ? 0 : 900,
          reduced: isReduced(),
          text: "ROUND CLEAR!",
        });
        setFeedback({ tone: "good", text: `Checkmate! All three endgames won: round complete. +${formatNumber(amount)} Insight.` });
      } else {
        setTicks(next);
        setFeedback({ tone: "good", text: `Checkmate in ${p.whiteMoves} ${p.whiteMoves === 1 ? "move" : "moves"}! ${setup.name} is ticked for this round.` });
      }
      return;
    }
    if (outcome === "ongoing") return;
    dispatch({ type: "chapterMistake", chapterId: "endgames" });
    playSfx("wrong", state.settings);
    setFeedback({ tone: "bad", text: failureText(outcome, setup) });
  }

  // The defender answers after a short think. Nothing runs while paused; the timer goes with unmount.
  const defend = useEffectEvent(() => {
    const p = play;
    if (!p || p.outcome !== "ongoing" || p.game.position.turn !== "b") return;
    const move = defendEndgame(p.game, rng);
    if (!move) return;
    motionId.current += 1;
    const shown = moveView(p.game.position, move, motionId.current);
    const game = playMove(p.game, move);
    const event = shown.motion?.event;
    if (event) showMove({ fx, beats, root: boardRef.current, event, settings: state.settings, reduced: isReduced() });
    const next: Play = { ...p, game, shown, outcome: endgameOutcome(game.position, p.whiteMoves, p.setup.moveLimit) };
    setPlay(next);
    judge(next);
  });
  const blackToMove = !!play && play.outcome === "ongoing" && play.game.position.turn === "b";
  useEffect(() => {
    if (!blackToMove || paused) return;
    const id = setTimeout(() => defend(), DEFEND_MS);
    return () => clearTimeout(id);
  }, [blackToMove, paused, play]);

  function handleSquare(sq: number) {
    const p = play;
    if (paused || !p || p.outcome !== "ongoing" || p.game.position.turn !== "w") return;
    const pos = p.game.position;
    const piece = pos.board[sq];
    if (piece && piece.color === "w") {
      setPlay({ ...p, selected: p.selected === sq ? null : sq });
      return;
    }
    if (p.selected === null) return;
    const move = legalMove(pos, p.selected, sq);
    if (!move) {
      setPlay({ ...p, selected: null });
      return;
    }
    motionId.current += 1;
    const shown = moveView(pos, move, motionId.current);
    const game = playMove(p.game, move);
    const whiteMoves = p.whiteMoves + 1;
    const event = shown.motion?.event;
    if (event) showMove({ fx, beats, root: boardRef.current, event, settings: state.settings, reduced: isReduced() });
    const next: Play = { ...p, game, whiteMoves, shown, selected: null, outcome: endgameOutcome(game.position, whiteMoves, p.setup.moveLimit) };
    setPlay(next);
    if (next.outcome !== "ongoing") judge(next);
    else setFeedback(null);
  }

  const handleRef = useRef(handleSquare);
  useLayoutEffect(() => {
    handleRef.current = handleSquare;
  });
  const onSquareClick = useCallback((sq: number) => handleRef.current(sq), []);

  if (!play) {
    const roundReward = chapterReward(state, { round: true });
    return (
      <div className="ig-sc-snug flex flex-col gap-3" data-testid="endgame-cards">
        <p className="ig-tr-prompt">Win all three endgames for a round. Pick one to play.</p>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {ENDGAME_KINDS.map((kind) => {
            const info = ENDGAME_INFO[kind];
            return (
              <li key={kind}>
                <button
                  type="button"
                  className="ig-card flex w-full cursor-pointer flex-col items-start gap-2 p-3 text-left hover:outline-3 hover:outline-brass"
                  aria-label={`${info.name}${ticks[kind] ? ", won this round" : ""}`}
                  data-testid={`endgame-${kind}`}
                  onClick={() => start(kind)}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="ig-tile flex h-12 gap-0.5 px-2" aria-hidden="true">
                      <PieceSprite type="k" color="w" scale={2} />
                      {CARD_PIECES[kind].map((t, i) => (
                        <PieceSprite key={i} type={t} color="w" scale={2} />
                      ))}
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center" data-ticked={ticks[kind] ? "" : undefined} data-testid={`endgame-tick-${kind}`}>
                      {ticks[kind] ? <Icon name="check" scale={2} /> : <span className="h-3.5 w-3.5 border-3 border-line" />}
                    </span>
                  </span>
                  <span className="text-[17px] font-semibold text-text">{info.name}</span>
                  <span className="text-[15px] text-muted">Mate within {info.moveLimit} moves</span>
                </button>
              </li>
            );
          })}
        </ul>
        <span className="flex items-center gap-1.5 text-[15px] text-brass tabular-nums">
          <Icon name="insight" scale={2} />
          <span data-testid="round-reward">+{formatNumber(roundReward)} Insight per round</span>
        </span>
        <Coach feedback={feedback} tip={CHAPTERS.endgames.tip} beat="cards" />
      </div>
    );
  }

  const { setup, game, whiteMoves, outcome, selected } = play;
  const myTurn = outcome === "ongoing" && game.position.turn === "w";
  const dots = myTurn && selected !== null ? targetsFrom(game.position, selected) : NO_SQUARES;
  const failed = outcome !== "ongoing" && outcome !== "won";

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4">
      <div className="order-2 flex w-full justify-center lg:order-none lg:min-h-0 lg:min-w-0 lg:flex-1 lg:justify-start lg:[container-type:size]">
        <div ref={boardRef} className="ig-tr-boardbox" data-testid="board-frame">
          <Board
            position={game.position}
            selected={myTurn ? selected : null}
            lastMove={play.shown?.lastMove ?? null}
            dots={dots}
            motion={play.shown?.motion ?? null}
            setKey={play.serial}
            onSquareClick={onSquareClick}
            label="Endgame board"
          />
        </div>
      </div>

      <div className="ig-tr-info ig-sc-info contents lg:flex lg:shrink-0 lg:flex-col lg:gap-2.5 lg:overflow-y-auto">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[17px] font-semibold text-text">{setup.name}</span>
            <span className="text-[17px] font-semibold text-brass tabular-nums" data-testid="move-counter" aria-label={`Move ${whiteMoves} of ${setup.moveLimit}`}>
              {whiteMoves} / {setup.moveLimit}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {failed ? (
              <Button size="sm" variant="primary" onClick={() => start(setup.kind)}>
                Try again
              </Button>
            ) : (
              <span />
            )}
            <Button size="sm" variant={outcome === "won" ? "primary" : "secondary"} onClick={backToCards}>
              {outcome === "won" ? "Continue" : "All endgames"}
            </Button>
          </div>
        </div>

        <div className="order-3 flex flex-col gap-2 lg:order-none">
          <Coach feedback={feedback} tip={ENDGAME_INFO[setup.kind].tip} beat={`${play.serial}-${whiteMoves}-${outcome}`} compact />
          <p className="ig-inset px-3 py-2 text-[15px] leading-snug text-text" data-testid="method">
            <span className="font-semibold text-brass">Method: </span>
            {setup.method}
          </p>
        </div>
      </div>
    </div>
  );
}
