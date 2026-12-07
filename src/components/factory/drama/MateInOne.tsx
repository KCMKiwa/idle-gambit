"use client";

// A real mate in one on the parked training `Board` (SPEC §13.3): the Brilliancy puzzle and the
// Champion's final move. Click a white piece, then one of its target dots; a legal move is the
// answer (right or wrong), anything else just changes the selection. After the answer the board
// plays the move (the board's own move animation) and takes no more clicks.
import { memo, useMemo, useState } from "react";
import type { Move } from "@/lib/chess";
import { checkAnswer, legalTargets, type Exercise } from "@/lib/puzzles";
import { Board } from "@/components/training/Board";
import { NO_SQUARES, autoSelect, revealMove, solutionFor, type Reveal } from "@/components/training/exercise";
import { mateInOne } from "./shared";

export interface MateInOneProps {
  /** Seed of the puzzle (`puzzleSeedOf`); a new seed is a new puzzle. */
  seed: number;
  /** Called once with the answer. */
  onAnswer: (correct: boolean, move: Move, exercise: Exercise) => void;
  /** No input (paused, or the answer is being shown elsewhere). */
  locked?: boolean;
  label?: string;
  /** Increment to shake the board. */
  shake?: number;
}

interface Answer {
  seed: number;
  reveal: Reveal;
}

export const MateInOne = memo(function MateInOne({ seed, onAnswer, locked = false, label = "Mate in one", shake = 0 }: MateInOneProps) {
  const ex = useMemo(() => mateInOne(seed), [seed]);
  const [pick, setPick] = useState<{ seed: number; square: number | null } | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const answered = answer && answer.seed === seed ? answer : null;
  const selected = answered ? null : pick && pick.seed === seed ? pick.square : autoSelect(ex);
  const dots = selected !== null && !answered ? legalTargets(ex, selected) : NO_SQUARES;

  function onSquare(sq: number) {
    if (locked || answered) return;
    const piece = ex.position.board[sq];
    if (piece && piece.color === "w") {
      setPick({ seed, square: selected === sq ? null : sq });
      return;
    }
    if (selected === null || !dots.includes(sq)) {
      setPick({ seed, square: null });
      return;
    }
    const result = checkAnswer(ex, { from: selected, to: sq });
    const move: Move = result.correct ? solutionFor(ex, selected, sq) : { from: selected, to: sq };
    setAnswer({ seed, reveal: revealMove(ex, move, result.correct ? "good" : "bad", false, seed + 1) });
    onAnswer(result.correct, move, ex);
  }

  return (
    <div className="ig-dr-puzzle" data-testid="mate-in-one" data-seed={seed} data-answered={answered ? "yes" : undefined}>
      <Board
        position={answered ? answered.reveal.position : ex.position}
        selected={selected}
        dots={dots}
        lastMove={answered ? answered.reveal.lastMove : null}
        ring={answered ? answered.reveal.ring : null}
        motion={answered ? answered.reveal.motion : null}
        shake={shake}
        setKey={seed}
        onSquareClick={locked || answered ? undefined : onSquare}
        label={label}
      />
    </div>
  );
});
