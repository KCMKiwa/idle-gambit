// Test helpers for the drama layer (not used by the app): a ready-made fight state and a mate in
// one played through the real board.
import { fireEvent, screen } from "@testing-library/react";
import { reduce, type FactoryState } from "@/lib/factory";
import { gateOf } from "@/lib/factory/rules";
import { atLeague } from "@/lib/factory/testing";
import { legalMoves, squareName } from "@/lib/chess";
import { mateInOne } from "./shared";

/** A running fight against the boss of `league`, started at clock 0. */
export function fightState(league: number): FactoryState {
  const s = atLeague(league, { mates: gateOf(league), lastSeen: 0 });
  return reduce(s, { type: "challengeBoss", now: 0 });
}

function squareButton(name: string): HTMLElement {
  const re = new RegExp(`(on|empty) ${name}(,|$)`);
  const all = screen.getAllByRole("button").filter((b) => re.test(b.getAttribute("aria-label") ?? ""));
  if (all.length !== 1) throw new Error(`square ${name}: ${all.length} buttons`);
  return all[0];
}

/** Plays the solution (or a legal wrong move) of the puzzle with `seed` on the rendered board. */
export function playMateInOne(seed: number, correct: boolean) {
  const ex = mateInOne(seed);
  const sol = ex.solutions.map((m) => `${m.from}-${m.to}`);
  const move = correct ? ex.solutions[0] : legalMoves(ex.position).find((m) => !sol.includes(`${m.from}-${m.to}`));
  if (!move) throw new Error("no move");
  const from = squareButton(squareName(move.from));
  if (!/selected/.test(from.getAttribute("aria-label") ?? "")) fireEvent.click(from);
  fireEvent.click(squareButton(squareName(move.to)));
  return move;
}
