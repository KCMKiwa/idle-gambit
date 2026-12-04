import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeState, skipTutorial } from "@/components/testing";
import { playMove } from "@/components/training/test-helpers";
import { parseFen, parseSquare } from "@/lib/chess";
import { type GameAction, type GameState } from "@/lib/game";
import { mulberry32 } from "@/lib/puzzles";
import { CHAPTERS, ENDGAME_INFO, type EndgameKind, type EndgameSetup } from "@/lib/school";
import { EndgameTrainer, failureText } from "./EndgameTrainer";
import { DEFEND_MS } from "./view";

const fx = vi.hoisted(() => ({
  burst: vi.fn(),
  shatter: vi.fn(),
  coins: vi.fn(),
  floatText: vi.fn(),
  stamp: vi.fn(),
  clearStamps: vi.fn(),
  banner: vi.fn(),
  shake: vi.fn(),
  flash: vi.fn(),
}));
vi.mock("@/components/fx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/fx")>()),
  useFx: () => fx,
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

/** Mate-in-one starts (each a good endgame start) and the mating move. */
const MATE_IN_ONE: Record<EndgameKind, { fen: string; mate: string }> = {
  KRRvK: { fen: "6k1/R7/8/8/8/8/8/1R4K1 w - - 0 1", mate: "b1b8" },
  KQvK: { fen: "7k/8/6K1/8/8/8/8/1Q6 w - - 0 1", mate: "b1b8" },
  KRvK: { fen: "7k/8/6K1/8/8/8/8/R7 w - - 0 1", mate: "a1a8" },
};

function setupFor(kind: EndgameKind, fen: string): EndgameSetup {
  const info = ENDGAME_INFO[kind];
  return { kind, position: parseFen(fen), moveLimit: info.moveLimit, name: info.name, prompt: `Mate within ${info.moveLimit}.`, method: info.method };
}

function unlocked(): GameState {
  return makeState((s) => {
    skipTutorial(s);
    s.bestTitle = 5;
  });
}

function setup(fens: Partial<Record<EndgameKind, string>> = {}) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const generate = vi.fn((kind: EndgameKind) => setupFor(kind, fens[kind] ?? MATE_IN_ONE[kind].fen));
  const props = { state: unlocked(), dispatch, paused: false, rng: mulberry32(3), generate };
  const utils = render(<EndgameTrainer {...props} />);
  return { ...utils, dispatch, generate, props };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const actions = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0] as GameAction);
const uci = (m: string) => playMove(parseSquare(m.slice(0, 2)), parseSquare(m.slice(2, 4)));
const ticked = (kind: EndgameKind) => screen.getByTestId(`endgame-tick-${kind}`).hasAttribute("data-ticked");

describe("EndgameTrainer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    for (const spy of Object.values(fx)) spy.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows three cards; a card opens its method and the move counter", () => {
    setup();
    expect(screen.getByTestId("endgame-KRRvK")).toBeInTheDocument();
    expect(screen.getByTestId("endgame-KQvK")).toBeInTheDocument();
    expect(screen.getByTestId("endgame-KRvK")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("endgame-KRvK"));
    expect(screen.getByTestId("method").textContent).toContain(ENDGAME_INFO.KRvK.method);
    expect(screen.getByTestId("move-counter").textContent).toBe("0 / 25");
  });

  it("the queen endgame shows its own tip and method, not the chapter's rook tip", () => {
    setup();
    fireEvent.click(screen.getByTestId("endgame-KQvK"));
    expect(screen.getByTestId("method").textContent).toContain(ENDGAME_INFO.KQvK.method);
    // The coach shows the prompt first and the tip once a move is played.
    uci("b1c1");
    const view = document.body.textContent ?? "";
    expect(view).toContain(ENDGAME_INFO.KQvK.tip);
    expect(view).not.toContain(CHAPTERS.endgames.tip);
    expect(view).not.toMatch(/rook/i);
  });

  it("winning all three dispatches chapterRound once", () => {
    const { dispatch } = setup();
    for (const kind of ["KRRvK", "KQvK", "KRvK"] as const) {
      fireEvent.click(screen.getByTestId(`endgame-${kind}`));
      uci(MATE_IN_ONE[kind].mate);
      expect(screen.getByTestId("move-counter").textContent).toBe(`1 / ${ENDGAME_INFO[kind].moveLimit}`);
      expect(screen.getByTestId("school-feedback").textContent).toContain("Checkmate");
      wait(DEFEND_MS * 2);
      fireEvent.click(screen.getByRole("button", { name: "Continue" }));
      if (kind !== "KRvK") expect(ticked(kind)).toBe(true);
    }
    expect(actions(dispatch)).toEqual([{ type: "chapterRound", chapterId: "endgames" }]);
    // The round starts again.
    expect(ticked("KRRvK")).toBe(false);
  });

  it("a stalemate is explained, counts as a mistake and offers a new try", () => {
    const { dispatch, generate } = setup({ KQvK: "7k/8/6K1/8/8/8/8/5Q2 w - - 0 1" });
    fireEvent.click(screen.getByTestId("endgame-KQvK"));
    uci("f1f7");
    expect(actions(dispatch)).toEqual([{ type: "chapterMistake", chapterId: "endgames" }]);
    const text = screen.getByTestId("school-feedback").textContent ?? "";
    expect(text).toContain("Stalemate");
    expect(text).toBe(failureText("stalemate", setupFor("KQvK", "7k/8/6K1/8/8/8/8/5Q2 w - - 0 1")));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(generate).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("move-counter").textContent).toBe("0 / 15");
  });

  it("the defender answers after a short delay, never while paused, and not after unmount", () => {
    const { rerender, props, unmount } = setup();
    fireEvent.click(screen.getByTestId("endgame-KRvK"));
    uci("a1a2");
    expect(document.querySelector('[data-piece="bk"][data-square="h8"]')).not.toBeNull();
    rerender(<EndgameTrainer {...props} paused={true} />);
    wait(DEFEND_MS * 3);
    expect(document.querySelector('[data-piece="bk"][data-square="h8"]')).not.toBeNull();
    rerender(<EndgameTrainer {...props} paused={false} />);
    wait(DEFEND_MS);
    // The only move: Kg8.
    expect(document.querySelector('[data-piece="bk"][data-square="g8"]')).not.toBeNull();

    uci("a2a3");
    unmount();
    expect(() => wait(DEFEND_MS * 2)).not.toThrow();
  });
});
