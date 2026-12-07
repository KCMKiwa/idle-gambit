// Test helpers for the drama layer (not used by the app): ready-made fight states and a mate in
// one played through the real board.
import { fireEvent, screen } from "@testing-library/react";
import { reduce, type FactoryState } from "@/lib/factory";
import { bossRecipeOf, gateOf } from "@/lib/factory/rules";
import { atLeague, stockOf } from "@/lib/factory/testing";
import { legalMoves, squareName } from "@/lib/chess";
import { mateInOne } from "./shared";

/** Stock for `n` strikes against the boss of `league`. */
export function strikesStock(league: number, n: number) {
  const r = bossRecipeOf(league);
  return stockOf({ pawn: r.pawn * n, knight: r.knight * n, bishop: r.bishop * n, rook: r.rook * n, queen: r.queen * n });
}

/** A running fight of `league` started at clock 0, with the CHECK!s at `checks` (ms). */
export function fightState(league: number, strikes = 10, checks: number[] = []): FactoryState {
  let s = atLeague(league, { mates: gateOf(league), stock: strikesStock(league, strikes), lastSeen: 0 });
  s = reduce(s, { type: "bossStart", now: 0 });
  return { ...s, boss: { ...s.boss, fight: { ...s.boss.fight!, checks } } };
}

/** The Champion's fight in the final-move phase (one strike landed from two hits left). */
export function finalMoveState(): FactoryState {
  let s = fightState(7, 10);
  s = { ...s, boss: { ...s.boss, fight: { ...s.boss.fight!, hitsLeft: 2 } } };
  s = reduce(s, { type: "bossStrike", now: 100 });
  return reduce(s, { type: "tick", now: 1400 });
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
