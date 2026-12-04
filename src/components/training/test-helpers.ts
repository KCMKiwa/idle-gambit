// Shared helpers for the training tests (not used by the app).
import { fireEvent, screen } from "@testing-library/react";
import { squareName } from "@/lib/chess";
import { checkAnswer, type Exercise } from "@/lib/puzzles";

/** The board button of a square, found by its aria label ("white pawn on e2", "empty e4, target"). */
export function squareButton(sq: number): HTMLElement {
  const name = squareName(sq);
  return screen.getByRole("button", { name: new RegExp(`^(?:(?:white|black) \\w+ on|empty) ${name}(?:,|$)`) });
}

export function clickSquare(sq: number): void {
  fireEvent.click(squareButton(sq));
}

/** Plays from → to: selects the piece unless it is already selected, then clicks the target. */
export function playMove(from: number, to: number): void {
  const piece = squareButton(from);
  if (!/, selected/.test(piece.getAttribute("aria-label") ?? "")) fireEvent.click(piece);
  clickSquare(to);
}

/** A destination for the first solution's piece that `checkAnswer` rejects (not a white piece). */
export function wrongTarget(ex: Exercise): number {
  const from = ex.solutions[0].from;
  for (let to = 0; to < 64; to++) {
    const p = ex.position.board[to];
    if (to === from || (p && p.color === "w")) continue;
    if (!checkAnswer(ex, { from, to }).correct) return to;
  }
  throw new Error("no wrong target found");
}
