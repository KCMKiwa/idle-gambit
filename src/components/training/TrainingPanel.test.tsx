import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENGINE_INTERVAL_MS,
  ENGINE_PAUSE_MS,
  GRADE_WINDOWS_MS,
  createInitialState,
  formatNumber,
  manualReward,
  manualRewardPreview,
  masteryThreshold,
  type GameAction,
  type GameState,
} from "@/lib/game";
import type { LessonId } from "@/lib/lessonIds";
import { LESSONS, legalTargets, type Exercise } from "@/lib/puzzles";
import { playSfx } from "@/lib/sfx";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";
import { FLOAT_MS, NEXT_EXERCISE_MS, SKIP_GUARD_MS } from "./exercise";
import { LAND_MS } from "./motion";
import { LIGHT_VOLUME } from "./moveShow";
import { clickSquare, playMove, squareButton, wrongTarget } from "./test-helpers";
import { INSIGHT_TARGET, TrainingPanel } from "./TrainingPanel";

// The FX layer is replaced by spies: the tests look at what the panel asks for, not at particles.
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
const osMotion = vi.hoisted(() => ({ reduced: false }));

vi.mock("@/components/fx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/fx")>()),
  useFx: () => fx,
  prefersReducedMotion: () => osMotion.reduced,
}));
vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

function makeState(patch: (s: GameState) => void = () => {}): GameState {
  const s = createInitialState(0);
  s.introSeen = ["pawn", "rook", "mate1"];
  patch(s);
  return s;
}

/** Learning mode over for the Pawn (mastery level 1): the combo block is shown. */
function trained(s: GameState): void {
  s.lessons.pawn.mastery = masteryThreshold(1);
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
  const solve = () => {
    const sol = current().solutions[0];
    playMove(sol.from, sol.to);
  };
  return { ...utils, state, dispatch, onSelectLesson, exercises, current, solve, props };
}

const actions = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0] as GameAction);
const sounds = () => vi.mocked(playSfx).mock.calls.map((c) => c[0]);
const stamps = () => fx.stamp.mock.calls.map((c) => c[1] as string);
const feedback = () => document.querySelector('[aria-live="polite"]') as HTMLElement;
const tags = () => screen.queryAllByTestId("feedback-tag").map((t) => t.textContent);
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("TrainingPanel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(playSfx).mockClear();
    for (const spy of Object.values(fx)) spy.mockReset();
    // Coins land at once: the panel plays one coin sound per landing.
    fx.coins.mockImplementation((_from, _to, count: number, options?: { onLand?: (i: number) => void }) => {
      for (let i = 0; i < count; i++) options?.onLand?.(i);
    });
    osMotion.reduced = false;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("dispatches an un-hinted solve for a correct move and loads the next exercise after the delay", () => {
    const { dispatch, exercises, current, solve } = setup();
    expect(exercises).toHaveLength(1);
    const ex = current();
    expect(screen.getByTestId("prompt").textContent).toContain(ex.prompt);
    solve();

    expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", hinted: false, grade: 2 }]);
    expect(sounds()).toEqual(["correct"]);
    expect(screen.getByText(ex.explain)).toBeInTheDocument();
    expect(feedback()).toHaveClass("text-good");
    expect(screen.getByTestId("ring-good")).toBeInTheDocument();

    wait(NEXT_EXERCISE_MS - 1);
    expect(exercises).toHaveLength(1);
    expect(fx.clearStamps).not.toHaveBeenCalled();
    wait(1);
    expect(exercises).toHaveLength(2);
    expect(screen.queryByTestId("ring-good")).not.toBeInTheDocument();
    // The stamps of the solved exercise do not hang over the new one.
    expect(fx.clearStamps).toHaveBeenCalledTimes(1);
  });

  describe("speed grade", () => {
    it("an instant answer is Brilliant: grade 2 in the dispatch, the stamp, the sound and 8 coins", () => {
      const { dispatch, solve } = setup();
      solve();
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", hinted: false, grade: 2 }]);
      expect(tags()).toEqual(["Brilliant !! ×2"]);
      // The show starts when the piece lands.
      expect(fx.stamp).not.toHaveBeenCalled();
      wait(LAND_MS);
      expect(stamps()).toEqual(["BRILLIANT !!"]);
      expect(fx.stamp.mock.calls[0][2]).toBe("brass");
      expect(sounds()).toContain("brilliant");
      expect(fx.coins).toHaveBeenCalledTimes(1);
      expect(fx.coins.mock.calls[0][1]).toBe(INSIGHT_TARGET);
      expect(fx.coins.mock.calls[0][2]).toBe(8);
      expect(sounds().filter((s) => s === "coin")).toHaveLength(8);
    });

    it("an answer inside the second window is Great: grade 1", () => {
      const { dispatch, solve } = setup();
      wait(GRADE_WINDOWS_MS[1] + 1);
      solve();
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", hinted: false, grade: 1 }]);
      expect(tags()).toEqual(["Great ! ×1.5"]);
      wait(LAND_MS);
      expect(stamps()).toEqual(["GREAT !"]);
      expect(fx.coins.mock.calls[0][2]).toBe(5);
      expect(sounds()).not.toContain("brilliant");
    });

    it("a slow answer gets grade 0 and no stamp", () => {
      const { dispatch, solve } = setup();
      wait(GRADE_WINDOWS_MS[0] + 1);
      solve();
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", hinted: false, grade: 0 }]);
      expect(tags()).toEqual([]);
      wait(LAND_MS);
      expect(fx.stamp).not.toHaveBeenCalled();
      expect(fx.coins.mock.calls[0][2]).toBe(3);
    });

    it("the clock restarts with every exercise", () => {
      const { dispatch, solve } = setup();
      wait(GRADE_WINDOWS_MS[0] + 1);
      solve();
      wait(NEXT_EXERCISE_MS);
      solve();
      expect(actions(dispatch)[1]).toEqual({ type: "solve", lessonId: "pawn", hinted: false, grade: 2 });
    });

    it("the clock stands still while the game is paused", () => {
      const { dispatch, solve, rerender, props } = setup();
      wait(1000);
      rerender(<TrainingPanel {...props} paused />);
      wait(60_000);
      rerender(<TrainingPanel {...props} paused={false} />);
      wait(GRADE_WINDOWS_MS[1] - 1000);
      solve();
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", hinted: false, grade: 2 }]);
    });

    it("the clock stands still while a lesson card is open", () => {
      const state = makeState((s) => (s.introSeen = []));
      const { dispatch, solve, rerender, props } = setup({ state });
      expect(screen.getByRole("dialog", { name: "The Pawn" })).toBeInTheDocument();
      wait(60_000);
      fireEvent.click(screen.getByRole("button", { name: "Start training" }));
      // The reducer marks the lesson as seen: the card closes and the clock starts.
      rerender(<TrainingPanel {...props} state={{ ...state, introSeen: ["pawn"] }} />);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      wait(GRADE_WINDOWS_MS[1] + 1);
      solve();
      const solveAction = actions(dispatch).find((a) => a.type === "solve");
      expect(solveAction).toEqual({ type: "solve", lessonId: "pawn", hinted: false, grade: 1 });
    });

    it("passes no grade when the Hint was used, and shows none", () => {
      const { dispatch, solve } = setup();
      fireEvent.click(screen.getByRole("button", { name: "Hint" }));
      expect(screen.getByTestId("speed-meter")).toHaveAttribute("data-off");
      solve();
      // Strict: not even `grade: undefined`.
      expect(actions(dispatch)).toStrictEqual([{ type: "solve", lessonId: "pawn", hinted: true }]);
      expect(tags()).toEqual([]);
      wait(LAND_MS);
      expect(fx.stamp).not.toHaveBeenCalled();
      expect(sounds()).not.toContain("brilliant");
      expect(fx.coins.mock.calls[0][2]).toBe(2);
    });

    it("passes no grade after a mistake on the exercise", () => {
      const { dispatch, current, solve } = setup();
      playMove(current().solutions[0].from, wrongTarget(current()));
      solve();
      expect(actions(dispatch)).toStrictEqual([{ type: "mistake" }, { type: "solve", lessonId: "pawn", hinted: true }]);
      wait(LAND_MS);
      expect(fx.stamp).not.toHaveBeenCalled();
    });

    it("shows the reward the reducer pays: manualReward with the dispatched options", () => {
      const state = makeState((s) => (s.combo = 4));
      const { solve } = setup({ state });
      wait(GRADE_WINDOWS_MS[1] + 1);
      solve();
      wait(LAND_MS);
      const paid = manualReward(state, "pawn", { hinted: false, grade: 1 });
      expect(paid).toBeGreaterThan(manualReward(state, "pawn", { hinted: false, grade: 0 }));
      expect(fx.floatText).toHaveBeenCalledWith(expect.anything(), `+${formatNumber(paid)}`, "brass");
    });

    it("shows the hinted reward for a hinted solve", () => {
      const state = makeState();
      const { solve } = setup({ state });
      fireEvent.click(screen.getByRole("button", { name: "Hint" }));
      solve();
      wait(LAND_MS);
      const paid = manualReward(state, "pawn", { hinted: true });
      expect(fx.floatText).toHaveBeenCalledWith(expect.anything(), `+${formatNumber(paid)}`, "brass");
    });
  });

  describe("feedback", () => {
    it("is cleared together with the next exercise", () => {
      const { solve } = setup();
      expect(screen.getByTestId("coach-tip").textContent).toContain(LESSONS.pawn.tip);
      solve();
      expect(feedback().textContent).not.toBe("");
      expect(screen.queryByTestId("coach-tip")).not.toBeInTheDocument();

      wait(NEXT_EXERCISE_MS);
      expect(feedback().textContent).toBe("");
      expect(tags()).toEqual([]);
      expect(screen.queryByTestId("ring-good")).not.toBeInTheDocument();
      expect(document.querySelector("[data-moving]")).toBeNull();
      expect(screen.getByTestId("coach-tip")).toBeInTheDocument();
    });

    it("a wrong answer's message stays until the exercise is solved, then goes with it", () => {
      const { current, solve } = setup();
      playMove(current().solutions[0].from, wrongTarget(current()));
      const message = feedback().textContent;
      expect(feedback()).toHaveClass("text-bad");
      expect(message).not.toBe("");
      wait(10_000);
      expect(feedback().textContent).toBe(message);

      solve();
      expect(feedback()).toHaveClass("text-good");
      wait(NEXT_EXERCISE_MS);
      expect(feedback().textContent).toBe("");
      expect(screen.queryByTestId("ring-bad")).not.toBeInTheDocument();
    });

    it("does not linger when the lesson changes", () => {
      const state = makeState((s) => (s.lessons.rook.unlocked = true));
      const { current, rerender, props } = setup({ state });
      playMove(current().solutions[0].from, wrongTarget(current()));
      expect(feedback().textContent).not.toBe("");
      rerender(<TrainingPanel {...props} activeLesson="rook" />);
      expect(feedback().textContent).toBe("");
    });
  });

  describe("wrong answer", () => {
    it("dispatches a mistake, keeps the exercise and pays the later solve as hinted", () => {
      const { dispatch, exercises, current, solve } = setup();
      const ex = current();
      const target = wrongTarget(ex);
      playMove(ex.solutions[0].from, target);

      expect(actions(dispatch)).toEqual([{ type: "mistake" }]);
      expect(sounds()).toEqual(["wrong"]);
      expect(feedback()).toHaveClass("text-bad");
      expect(feedback().textContent).not.toBe("");
      // A red ring and a red puff on the square, and the piece shakes its head.
      expect(screen.getByTestId("ring-bad")).toBeInTheDocument();
      expect(fx.burst).toHaveBeenCalledWith(expect.anything(), "puffRed");
      expect(document.querySelector(".ig-bd-no-a")).toBeInTheDocument();
      expect(fx.stamp).not.toHaveBeenCalled();

      wait(5000);
      expect(exercises).toHaveLength(1);

      solve();
      expect(actions(dispatch)[1]).toEqual({ type: "solve", lessonId: "pawn", hinted: true });
    });

    it("shakes the board with an ig-shake class, alternating on the next one", () => {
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

    it("breaks a running combo visibly and audibly", () => {
      const { current } = setup({ state: makeState((s) => ((s.combo = 6), trained(s))) });
      expect(screen.queryByTestId("combo-break")).not.toBeInTheDocument();
      playMove(current().solutions[0].from, wrongTarget(current()));
      expect(fx.floatText).toHaveBeenCalledWith(expect.anything(), "Combo lost", "bad");
      wait(140);
      expect(sounds()).toEqual(["wrong", "comboBreak"]);
    });

    it("has no combo to break at a streak of 0", () => {
      const { current } = setup();
      playMove(current().solutions[0].from, wrongTarget(current()));
      wait(1000);
      expect(sounds()).toEqual(["wrong"]);
      expect(fx.floatText).not.toHaveBeenCalled();
    });
  });

  describe("combo", () => {
    it("shows the flame lit with the multiplier, cold at a streak of 0", () => {
      const { unmount } = setup({ state: makeState(trained) });
      expect(screen.getByTestId("combo-value").textContent).toBe("×1");
      expect(document.querySelector(".ig-tr-flame-cold")).toBeInTheDocument();
      unmount();
      setup({ state: makeState((s) => ((s.combo = 5), trained(s))) });
      expect(screen.getByTestId("combo-value").textContent).toBe("×1.5");
      expect(document.querySelector(".ig-tr-flame")).toBeInTheDocument();
      expect(document.querySelector(".ig-tr-flame-cold")).not.toBeInTheDocument();
    });

    it("the flame puffs out when the streak is lost", () => {
      const state = makeState((s) => ((s.combo = 6), trained(s)));
      const { current, rerender, props } = setup({ state });
      playMove(current().solutions[0].from, wrongTarget(current()));
      // The reducer resets the streak.
      rerender(<TrainingPanel {...props} state={{ ...state, combo: 0 }} />);
      expect(screen.getByTestId("combo-break")).toBeInTheDocument();
      expect(document.querySelector(".ig-tr-flame-cold")).toBeInTheDocument();
    });

    it("pops with the combo sound when the multiplier reaches a new whole step", () => {
      // 1.9 → 2.0 with this solve.
      const { solve } = setup({ state: makeState((s) => ((s.combo = 9), trained(s))) });
      solve();
      wait(LAND_MS + 140);
      expect(sounds()).toContain("combo");
      expect(stamps()).toContain("COMBO ×2");
    });

    it("stays quiet between steps, and for hinted solves", () => {
      const first = setup({ state: makeState((s) => (s.combo = 4)) });
      first.solve();
      wait(NEXT_EXERCISE_MS);
      expect(sounds()).not.toContain("combo");
      first.unmount();

      const hinted = setup({ state: makeState((s) => (s.combo = 9)) });
      fireEvent.click(screen.getByRole("button", { name: "Hint" }));
      hinted.solve();
      wait(NEXT_EXERCISE_MS);
      expect(sounds()).not.toContain("combo");
    });

    it("raises the pitch of the coin sound with the combo", () => {
      const steps = (combo: number) => {
        vi.mocked(playSfx).mockClear();
        const { solve, unmount } = setup({ state: makeState((s) => (s.combo = combo)) });
        solve();
        wait(LAND_MS);
        const out = vi
          .mocked(playSfx)
          .mock.calls.filter((c) => c[0] === "coin")
          .map((c) => (c[2] as { step: number }).step);
        unmount();
        return out;
      };
      const cold = steps(0);
      const hot = steps(15);
      expect(cold[0]).toBe(0);
      // Every coin of one reward is a step higher than the one before.
      expect(cold[1]).toBe(cold[0] + 1);
      expect(hot[0]).toBeGreaterThan(cold[0]);
    });
  });

  describe("move show", () => {
    it("a checkmate gets the stamp, the mate sound and a small shake", () => {
      const { solve, current } = setup({ lesson: "mate1" });
      expect(current().lessonId).toBe("mate1");
      solve();
      wait(LAND_MS + 80);
      expect(stamps()).toEqual(["BRILLIANT !!", "CHECKMATE!"]);
      expect(sounds()).toContain("mate");
      expect(document.querySelector("[data-toppled]")).toBeInTheDocument();
      wait(NEXT_EXERCISE_MS - LAND_MS - 80 - 1);
      expect(fx.shake).toHaveBeenCalledWith(2);
      expect(fx.burst).toHaveBeenCalledWith(expect.anything(), "confetti");
    });

    it("a second click skips to the next exercise and still pays out on screen", () => {
      const { exercises, solve } = setup();
      solve();
      // The tail of a double click does not skip.
      clickSquare(0);
      expect(exercises).toHaveLength(1);
      wait(SKIP_GUARD_MS);
      expect(SKIP_GUARD_MS).toBeLessThan(LAND_MS);
      expect(fx.coins).not.toHaveBeenCalled();

      clickSquare(0);
      expect(exercises).toHaveLength(2);
      expect(fx.coins).toHaveBeenCalledTimes(1);
      expect(fx.floatText).toHaveBeenCalledTimes(1);
      expect(feedback().textContent).toBe("");
      // The pending "next exercise" timer is gone: nothing else loads later.
      wait(NEXT_EXERCISE_MS * 2);
      expect(exercises).toHaveLength(2);
      expect(fx.coins).toHaveBeenCalledTimes(1);
    });

    it("Enter skips the reveal too", () => {
      const { exercises, solve } = setup();
      solve();
      wait(SKIP_GUARD_MS);
      fireEvent.keyDown(window, { key: "Enter" });
      expect(exercises).toHaveLength(2);
      // Outside a reveal the key does nothing.
      fireEvent.keyDown(window, { key: "Enter" });
      expect(exercises).toHaveLength(2);
    });

    it("leaves no timer behind when it unmounts in the middle of a reveal", () => {
      const { solve, unmount } = setup({ lesson: "mate1" });
      solve();
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("reduced motion", () => {
    const cases: [string, () => GameState][] = [
      ["the game setting", () => makeState((s) => ((s.settings.reducedMotion = true), (s.combo = 9)))],
      [
        "the system preference",
        () => {
          osMotion.reduced = true;
          return makeState((s) => (s.combo = 9));
        },
      ],
    ];
    it.each(cases)("with %s: no stamps, the same facts as text, rewards at once", (_name, makeReduced) => {
      const { dispatch, solve } = setup({ state: makeReduced(), lesson: "mate1" });
      solve();
      // Same dispatch as with motion.
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "mate1", hinted: false, grade: 2 }]);
      // What the stamps would say is in the feedback line instead.
      expect(tags()).toEqual(["Brilliant !! ×2", "CHECKMATE!", "Combo ×2"]);
      expect(feedback().textContent).toContain("CHECKMATE! ");
      // Nothing waits for an animation that does not play.
      expect(fx.coins).toHaveBeenCalledTimes(1);
      expect(fx.floatText).toHaveBeenCalledTimes(1);
      wait(NEXT_EXERCISE_MS);
      expect(fx.stamp).not.toHaveBeenCalled();
      // The sounds still play.
      expect(sounds()).toEqual(expect.arrayContaining(["correct", "mate", "brilliant", "combo", "coin"]));
    });

    it("a wrong answer still says what was wrong", () => {
      const { current } = setup({ state: makeState((s) => (s.settings.reducedMotion = true)) });
      playMove(current().solutions[0].from, wrongTarget(current()));
      expect(feedback()).toHaveClass("text-bad");
      expect(feedback().textContent).not.toBe("");
      expect(screen.getByTestId("ring-bad")).toBeInTheDocument();
    });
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

  it("does not show legal-move dots while solving without a hint (learning mode over)", () => {
    setup({ state: makeState((s) => (s.lessons.pawn.mastery = masteryThreshold(1))) });
    expect(screen.queryAllByTestId("dot")).toHaveLength(0);
    expect(screen.queryByTestId("learning-mode")).not.toBeInTheDocument();
  });

  describe("learning mode (SPEC §12.5)", () => {
    it("shows the selected piece's legal squares for free and keeps the solve un-hinted", () => {
      const { dispatch, current, solve } = setup();
      const ex = current();
      const from = ex.solutions[0].from;
      // Select the piece (unless the exercise already picked the only one).
      if (!/, selected/.test(squareButton(from).getAttribute("aria-label") ?? "")) clickSquare(from);
      expect(screen.getAllByTestId("dot").length).toBe(legalTargets(ex, from).length);
      expect(screen.queryByTestId("hint-pulse")).not.toBeInTheDocument();
      expect(screen.getByTestId("learning-mode").textContent).toBe(
        `Learning mode: legal squares are shown. ${masteryThreshold(1)} more solves until it ends`,
      );
      // The reward preview is the full one, not the hint's.
      expect(screen.getByTestId("reward-preview").textContent).toBe(
        `+${formatNumber(manualRewardPreview(makeState(), "pawn").normal)} Insight`,
      );
      solve();
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", hinted: false, grade: 2 }]);
    });

    it("counts the remaining solves down and says 1 solve", () => {
      setup({ state: makeState((s) => (s.lessons.pawn.mastery = masteryThreshold(1) - 1)) });
      expect(screen.getByTestId("learning-mode").textContent).toContain("1 more solve until it ends");
    });

    it("hides the combo while it is on; the combo shows again once it ends", () => {
      const { unmount } = setup({ state: makeState((s) => (s.combo = 5)) });
      expect(screen.queryByTestId("combo")).not.toBeInTheDocument();
      unmount();
      setup({ state: makeState((s) => ((s.combo = 5), trained(s))) });
      expect(screen.getByTestId("combo-value").textContent).toBe("×1.5");
    });

    it("is off at mastery level 1 and in lessons that are not about one piece's moves", () => {
      const { unmount } = setup({ state: makeState((s) => (s.lessons.pawn.mastery = masteryThreshold(1))) });
      expect(screen.queryByTestId("learning-mode")).not.toBeInTheDocument();
      unmount();
      setup({ lesson: "mate1" });
      expect(screen.queryByTestId("learning-mode")).not.toBeInTheDocument();
    });
  });

  it("marks the board for the tutorial ring", () => {
    setup();
    expect(screen.getByTestId("board-frame")).toHaveAttribute("data-tutorial", TUTORIAL_ANCHOR.board);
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
    const start = screen.getByRole("button", { name: "Start training" });
    // The tutorial's first ring sits on this button.
    expect(start).toHaveAttribute("data-tutorial", TUTORIAL_ANCHOR.lessonStart);
    fireEvent.click(start);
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

    it("demonstrates solutions with engine solves, in the light form", () => {
      const state = engineState();
      const { dispatch, exercises } = setup({ state });
      wait(ENGINE_INTERVAL_MS);
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", source: "engine" }]);
      expect(screen.getByText("Analysis Engine demonstrating")).toBeInTheDocument();
      // The move is animated like any other.
      expect(document.querySelector("[data-moving]")).toBeInTheDocument();
      expect(playSfx).not.toHaveBeenCalled();

      wait(LAND_MS);
      // One soft sound and at most one small coin; no "correct", no coin sounds, no stamps.
      expect(vi.mocked(playSfx).mock.calls).toEqual([
        ["move", { ...state.settings, volume: state.settings.volume * LIGHT_VOLUME }],
      ]);
      expect(fx.coins).toHaveBeenCalledTimes(1);
      expect(fx.coins.mock.calls[0][2]).toBe(1);
      expect(fx.coins.mock.calls[0][3]).toEqual({ pulse: false });

      wait(NEXT_EXERCISE_MS - LAND_MS);
      expect(exercises).toHaveLength(2);
      wait(ENGINE_INTERVAL_MS - NEXT_EXERCISE_MS);
      expect(actions(dispatch).filter((a) => a.type === "solve")).toHaveLength(2);
      wait(NEXT_EXERCISE_MS);
      expect(fx.stamp).not.toHaveBeenCalled();
      expect(fx.shake).not.toHaveBeenCalled();
      expect(fx.floatText).not.toHaveBeenCalled();
      expect(sounds().every((s) => s === "move")).toBe(true);
    });

    it("shows a small +reward by the reward line and removes it after FLOAT_MS", () => {
      const { unmount } = setup({ state: engineState() });
      expect(document.querySelector(".ig-float-up")).not.toBeInTheDocument();
      wait(ENGINE_INTERVAL_MS);
      const float = document.querySelector(".ig-float-up");
      expect(float).toBeInTheDocument();
      expect(float?.textContent).toMatch(/^\+/);
      wait(FLOAT_MS - 1);
      expect(document.querySelector(".ig-float-up")).toBeInTheDocument();
      wait(1);
      expect(document.querySelector(".ig-float-up")).not.toBeInTheDocument();

      wait(ENGINE_INTERVAL_MS - FLOAT_MS);
      expect(document.querySelector(".ig-float-up")).toBeInTheDocument();
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("a manual solve has no in-panel float: its reward flies from the board", () => {
      const { solve } = setup();
      solve();
      wait(LAND_MS);
      expect(document.querySelector(".ig-float-up")).not.toBeInTheDocument();
      expect(fx.floatText).toHaveBeenCalledTimes(1);
    });

    it("waits after manual board input", () => {
      const { dispatch, current } = setup({ state: engineState() });
      const ex = current();
      playMove(ex.solutions[0].from, wrongTarget(ex));
      wait(ENGINE_PAUSE_MS - 1000);
      expect(actions(dispatch).some((a) => a.type === "solve")).toBe(false);
      wait(ENGINE_INTERVAL_MS + 1000);
      expect(actions(dispatch)).toContainEqual({ type: "solve", lessonId: "pawn", source: "engine" });
    });

    it("keeps solving in the background (another mode shown): no keys, no clicks, no effects", () => {
      const { dispatch, exercises, props, rerender, current } = setup({ state: engineState() });
      rerender(<TrainingPanel {...props} background />);
      fx.clearStamps.mockClear();
      const first = current();
      wait(ENGINE_INTERVAL_MS);
      expect(actions(dispatch)).toEqual([{ type: "solve", lessonId: "pawn", source: "engine" }]);
      wait(NEXT_EXERCISE_MS);
      expect(exercises.length).toBeGreaterThan(1);
      wait(ENGINE_INTERVAL_MS * 4);
      const engineSolves = actions(dispatch).filter((a) => a.type === "solve" && a.source === "engine");
      // One per ENGINE_INTERVAL_MS, as on the stage.
      expect(engineSolves).toHaveLength(5);
      // Nothing flies, sounds or stamps from the hidden board; the shown mode's stamps stay.
      expect(fx.coins).not.toHaveBeenCalled();
      expect(fx.burst).not.toHaveBeenCalled();
      expect(fx.floatText).not.toHaveBeenCalled();
      expect(fx.stamp).not.toHaveBeenCalled();
      expect(fx.clearStamps).not.toHaveBeenCalled();
      expect(playSfx).not.toHaveBeenCalled();
      expect(document.querySelector(".ig-float-up")).not.toBeInTheDocument();
      // Keys and board clicks do nothing.
      fireEvent.keyDown(window, { key: "h" });
      fireEvent.keyDown(window, { key: "n" });
      expect(screen.queryByTestId("hint-pulse")).not.toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      const before = dispatch.mock.calls.length;
      const ex = current();
      expect(ex).not.toBe(first);
      playMove(ex.solutions[0].from, wrongTarget(ex));
      expect(dispatch.mock.calls.length).toBe(before);
      expect(actions(dispatch).some((a) => a.type === "mistake")).toBe(false);

      // Back on the stage: a normal board that answers clicks, effects and sounds again.
      rerender(<TrainingPanel {...props} background={false} />);
      wait(NEXT_EXERCISE_MS);
      dispatch.mockClear();
      const shown = current();
      playMove(shown.solutions[0].from, shown.solutions[0].to);
      expect(actions(dispatch)[0]).toMatchObject({ type: "solve", lessonId: "pawn" });
      expect(sounds()).toContain("correct");
    });

    it("drops the effects of a manual solve when it goes to the background mid-reveal", () => {
      const { props, rerender, solve } = setup();
      solve();
      rerender(<TrainingPanel {...props} background />);
      expect(fx.clearStamps).toHaveBeenCalled();
      wait(LAND_MS + NEXT_EXERCISE_MS);
      expect(fx.coins).not.toHaveBeenCalled();
      expect(fx.floatText).not.toHaveBeenCalled();
    });

    it("does not open the lesson card in the background", () => {
      const state = makeState((s) => (s.introSeen = []));
      const { props, rerender } = setup({ state });
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      rerender(<TrainingPanel {...props} background />);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("stays quiet while paused", () => {
      const { dispatch } = setup({ state: engineState(), paused: true });
      wait(ENGINE_INTERVAL_MS * 5);
      fireEvent.keyDown(window, { key: "h" });
      expect(dispatch).not.toHaveBeenCalled();
      expect(screen.queryByTestId("hint-pulse")).not.toBeInTheDocument();
    });
  });
});
