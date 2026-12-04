import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENGINE_INTERVAL_MS, ENGINE_PAUSE_MS, createInitialState, type GameAction, type GameState } from "@/lib/game";
import type { LessonId } from "@/lib/lessonIds";
import type { Exercise } from "@/lib/puzzles";
import { playSfx } from "@/lib/sfx";
import { FLOAT_MS, NEXT_EXERCISE_MS } from "./exercise";
import { playMove, squareButton, wrongTarget } from "./test-helpers";
import { TrainingPanel } from "./TrainingPanel";

function makeState(patch: (s: GameState) => void = () => {}): GameState {
  const s = createInitialState(0);
  s.introSeen = ["pawn", "rook"];
  patch(s);
  return s;
}

function setup(opts: { state?: GameState; paused?: boolean; lesson?: LessonId } = {}) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const onSelectLesson = vi.fn<(id: LessonId) => void>();
  const exercises: Exercise[] = [];
  const state = opts.state ?? makeState();
  const props = {
    state,
    dispatch,
    activeLesson: opts.lesson ?? ("pawn" as LessonId),
    onSelectLesson,
    paused: opts.paused ?? false,
    seed: 7,
    onExercise: (ex: Exercise) => exercises.push(ex),
  };
  const utils = render(<TrainingPanel {...props} />);
  const current = () => exercises[exercises.length - 1];
  return { ...utils, dispatch, onSelectLesson, exercises, current, props };
}

vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

const actions = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0] as GameAction);

describe("TrainingPanel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(playSfx).mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("dispatches an un-hinted solve for a correct move and loads the next exercise after the delay", () => {
    const { dispatch, exercises, current } = setup();
    expect(exercises).toHaveLength(1);
    const ex = current();
    expect(screen.getByText(ex.prompt)).toBeInTheDocument();
    const sol = ex.solutions[0];
    playMove(sol.from, sol.to);

    expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", hinted: false }]);
    expect(vi.mocked(playSfx).mock.calls.map((c) => c[0])).toEqual(["correct"]);
    expect(screen.getByText(ex.explain)).toBeInTheDocument();
    expect(screen.getByTestId("ring-good")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(NEXT_EXERCISE_MS - 1));
    expect(exercises).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(exercises).toHaveLength(2);
    expect(screen.queryByTestId("ring-good")).not.toBeInTheDocument();
  });

  it("dispatches a mistake for a wrong move, keeps the exercise and pays the later solve as hinted", () => {
    const { dispatch, exercises, current } = setup();
    const ex = current();
    const sol = ex.solutions[0];
    playMove(sol.from, wrongTarget(ex));

    expect(actions(dispatch)).toEqual([{ type: "mistake" }]);
    expect(vi.mocked(playSfx).mock.calls.map((c) => c[0])).toEqual(["wrong"]);
    const feedback = document.querySelector('[aria-live="polite"]');
    expect(feedback).toHaveClass("text-bad");
    expect(feedback?.textContent).not.toBe("");

    act(() => vi.advanceTimersByTime(5000));
    expect(exercises).toHaveLength(1);

    playMove(sol.from, sol.to);
    expect(actions(dispatch)[1]).toEqual({ type: "solve", lessonId: "pawn", hinted: true });
  });

  it("shows the floating reward after a correct move and removes it from the DOM after FLOAT_MS", () => {
    const { current, unmount } = setup();
    const sol = current().solutions[0];
    playMove(sol.from, sol.to);
    const float = document.querySelector(".ig-float-up");
    expect(float).toBeInTheDocument();
    expect(float?.textContent).toMatch(/^\+/);

    act(() => vi.advanceTimersByTime(FLOAT_MS - 1));
    expect(document.querySelector(".ig-float-up")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(document.querySelector(".ig-float-up")).not.toBeInTheDocument();

    // A new float after the next solve; unmounting with its timer pending leaves no timer behind.
    act(() => vi.advanceTimersByTime(NEXT_EXERCISE_MS));
    const next = current().solutions[0];
    playMove(next.from, next.to);
    expect(document.querySelector(".ig-float-up")).toBeInTheDocument();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shakes the board with an ig-shake class on a wrong answer, alternating on the next one", () => {
    const { current } = setup();
    const board = screen.getByRole("group", { name: "Training board" });
    expect(board.className).not.toMatch(/ig-shake-/);
    const ex = current();
    playMove(ex.solutions[0].from, wrongTarget(ex));
    expect(board).toHaveClass("ig-shake-a");
    playMove(ex.solutions[0].from, wrongTarget(ex));
    expect(board).toHaveClass("ig-shake-b");
    expect(board).not.toHaveClass("ig-shake-a");
  });

  it("Hint pulses the piece, shows its targets and marks the solve as hinted", () => {
    const { dispatch, current } = setup();
    const ex = current();
    fireEvent.click(screen.getByRole("button", { name: "Hint" }));
    expect(screen.getByTestId("hint-pulse")).toBeInTheDocument();
    expect(screen.getAllByTestId("dot").length).toBeGreaterThan(0);

    const sol = ex.solutions[0];
    // The hint selects the piece that should move.
    expect(screen.getByRole("button", { name: /, selected$/ })).toBe(squareButton(sol.from));
    playMove(sol.from, sol.to);
    const solve = actions(dispatch).find((a) => a.type === "solve");
    expect(solve).toEqual({ type: "solve", lessonId: "pawn", hinted: true });
  });

  it("does not show legal-move dots while solving without a hint", () => {
    setup();
    expect(screen.queryAllByTestId("dot")).toHaveLength(0);
  });

  it("H triggers the hint and N opens the lesson notes", () => {
    setup();
    fireEvent.keyDown(window, { key: "h" });
    expect(screen.getByTestId("hint-pulse")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "n" });
    expect(screen.getByRole("dialog", { name: "The Pawn" })).toBeInTheDocument();
  });

  it("does not select a locked lesson chip and shows its requirement", () => {
    const state = makeState((s) => {
      s.lessons.rook.unlocked = true;
    });
    const { onSelectLesson } = setup({ state });
    const bishop = screen.getByRole("button", { name: /^The Bishop, locked: Requires / });
    expect(bishop).toHaveAttribute("aria-disabled", "true");
    expect(bishop.getAttribute("title")).toMatch(/^Requires /);
    fireEvent.click(bishop);
    expect(onSelectLesson).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "The Rook" }));
    expect(onSelectLesson).toHaveBeenCalledWith("rook");
    expect(screen.getByRole("button", { name: "The Pawn" })).toHaveAttribute("aria-current", "true");
  });

  it("opens the lesson card for an unseen lesson and marks it seen on close", () => {
    const state = makeState((s) => {
      s.introSeen = [];
    });
    const { dispatch } = setup({ state });
    expect(screen.getByRole("dialog", { name: "The Pawn" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start training" }));
    expect(actions(dispatch)).toEqual([{ type: "markIntroSeen", lessonId: "pawn" }]);
  });

  it("generates a new exercise when the lesson changes", () => {
    const state = makeState((s) => {
      s.lessons.rook.unlocked = true;
    });
    const { exercises, rerender, props } = setup({ state });
    rerender(<TrainingPanel {...props} activeLesson="rook" />);
    expect(exercises).toHaveLength(2);
    expect(exercises[1].lessonId).toBe("rook");
  });

  describe("Analysis Engine", () => {
    const engineState = () =>
      makeState((s) => {
        s.upgrades.analysisEngine = 1;
      });

    it("demonstrates solutions with engine solves", () => {
      const { dispatch, exercises } = setup({ state: engineState() });
      act(() => vi.advanceTimersByTime(ENGINE_INTERVAL_MS));
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", source: "engine" }]);
      expect(screen.getByText("Analysis Engine demonstrating")).toBeInTheDocument();
      expect(playSfx).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(NEXT_EXERCISE_MS));
      expect(exercises).toHaveLength(2);
      act(() => vi.advanceTimersByTime(ENGINE_INTERVAL_MS - NEXT_EXERCISE_MS));
      expect(actions(dispatch).filter((a) => a.type === "solve")).toHaveLength(2);
      expect(playSfx).not.toHaveBeenCalled();
    });

    it("waits after manual board input", () => {
      const { dispatch, current } = setup({ state: engineState() });
      const ex = current();
      playMove(ex.solutions[0].from, wrongTarget(ex));
      act(() => vi.advanceTimersByTime(ENGINE_PAUSE_MS - 1000));
      expect(actions(dispatch).some((a) => a.type === "solve")).toBe(false);
      act(() => vi.advanceTimersByTime(ENGINE_INTERVAL_MS + 1000));
      expect(actions(dispatch)).toContainEqual({ type: "solve", lessonId: "pawn", source: "engine" });
    });

    it("stays quiet while paused", () => {
      const { dispatch } = setup({ state: engineState(), paused: true });
      act(() => vi.advanceTimersByTime(ENGINE_INTERVAL_MS * 5));
      fireEvent.keyDown(window, { key: "h" });
      expect(dispatch).not.toHaveBeenCalled();
      expect(screen.queryByTestId("hint-pulse")).not.toBeInTheDocument();
    });
  });
});
