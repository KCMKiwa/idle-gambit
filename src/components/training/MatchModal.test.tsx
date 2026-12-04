import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialState, matchTimerSeconds, rivalById, type GameAction, type GameState, type RivalId } from "@/lib/game";
import type { Exercise } from "@/lib/puzzles";
import { playSfx } from "@/lib/sfx";
import { ALL_DUEL_LINES, DUEL_LINES, RIVAL_GREETINGS } from "./duel";
import { NEXT_QUESTION_MS } from "./exercise";
import { MatchModal } from "./MatchModal";
import { LAND_MS } from "./motion";
import { LIGHT_VOLUME } from "./moveShow";
import { playMove, wrongTarget } from "./test-helpers";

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

const pete = rivalById("pete")!;
const queenie = rivalById("queenie")!;
const champion = rivalById("champion")!;

function setup(opts: { rivalId?: RivalId; patch?: (s: GameState) => void } = {}) {
  const state = createInitialState(0);
  opts.patch?.(state);
  const dispatch = vi.fn<(a: GameAction) => void>();
  const onClose = vi.fn();
  const questions: Exercise[] = [];
  const utils = render(
    <MatchModal
      state={state}
      rivalId={opts.rivalId ?? "pete"}
      dispatch={dispatch}
      onClose={onClose}
      seed={11}
      onExercise={(ex, i) => {
        questions[i] = ex;
      }}
    />,
  );
  const current = () => questions[questions.length - 1];
  const results = () => dispatch.mock.calls.map((c) => c[0]).filter((a) => a.type === "matchResult");
  return { ...utils, state, dispatch, onClose, questions, current, results };
}

function answerCorrectly(ex: Exercise) {
  const sol = ex.solutions[0];
  playMove(sol.from, sol.to);
}

function answerWrong(ex: Exercise) {
  playMove(ex.solutions[0].from, wrongTarget(ex));
}

const start = () => fireEvent.click(screen.getByRole("button", { name: "Start match" }));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const sounds = () => vi.mocked(playSfx).mock.calls.map((c) => c[0]);
const speech = () => screen.getByTestId("duel-speech").textContent ?? "";
const hearts = () => screen.getByTestId("duel-hearts");
const fuse = () => screen.getByRole("progressbar", { name: "Time left" });

describe("MatchModal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(playSfx).mockClear();
    for (const spy of Object.values(fx)) spy.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the rules and closes without a result on Not yet", () => {
    const { state, dispatch, onClose } = setup();
    expect(screen.getByRole("dialog", { name: pete.name })).toBeInTheDocument();
    expect(screen.getByText(pete.title)).toBeInTheDocument();
    expect(screen.getByText(`${matchTimerSeconds(state)} s`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("a full win dispatches one matchResult with won: true", () => {
    const { dispatch, questions, current, results } = setup();
    start();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();

    for (let i = 0; i < pete.questions; i++) {
      expect(questions).toHaveLength(i + 1);
      expect(screen.getByText(`Question ${i + 1} / ${pete.questions}`)).toBeInTheDocument();
      answerCorrectly(current());
      expect(screen.getByTestId("ring-good")).toBeInTheDocument();
      expect(screen.queryByText("The board shows a correct move.")).not.toBeInTheDocument();
      expect(fx.clearStamps).toHaveBeenCalledTimes(i);
      wait(NEXT_QUESTION_MS);
      // The answered question's stamps go before the next question (or the result screen).
      expect(fx.clearStamps).toHaveBeenCalledTimes(i + 1);
    }

    expect(results()).toHaveLength(1);
    expect(results()[0]).toMatchObject({ type: "matchResult", rivalId: "pete", won: true, mistakes: 0 });
    expect(typeof (results()[0] as { now: number }).now).toBe("number");
    expect(dispatch.mock.calls.some((c) => c[0].type === "solve" || c[0].type === "mistake")).toBe(false);
    expect(screen.getByRole("dialog", { name: "Match won" })).toBeInTheDocument();
    expect(screen.getByText("All production is doubled.")).toBeInTheDocument();
    // The exam title counts 5 × the rival's index checkmates (SPEC §12.6).
    expect(screen.getByTestId("exam-checkmates")).toHaveTextContent("+5 checkmates");

    wait(60_000);
    expect(results()).toHaveLength(1);
  });

  it("a timeout counts as a mistake", () => {
    const { state, current, results } = setup();
    start();
    wait(matchTimerSeconds(state) * 1000 + 200);
    expect(screen.getByText(/^Time is up\./)).toBeInTheDocument();
    expect(screen.getByText("The board shows a correct move.")).toBeInTheDocument();
    expect(DUEL_LINES.lastHeart).toContain(speech());
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    for (let i = 1; i < pete.questions; i++) {
      answerCorrectly(current());
      wait(NEXT_QUESTION_MS);
    }
    expect(results()).toHaveLength(1);
    expect(results()[0]).toMatchObject({ won: true, mistakes: 1 });
  });

  it("ends early as soon as the match is lost", () => {
    const { questions, current, results } = setup();
    start();
    answerWrong(current());
    expect(screen.getByText("The board shows a correct move.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    answerWrong(current());
    expect(results()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "See result" }));

    expect(questions).toHaveLength(2);
    expect(results()).toHaveLength(1);
    expect(results()[0]).toMatchObject({ rivalId: "pete", won: false, mistakes: 2 });
    expect(screen.getByRole("dialog", { name: "Match lost" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to training" })).toBeInTheDocument();
  });

  it("Forfeit counts as a loss", () => {
    const { results, onClose } = setup();
    start();
    fireEvent.click(screen.getByRole("button", { name: "Forfeit" }));
    expect(results()).toHaveLength(1);
    expect(results()[0]).toMatchObject({ won: false, mistakes: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Back to training" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe("duel", () => {
    it("the intro is a face-off: the rival greets and the allowed mistakes are hearts", () => {
      setup();
      expect(speech()).toBe(RIVAL_GREETINGS.pete);
      expect(hearts()).toHaveAccessibleName("1 mistake left");
      expect(screen.getByText("You")).toBeInTheDocument();
      expect(screen.getByText(`Elo ${pete.elo}`)).toBeInTheDocument();
    });

    it("shows one heart per allowed mistake and breaks one with every mistake", () => {
      const { current } = setup({ rivalId: "queenie" });
      expect(queenie.kind).toBe("exam");
      expect(queenie.allowedMistakes).toBe(1);
      start();
      expect(hearts()).toHaveAccessibleName("1 mistake left");
      expect(hearts()).toHaveAttribute("data-left", "1");
      expect(screen.queryAllByTestId("duel-heart-broken")).toHaveLength(0);

      answerWrong(current());
      expect(hearts()).toHaveAccessibleName("0 mistakes left");
      expect(screen.getAllByTestId("duel-heart-broken")).toHaveLength(1);
      // The heart breaks with its own sound, after the "wrong" buzz.
      expect(sounds()).toEqual(["click", "wrong"]);
      wait(160);
      expect(sounds()).toEqual(["click", "wrong", "heartBreak"]);
      expect(fx.burst).toHaveBeenCalledWith(expect.anything(), "puffRed");
      // The last heart is gone: the rival warns, the match goes on.
      expect(DUEL_LINES.lastHeart).toContain(speech());
      expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      // A right answer costs no heart.
      answerCorrectly(current());
      expect(hearts()).toHaveAttribute("data-left", "0");
      expect(screen.getAllByTestId("duel-heart-broken")).toHaveLength(1);
    });

    it("does not run an exam for a game rival: it says so and closes", () => {
      const { onClose, results } = setup({ rivalId: "champion" });
      expect(champion.kind).toBe("game");
      expect(screen.queryByRole("button", { name: "Start match" })).toBeNull();
      expect(screen.queryByTestId("duel-hearts")).toBeNull();
      expect(screen.getByText(/full game/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Back to training" }));
      expect(onClose).toHaveBeenCalled();
      expect(results()).toHaveLength(0);
    });

    it("the hearts on the result screen show what is left", () => {
      const { current } = setup();
      start();
      answerWrong(current());
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      answerWrong(current());
      fireEvent.click(screen.getByRole("button", { name: "See result" }));
      expect(hearts()).toHaveAccessibleName("0 mistakes left");
      expect(DUEL_LINES.lost).toContain(speech());
    });

    it("the rival reacts to every answer with a line of its own", () => {
      const { current } = setup();
      start();
      expect(DUEL_LINES.start).toContain(speech());
      answerCorrectly(current());
      expect(DUEL_LINES.correct).toContain(speech());
      wait(NEXT_QUESTION_MS);
      expect(DUEL_LINES.next).toContain(speech());
      for (const line of ALL_DUEL_LINES) expect(line).not.toMatch(/—/);
    });

    it("the board shakes on a wrong answer and shows the solution quietly", () => {
      const { state, current } = setup();
      start();
      const board = screen.getByRole("group", { name: "Match board" });
      expect(board.className).not.toMatch(/ig-shake-/);
      answerWrong(current());
      expect(board).toHaveClass("ig-shake-a");
      expect(document.querySelector("[data-moving]")).toBeInTheDocument();
      wait(LAND_MS);
      expect(vi.mocked(playSfx).mock.calls).toContainEqual([
        "move",
        { ...state.settings, volume: state.settings.volume * LIGHT_VOLUME },
      ]);
      wait(2000);
      expect(fx.stamp).not.toHaveBeenCalled();
    });

    it("a right answer plays the move at full volume and does not shake", () => {
      const { state, current } = setup();
      start();
      answerCorrectly(current());
      expect(screen.getByRole("group", { name: "Match board" }).className).not.toMatch(/ig-shake-/);
      wait(LAND_MS);
      const moves = vi.mocked(playSfx).mock.calls.filter((c) => c[0] === "move" || c[0] === "capture");
      expect(moves).toHaveLength(1);
      expect(moves[0][1]).toEqual(state.settings);
      expect(sounds()).not.toContain("heartBreak");
    });

    it("the fuse is a progressbar that burns down and freezes with the answer", () => {
      const { state, current } = setup();
      const seconds = matchTimerSeconds(state);
      start();
      expect(fuse()).toHaveAttribute("aria-valuemax", String(seconds));
      expect(fuse()).toHaveAttribute("aria-valuenow", String(seconds));
      expect(document.querySelector(".ig-duel-fuse-spark")).toBeInTheDocument();
      wait(5000);
      expect(fuse()).toHaveAttribute("aria-valuenow", String(seconds - 5));
      expect(fuse()).not.toHaveClass("ig-duel-fuse-low");

      answerCorrectly(current());
      wait(1000);
      expect(fuse()).toHaveAttribute("aria-valuenow", String(seconds - 5));
      expect(document.querySelector(".ig-duel-fuse-spark")).not.toBeInTheDocument();
    });

    it("the fuse turns red near the end", () => {
      const { state } = setup();
      const seconds = matchTimerSeconds(state);
      start();
      wait(seconds * 1000 * 0.8);
      expect(fuse()).toHaveClass("ig-duel-fuse-low");
    });

    it("the fuse respects relaxed timers", () => {
      const normal = setup();
      const base = matchTimerSeconds(normal.state);
      normal.unmount();

      const { state } = setup({ patch: (s) => (s.settings.relaxedTimers = true) });
      const relaxed = matchTimerSeconds(state);
      expect(relaxed).toBeGreaterThan(base);
      expect(screen.getByText(`${relaxed} s`)).toBeInTheDocument();
      start();
      expect(fuse()).toHaveAttribute("aria-valuemax", String(relaxed));
      // Still running when the normal time is over.
      wait(base * 1000 + 200);
      expect(screen.queryByText(/^Time is up\./)).not.toBeInTheDocument();
      wait((relaxed - base) * 1000);
      expect(screen.getByText(/^Time is up\./)).toBeInTheDocument();
    });

    it("the round pips count right and wrong answers", () => {
      const { current } = setup();
      start();
      const pips = () => screen.getByTestId("duel-pips");
      expect(pips()).toHaveAccessibleName("0 correct answers, 0 mistakes");
      expect(pips().children).toHaveLength(pete.questions);
      answerCorrectly(current());
      expect(pips()).toHaveAccessibleName("1 correct answer, 0 mistakes");
      wait(NEXT_QUESTION_MS);
      answerWrong(current());
      expect(pips()).toHaveAccessibleName("1 correct answer, 1 mistake");
      expect(pips().querySelectorAll(".ig-duel-pip-good")).toHaveLength(1);
      expect(pips().querySelectorAll(".ig-duel-pip-bad")).toHaveLength(1);
    });

    it("a win is celebrated once: the title sound and confetti", () => {
      const { current } = setup();
      start();
      for (let i = 0; i < pete.questions; i++) {
        answerCorrectly(current());
        wait(NEXT_QUESTION_MS);
      }
      expect(sounds().filter((s) => s === "title")).toHaveLength(1);
      expect(fx.burst.mock.calls.filter((c) => c[1] === "confetti")).toHaveLength(1);
      expect(DUEL_LINES.won).toContain(speech());
      wait(10_000);
      expect(sounds().filter((s) => s === "title")).toHaveLength(1);
    });

    it("a loss gets no confetti and no title sound", () => {
      setup();
      start();
      fireEvent.click(screen.getByRole("button", { name: "Forfeit" }));
      expect(sounds()).not.toContain("title");
      expect(fx.burst).not.toHaveBeenCalled();
    });

    it("with reduced motion the move's stamps are said as text", () => {
      const { current } = setup({ patch: (s) => (s.settings.reducedMotion = true) });
      start();
      answerCorrectly(current());
      wait(NEXT_QUESTION_MS);
      expect(fx.stamp).not.toHaveBeenCalled();
      expect(document.querySelector('[aria-live="polite"]')).toBeInTheDocument();
    });

    it("leaves none of its timers behind when it closes in the middle of a question", () => {
      const { current, unmount } = setup();
      // Whatever the dialog itself has pending before the match starts is not the match's.
      const before = vi.getTimerCount();
      start();
      answerWrong(current());
      expect(vi.getTimerCount()).toBeGreaterThan(before);
      unmount();
      expect(vi.getTimerCount()).toBe(before);
    });
  });
});
