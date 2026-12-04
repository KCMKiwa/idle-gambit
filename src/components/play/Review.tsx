"use client";

// The after-game review (SPEC §12.4): up to three of the player's biggest mistakes, one at a time:
// the position before the move with the played move (red) and the better move (green), and what
// went wrong in words.
import { useState } from "react";
import { Board } from "@/components/training/Board";
import { Button } from "@/components/ui/Button";
import type { Mistake } from "@/lib/bot";
import type { Color, Game } from "@/lib/chess";
import { mistakeText, numberedSan } from "./view";

export interface ReviewProps {
  game: Game;
  playerColor: Color;
  /** Null while the analysis runs. */
  mistakes: Mistake[] | null;
  onClose: () => void;
}

export function Review({ game, playerColor, mistakes, onClose }: ReviewProps) {
  const [index, setIndex] = useState(0);
  const count = mistakes?.length ?? 0;
  const i = Math.min(index, Math.max(0, count - 1));
  const m = mistakes && count > 0 ? mistakes[i] : null;
  const played = m ? game.moves[m.ply]?.move : null;

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4" data-testid="review">
      <div className="flex w-full justify-center lg:min-h-0 lg:min-w-0 lg:flex-1 lg:justify-start lg:[container-type:size]">
        <div className="ig-tr-boardbox ig-play-review">
          <Board
            position={m ? game.positions[m.ply] : game.position}
            orientation={playerColor === "w" ? "white" : "black"}
            lastMove={played ? { from: played.from, to: played.to } : null}
            highlights={m ? [m.bestMove.from, m.bestMove.to] : undefined}
            label={m ? `Position before ${numberedSan(game, m.ply, m.san)}` : "Final position"}
          />
        </div>
      </div>

      <div className="ig-tr-info flex flex-col gap-3 lg:min-h-0 lg:shrink-0">
        <p className="ig-heading text-[22px] leading-tight">Review</p>
        {mistakes === null ? (
          <p className="ig-tr-prompt" data-testid="review-analysing" aria-live="polite">
            Analysing…
          </p>
        ) : m ? (
          <>
            <span className="text-[15px] font-semibold text-muted tabular-nums" data-testid="review-count">
              Mistake {i + 1} of {count}
            </span>
            <p className="ig-tr-prompt" data-testid="review-text">
              {mistakeText(game, m)}
            </p>
            <ul className="flex flex-col gap-1 text-[15px]">
              <li className="flex items-center gap-2">
                <span className="ig-play-key ig-play-key-bad" aria-hidden="true" />
                <span className="text-text">Your move: {m.san}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="ig-play-key ig-play-key-good" aria-hidden="true" />
                <span className="text-text">Better: {m.bestSan}</span>
              </li>
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" onClick={() => setIndex(i - 1)} disabled={i === 0}>
                Back
              </Button>
              <Button size="sm" variant="primary" onClick={() => setIndex(i + 1)} disabled={i >= count - 1}>
                Next
              </Button>
            </div>
          </>
        ) : (
          <p className="ig-tr-prompt text-good" data-testid="review-text">
            No big mistakes found. Well played!
          </p>
        )}
        <Button size="sm" className="lg:mt-auto" onClick={onClose}>
          Back to the result
        </Button>
      </div>
    </div>
  );
}
