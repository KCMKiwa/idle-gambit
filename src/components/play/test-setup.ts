// Shared helpers for the Play tests (not used by the app): a scripted bot behind `@/lib/bot` and
// game states. Each test file mocks `@/lib/bot` with `scriptedBotModule` (see PlayScreen.test.tsx).
import { act, fireEvent, screen } from "@testing-library/react";
import { vi } from "vitest";
import { makeState, skipTutorial } from "@/components/testing";
import { playMove } from "@/components/training/test-helpers";
import type { Mistake } from "@/lib/bot";
import { legalMovesOf, parseSquare, uciToMove, type Game } from "@/lib/chess";
import type { GameAction, GameState } from "@/lib/game";

/** What the scripted bot does; tests change it before they play. */
export interface BotScript {
  /** The bot's moves in order (UCI); when empty it plays its first legal move. */
  moves: string[];
  /** Hints returned by the hint search, in order (UCI). */
  hints: string[];
  /** What the review finds. */
  mistakes: Mistake[];
  /** Calls of `createBotMove`. */
  botCalls: number;
}

export function newScript(): BotScript {
  return { moves: [], hints: [], mistakes: [], botCalls: 0 };
}

/** The mocked parts of `@/lib/bot`: every search finishes at once with the scripted answer. */
export function scriptedBot(script: BotScript) {
  return {
    createBotMove: (game: Game) => {
      script.botCalls += 1;
      const uci = script.moves.shift();
      const move = uci ? uciToMove(uci) : legalMovesOf(game)[0];
      return { step: () => true, done: true, result: () => ({ move, reason: "best" as const }) };
    },
    createSearch: () => {
      const uci = script.hints.shift() ?? "e2e4";
      return {
        step: () => true,
        done: true,
        nodes: 0,
        result: () => ({ move: uciToMove(uci), score: 0, depth: 1, nodes: 0, lines: [], mate: null }),
      };
    },
    createAnalysis: () => ({ step: () => true, done: true, result: () => script.mistakes }),
  };
}

/** Sparring open (title 5, Special Moves mastery 1), tutorial done. */
export function sparringState(edit: (s: GameState) => void = () => {}): GameState {
  return makeState((s) => {
    skipTutorial(s);
    s.bestTitle = 5;
    s.titles = 5;
    s.lessons.special.unlocked = true;
    s.lessons.special.mastery = 5;
    edit(s);
  });
}

export const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

export const actions = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0] as GameAction);

/** The player's move by clicks (from, to as square names, "e2e4"). */
export function uci(m: string): void {
  playMove(parseSquare(m.slice(0, 2)), parseSquare(m.slice(2, 4)));
}

/** The player's move, then the bot's answer (its delay passes). */
export function turn(m: string): void {
  uci(m);
  wait(1000);
}

export function clickButton(name: string | RegExp): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** The piece on a square from the board's accessible labels ("white pawn", or null when empty). */
export function pieceOn(square: string): string | null {
  const re = new RegExp(`^(?:(white|black) (\\w+) on|empty) ${square}(?:,|$)`);
  const button = screen.getAllByRole("button").find((b) => re.test(b.getAttribute("aria-label") ?? ""));
  if (!button) throw new Error(`no square ${square}`);
  const m = re.exec(button.getAttribute("aria-label") ?? "");
  return m && m[1] ? `${m[1]} ${m[2]}` : null;
}
