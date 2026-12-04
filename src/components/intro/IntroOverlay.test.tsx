import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeState } from "@/components/testing";
import { clickSquare, squareButton } from "@/components/training/test-helpers";
import { RIVALS, type GameAction, type GameState } from "@/lib/game";
import { INTRO_MATE_MOVE } from "./introMate";
import { IntroOverlay } from "./IntroOverlay";
import { MATE_NUDGE } from "./IntroPages";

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

function setup(state: GameState = makeState()) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const onClose = vi.fn();
  render(<IntroOverlay state={state} dispatch={dispatch} onClose={onClose} />);
  return { dispatch, onClose };
}

const actions = (dispatch: ReturnType<typeof vi.fn>) => dispatch.mock.calls.map((c) => c[0] as GameAction);
const heading = () => screen.getByRole("heading", { level: 2 }).textContent;
const next = () => screen.getByRole("button", { name: /^(Next|Start playing)$/ });
const key = (k: string, target: Element | Window = window) => fireEvent.keyDown(target, { key: k });

function toMatePage() {
  for (let i = 0; i < 3; i++) fireEvent.click(next());
  expect(heading()).toBe("Your first checkmate");
}

describe("IntroOverlay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows four pages with the goal, the Elo ladder, the loop and the mission", () => {
    setup();
    expect(screen.getByRole("dialog", { name: "Welcome to the academy" })).toBeInTheDocument();
    expect(screen.getByText("You are about to learn chess for real.")).toBeInTheDocument();
    const ladder = screen.getByRole("img", { name: /^Elo ladder/ });
    for (const r of RIVALS) expect(ladder.textContent).toContain(String(r.elo));
    expect(ladder.textContent).toContain("400");
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();

    fireEvent.click(next());
    expect(heading()).toBe("How it works");
    expect(
      screen.getByText("First you do everything by hand. Later your academy does it for you."),
    ).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "The loop" }).querySelectorAll("li")).toHaveLength(4);

    fireEvent.click(next());
    expect(heading()).toBe("Your mission");
    expect(screen.getByText("Deliver 100,000 checkmates.")).toBeInTheDocument();
    expect(screen.getByTestId("intro-mission-count").textContent).toBe("Checkmates so far: 0 / 100,000");

    fireEvent.click(next());
    expect(heading()).toBe("Your first checkmate");
    // No way on before the mate (Skip still closes).
    expect(next()).toBeDisabled();
    expect(next().textContent).toBe("Next");
  });

  it("turns the pages with the arrow keys and Enter", () => {
    setup();
    key("ArrowRight");
    expect(heading()).toBe("How it works");
    key("Enter");
    expect(heading()).toBe("Your mission");
    key("ArrowLeft");
    expect(heading()).toBe("How it works");
    key("ArrowLeft");
    key("ArrowLeft");
    expect(heading()).toBe("Welcome to the academy");
    key("ArrowRight");
    key("ArrowRight");
    key("ArrowRight");
    key("ArrowRight");
    expect(heading()).toBe("Your first checkmate");
  });

  it("Esc skips: introSeen once and onClose once, even when pressed again", () => {
    const { dispatch, onClose } = setup();
    key("Escape");
    key("Escape");
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(actions(dispatch)).toEqual([{ type: "introSeen" }]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("the Skip button dispatches introSeen once", () => {
    const { dispatch, onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(actions(dispatch)).toEqual([{ type: "introSeen" }]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the focus inside: Tab wraps around", () => {
    setup();
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
    const last = next();
    last.focus();
    key("Tab", last);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Skip" }));
    key("Tab", document.activeElement as Element);
    fireEvent.keyDown(document.activeElement as Element, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  describe("the guided first checkmate", () => {
    it("a wrong move snaps back with a nudge and dispatches nothing", () => {
      const { dispatch } = setup();
      toMatePage();
      expect(screen.getByTestId("hint-pulse")).toBeInTheDocument();
      clickSquare(INTRO_MATE_MOVE.from);
      // The mating square is marked once the rook is picked up.
      expect(screen.getAllByTestId("dot")).toHaveLength(1);
      clickSquare(8); // a2: not far enough
      expect(screen.getByTestId("intro-nudge").textContent).toBe(MATE_NUDGE);
      expect(squareButton(INTRO_MATE_MOVE.from).getAttribute("aria-label")).toMatch(/^white rook on a1/);
      expect(actions(dispatch)).toEqual([]);
      expect(next()).toBeDisabled();
    });

    it("the mate counts checkmate 1, plays the stamp, and Start playing finishes", () => {
      const { dispatch, onClose } = setup();
      toMatePage();
      clickSquare(INTRO_MATE_MOVE.from);
      clickSquare(INTRO_MATE_MOVE.to);
      expect(actions(dispatch)).toEqual([{ type: "introCheckmate" }]);
      expect(screen.getByTestId("intro-mate-count").textContent).toBe("Checkmate 1 of 100,000");
      act(() => vi.advanceTimersByTime(1000));
      expect(fx.stamp.mock.calls.map((c) => c[1])).toContain("CHECKMATE!");
      expect(fx.burst.mock.calls.map((c) => c[1])).toContain("confetti");
      // More clicks on the board do nothing.
      clickSquare(INTRO_MATE_MOVE.to);
      expect(actions(dispatch)).toEqual([{ type: "introCheckmate" }]);

      expect(next().textContent).toBe("Start playing");
      fireEvent.click(next());
      expect(actions(dispatch)).toEqual([{ type: "introCheckmate" }, { type: "introSeen" }]);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("Enter on the last page finishes after the mate", () => {
      const { dispatch, onClose } = setup();
      toMatePage();
      key("Enter");
      expect(onClose).not.toHaveBeenCalled();
      clickSquare(INTRO_MATE_MOVE.from);
      clickSquare(INTRO_MATE_MOVE.to);
      key("Enter");
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(actions(dispatch)).toEqual([{ type: "introCheckmate" }, { type: "introSeen" }]);
    });
  });

  it("reopened from How to play (intro seen, mate counted): everything works, nothing is dispatched", () => {
    const state = makeState((s) => {
      s.tutorial.introSeen = true;
      s.tutorial.introCheckmate = true;
    });
    const { dispatch, onClose } = setup(state);
    toMatePage();
    clickSquare(INTRO_MATE_MOVE.from);
    clickSquare(INTRO_MATE_MOVE.to);
    expect(screen.getByTestId("intro-mate-count")).toBeInTheDocument();
    fireEvent.click(next());
    key("Escape");
    expect(dispatch).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
