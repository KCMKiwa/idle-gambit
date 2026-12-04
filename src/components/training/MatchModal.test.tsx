import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialState, matchTimerSeconds, rivalById, type GameAction } from "@/lib/game";
import type { Exercise } from "@/lib/puzzles";
import { NEXT_QUESTION_MS } from "./exercise";
import { MatchModal } from "./MatchModal";
import { playMove, wrongTarget } from "./test-helpers";

const pete = rivalById("pete")!;

function setup() {
  const state = createInitialState(0);
  const dispatch = vi.fn<(a: GameAction) => void>();
  const onClose = vi.fn();
  const questions: Exercise[] = [];
  render(
    <MatchModal
      state={state}
      rivalId="pete"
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
  return { state, dispatch, onClose, questions, current, results };
}

function answerCorrectly(ex: Exercise) {
  const sol = ex.solutions[0];
  playMove(sol.from, sol.to);
}

function answerWrong(ex: Exercise) {
  playMove(ex.solutions[0].from, wrongTarget(ex));
}

describe("MatchModal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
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
    fireEvent.click(screen.getByRole("button", { name: "Start match" }));
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();

    for (let i = 0; i < pete.questions; i++) {
      expect(questions).toHaveLength(i + 1);
      expect(screen.getByText(`Question ${i + 1} / ${pete.questions}`)).toBeInTheDocument();
      answerCorrectly(current());
      expect(screen.getByTestId("ring-good")).toBeInTheDocument();
      expect(screen.queryByText("The board shows a correct move.")).not.toBeInTheDocument();
      act(() => vi.advanceTimersByTime(NEXT_QUESTION_MS));
    }

    expect(results()).toHaveLength(1);
    expect(results()[0]).toMatchObject({ type: "matchResult", rivalId: "pete", won: true, mistakes: 0 });
    expect(typeof (results()[0] as { now: number }).now).toBe("number");
    expect(dispatch.mock.calls.some((c) => c[0].type === "solve" || c[0].type === "mistake")).toBe(false);
    expect(screen.getByRole("dialog", { name: "Match won" })).toBeInTheDocument();
    expect(screen.getByText("All production is doubled.")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(60_000));
    expect(results()).toHaveLength(1);
  });

  it("a timeout counts as a mistake", () => {
    const { state, current, results } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Start match" }));
    act(() => vi.advanceTimersByTime(matchTimerSeconds(state) * 1000 + 200));
    expect(screen.getByText(/^Time is up\./)).toBeInTheDocument();
    expect(screen.getByText("The board shows a correct move.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    for (let i = 1; i < pete.questions; i++) {
      answerCorrectly(current());
      act(() => vi.advanceTimersByTime(NEXT_QUESTION_MS));
    }
    expect(results()).toHaveLength(1);
    expect(results()[0]).toMatchObject({ won: true, mistakes: 1 });
  });

  it("ends early as soon as the match is lost", () => {
    const { questions, current, results } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Start match" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Start match" }));
    fireEvent.click(screen.getByRole("button", { name: "Forfeit" }));
    expect(results()).toHaveLength(1);
    expect(results()[0]).toMatchObject({ won: false, mistakes: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Back to training" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
