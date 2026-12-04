import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeState, skipTutorial } from "@/components/testing";
import { NEXT_EXERCISE_MS } from "@/components/training/exercise";
import { playMove, squareButton } from "@/components/training/test-helpers";
import { legalMovesFrom } from "@/lib/chess";
import { type GameAction, type GameState } from "@/lib/game";
import { mulberry32, type Rng } from "@/lib/puzzles";
import { checkDrillAnswer, generateDrill, type Drill, type DrillChapterId } from "@/lib/school";
import { DrillTrainer } from "./DrillTrainer";
import { replyDelay } from "./view";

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

function unlocked(): GameState {
  return makeState((s) => {
    skipTutorial(s);
    s.bestTitle = 5;
  });
}

interface SetupOptions {
  chapterId?: DrillChapterId;
  generate?: (rng: Rng) => Drill;
  paused?: boolean;
}

function setup({ chapterId = "safety", generate, paused = false }: SetupOptions = {}) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const drills: Drill[] = [];
  const props = { chapterId, state: unlocked(), dispatch, paused, rng: mulberry32(5), generate, onDrill: (d: Drill) => drills.push(d) };
  const utils = render(<DrillTrainer {...props} />);
  const current = () => drills[drills.length - 1];
  const solve = () => {
    const m = current().solutions[0];
    playMove(m.from, m.to);
  };
  return { ...utils, dispatch, drills, current, solve, props };
}

const actions = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0] as GameAction);
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const feedback = () => screen.getByTestId("school-feedback");

/** A legal move of the solution's piece that the drill does not accept. */
function wrongMove(d: Drill): { from: number; to: number } | null {
  for (const s of d.solutions) {
    for (const m of legalMovesFrom(d.position, s.from)) {
      if (!checkDrillAnswer(d, m).correct) return { from: m.from, to: m.to };
    }
  }
  return null;
}

/** First drill (over seeds) with a legal wrong move for its solution's piece. */
function drillWithWrongMove(chapterId: DrillChapterId): Drill {
  for (let seed = 1; seed < 200; seed++) {
    const d = generateDrill(chapterId, mulberry32(seed));
    if (wrongMove(d)) return d;
  }
  throw new Error("no drill with a wrong move");
}

describe("DrillTrainer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    for (const spy of Object.values(fx)) spy.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a correct answer dispatches an un-hinted chapterSolve with the speed grade, pays out and loads the next drill", () => {
    const { dispatch, drills, current, solve } = setup();
    const d = current();
    expect(screen.getByTestId("prompt").textContent).toBe(d.prompt);
    solve();
    expect(actions(dispatch)).toEqual([{ type: "chapterSolve", chapterId: "safety", grade: 2 }]);
    expect(feedback().textContent).toContain(checkDrillAnswer(d, d.solutions[0]).message);
    expect(screen.getByTestId("ring-good")).toBeInTheDocument();
    wait(300);
    expect(fx.coins).toHaveBeenCalledTimes(1);
    expect(fx.floatText).toHaveBeenCalled();

    wait(NEXT_EXERCISE_MS);
    expect(drills).toHaveLength(2);
    expect(screen.queryByTestId("ring-good")).toBeNull();
  });

  it("a wrong answer dispatches chapterMistake, keeps the position, and the later solve counts as hinted", () => {
    const fixed = drillWithWrongMove("tactics");
    const { dispatch, drills, current } = setup({ chapterId: "tactics", generate: () => fixed });
    const bad = wrongMove(current())!;
    playMove(bad.from, bad.to);
    expect(actions(dispatch)).toEqual([{ type: "chapterMistake", chapterId: "tactics" }]);
    expect(screen.getByTestId("ring-bad")).toBeInTheDocument();
    expect(feedback()).toHaveClass("text-bad");
    expect(screen.getByTestId("speed-meter")).toHaveAttribute("data-off");

    wait(NEXT_EXERCISE_MS * 2);
    expect(drills).toHaveLength(1);
    const m = current().solutions[0];
    playMove(m.from, m.to);
    expect(actions(dispatch)[1]).toEqual({ type: "chapterSolve", chapterId: "tactics", hinted: true });
  });

  it("Hint shows the piece, then its target; a hinted solve is dispatched as hinted", () => {
    const { dispatch, current, solve } = setup();
    const m = current().solutions[0];
    fireEvent.click(screen.getByRole("button", { name: "Hint" }));
    expect(screen.getByTestId("hint-pulse")).toBeInTheDocument();
    expect(squareButton(m.from).getAttribute("aria-label")).toContain("selected");
    expect(screen.queryAllByTestId("highlight")).toHaveLength(0);

    fireEvent.keyDown(window, { key: "h" });
    // Second press: the target pulses, the piece stays marked.
    expect(screen.getAllByTestId("highlight")).toHaveLength(1);
    solve();
    expect(actions(dispatch)).toEqual([{ type: "chapterSolve", chapterId: "safety", hinted: true }]);
  });

  it("no input while paused", () => {
    const { dispatch, solve } = setup({ paused: true });
    solve();
    fireEvent.keyDown(window, { key: "h" });
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.queryByTestId("hint-pulse")).toBeNull();
  });

  it("mate in two: Black's reply is played, then the mating move; one chapterSolve with mates: 2", () => {
    const { dispatch, drills, current } = setup({
      chapterId: "mates",
      generate: (rng) => generateDrill("mates", rng, "mate2"),
    });
    const first = current();
    expect(first.kind).toBe("mate2");
    expect(first.step).toBe(1);
    const m1 = first.solutions[0];
    playMove(m1.from, m1.to);
    expect(dispatch).not.toHaveBeenCalled();
    expect(drills).toHaveLength(1);

    wait(replyDelay(false));
    expect(drills).toHaveLength(2);
    const second = current();
    expect(second.step).toBe(2);
    expect(feedback().textContent).toMatch(/^Black answers /);
    expect(document.querySelector("[data-moving]")).not.toBeNull();

    const m2 = second.solutions[0];
    playMove(m2.from, m2.to);
    expect(actions(dispatch)).toEqual([{ type: "chapterSolve", chapterId: "mates", grade: 2, mates: 2 }]);
  });

  it("mate in two: Black's reply waits while paused", () => {
    const { drills, current, rerender, props } = setup({
      chapterId: "mates",
      generate: (rng) => generateDrill("mates", rng, "mate2"),
    });
    const m1 = current().solutions[0];
    playMove(m1.from, m1.to);
    rerender(<DrillTrainer {...props} paused={true} />);
    wait(replyDelay(false) * 3);
    expect(drills).toHaveLength(1);
    rerender(<DrillTrainer {...props} paused={false} />);
    wait(replyDelay(false));
    expect(drills).toHaveLength(2);
  });

  it("a mate in one in the mates chapter is a plain solve", () => {
    const { dispatch, solve } = setup({ chapterId: "mates", generate: (rng) => generateDrill("mates", rng, "mate1") });
    solve();
    expect(actions(dispatch)).toEqual([{ type: "chapterSolve", chapterId: "mates", grade: 2 }]);
  });

  it("principles: the opening name is shown and the accepted move's reason is the success message", () => {
    const named = (rng: Rng) => {
      for (let i = 0; i < 100; i++) {
        const d = generateDrill("principles", rng);
        if (d.prompt.includes(":")) return d;
      }
      throw new Error("no named principle drill");
    };
    const { current, solve } = setup({ chapterId: "principles", generate: named });
    const d = current();
    const name = d.prompt.split(":")[0];
    expect(screen.getByText(name, { selector: ".ig-chip" })).toBeInTheDocument();
    solve();
    expect(feedback().textContent).toContain(checkDrillAnswer(d, d.solutions[0]).message);
  });
});
