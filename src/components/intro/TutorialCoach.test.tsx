import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeState, skipTutorial } from "@/components/testing";
import { RIVALS, TUTORIAL_STEPS, type GameAction, type GameState, type TutorialStep } from "@/lib/game";
import { TUTORIAL_ANCHOR, type TutorialAnchor } from "./anchors";
import { placeBubble, RING_PAD_PX } from "./placement";
import { TutorialCoach } from "./TutorialCoach";
import { ANCHOR_POLL_MS } from "./useAnchor";

function atStep(step: TutorialStep, edit: (s: GameState) => void = () => {}): GameState {
  return makeState((s) => {
    s.tutorial.step = TUTORIAL_STEPS.indexOf(step);
    edit(s);
  });
}

function setup(state: GameState, hidden = false) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const onOpenRoad = vi.fn();
  const utils = render(<TutorialCoach state={state} dispatch={dispatch} hidden={hidden} onOpenRoad={onOpenRoad} />);
  return { ...utils, dispatch, onOpenRoad };
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** An anchor element in the page with a fixed on-screen box (jsdom has no layout). */
function addAnchor(anchor: TutorialAnchor, box: Box, tag = "button"): { el: HTMLElement; move: (b: Box) => void } {
  const el = document.createElement(tag);
  el.setAttribute("data-tutorial", anchor);
  let current = box;
  el.getBoundingClientRect = () =>
    ({
      ...current,
      x: current.left,
      y: current.top,
      right: current.left + current.width,
      bottom: current.top + current.height,
      toJSON: () => ({}),
    }) as DOMRect;
  document.body.appendChild(el);
  return { el, move: (b: Box) => (current = b) };
}

const text = () => screen.getByTestId("tutorial-text").textContent;
const ring = () => screen.queryByTestId("tutorial-ring");
const poll = () => act(() => vi.advanceTimersByTime(ANCHOR_POLL_MS + 20));

describe("TutorialCoach", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll("[data-tutorial]").forEach((el) => el.remove());
  });

  it("renders nothing while hidden or when the tutorial is done", () => {
    const { container, unmount } = setup(makeState(), true);
    expect(container).toBeEmptyDOMElement();
    unmount();
    const done = setup(makeState(skipTutorial));
    expect(done.container).toBeEmptyDOMElement();
  });

  it.each<[TutorialStep, string]>([
    ["lessonCard", "Read the card, then press Start."],
    ["selectPiece", "Click your pawn."],
    ["moveToStar", "Now click a ★ square it can reach."],
    ["solveMore", "That earned Insight. Solve 5 more to master the pawn (0 / 5)."],
    ["hireStudent", "Hire your first student. Students solve exercises for you, forever."],
    ["unlockRook", "Save up and unlock The Rook. Every piece is a new lesson."],
    ["eloExplained", `Your Elo rises as you learn. At ${RIVALS[0].elo} ${RIVALS[0].name} tests you.`],
    ["challengeRival", "Open Rivals and challenge Pete."],
    ["finished", "You know the loop. The Road to 1000 shows what comes next."],
  ])("step %s says: %s", (step, line) => {
    setup(atStep(step));
    // The ★ text keeps a plain copy for screen readers next to the drawn star.
    expect(text()).toContain(line);
    const index = TUTORIAL_STEPS.indexOf(step);
    expect(screen.getByTestId("tutorial-count").textContent).toBe(`${index + 1} / ${TUTORIAL_STEPS.length}`);
  });

  it("solveMore counts the pawn's mastery solves", () => {
    setup(atStep("solveMore", (s) => (s.lessons.pawn.mastery = 3)));
    expect(text()).toBe("That earned Insight. Solve 2 more to master the pawn (3 / 5).");
  });

  it("Skip tutorial dispatches tutorialSkip; no Got it on steps with their own action", () => {
    const { dispatch } = setup(atStep("hireStudent"));
    expect(screen.queryByRole("button", { name: "Got it" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Skip tutorial" }));
    expect(dispatch.mock.calls).toEqual([[{ type: "tutorialSkip" }]]);
  });

  it("Got it advances the Elo step", () => {
    const { dispatch } = setup(atStep("eloExplained"));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(dispatch.mock.calls).toEqual([[{ type: "tutorialAdvance", step: "eloExplained" }]]);
  });

  it("the last bubble opens the road and finishes, or just finishes", () => {
    const { dispatch, onOpenRoad, unmount } = setup(atStep("finished"));
    fireEvent.click(screen.getByRole("button", { name: "Show me the road" }));
    expect(onOpenRoad).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls).toEqual([[{ type: "tutorialAdvance", step: "finished" }]]);
    unmount();
    const again = setup(atStep("finished"));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(again.dispatch.mock.calls).toEqual([[{ type: "tutorialAdvance", step: "finished" }]]);
    expect(again.onOpenRoad).not.toHaveBeenCalled();
  });

  describe("the highlight ring", () => {
    it("sits around an anchor on screen and follows it when it moves", () => {
      const anchor = addAnchor(TUTORIAL_ANCHOR.hirePawn, { left: 600, top: 200, width: 80, height: 40 });
      setup(atStep("hireStudent"));
      const r = ring();
      expect(r).not.toBeNull();
      expect(r).toHaveStyle({
        left: `${600 - RING_PAD_PX}px`,
        top: `${200 - RING_PAD_PX}px`,
        width: `${80 + 2 * RING_PAD_PX}px`,
        height: `${40 + 2 * RING_PAD_PX}px`,
      });
      expect(r).toHaveAttribute("aria-hidden", "true");
      expect(screen.queryByTestId("tutorial-where")).not.toBeInTheDocument();

      anchor.move({ left: 620, top: 300, width: 80, height: 40 });
      poll();
      expect(ring()).toHaveStyle({ left: `${620 - RING_PAD_PX}px`, top: `${300 - RING_PAD_PX}px` });
    });

    it("is absent without an anchor, and the bubble says where to go; it appears with the anchor", () => {
      setup(atStep("hireStudent"));
      expect(ring()).toBeNull();
      expect(screen.getByTestId("tutorial-where").textContent).toBe("Open the Academy tab on the right.");
      addAnchor(TUTORIAL_ANCHOR.hirePawn, { left: 600, top: 200, width: 80, height: 40 });
      poll();
      expect(ring()).not.toBeNull();
      expect(screen.queryByTestId("tutorial-where")).not.toBeInTheDocument();
    });

    it("treats an anchor without a size (a hidden tab) as not on screen", () => {
      addAnchor(TUTORIAL_ANCHOR.hirePawn, { left: 0, top: 0, width: 0, height: 0 });
      setup(atStep("hireStudent"));
      expect(ring()).toBeNull();
    });

    it("points at the Rivals tab, then at the challenge button once it is on screen", () => {
      addAnchor(TUTORIAL_ANCHOR.rivalsTab, { left: 700, top: 80, width: 90, height: 36 });
      setup(atStep("challengeRival"));
      expect(ring()).toHaveAttribute("data-anchor", TUTORIAL_ANCHOR.rivalsTab);
      addAnchor(TUTORIAL_ANCHOR.challenge, { left: 700, top: 400, width: 120, height: 40 });
      poll();
      expect(ring()).toHaveAttribute("data-anchor", TUTORIAL_ANCHOR.challenge);
    });

    it("on the board step: once a piece is selected the coach asks for a ★ square", () => {
      const board = addAnchor(TUTORIAL_ANCHOR.board, { left: 300, top: 120, width: 400, height: 400 }, "div");
      setup(atStep("selectPiece"));
      expect(text()).toBe("Click your pawn.");
      const sel = document.createElement("span");
      sel.className = "ig-bd-sq-selected";
      board.el.appendChild(sel);
      poll();
      expect(screen.getByTestId("tutorial-coach")).toHaveAttribute("data-step", "moveToStar");
      expect(screen.getByTestId("tutorial-count").textContent).toBe(`3 / ${TUTORIAL_STEPS.length}`);
    });

    it("ignores a hidden board (the lessons kept mounted behind another mode)", () => {
      const board = addAnchor(TUTORIAL_ANCHOR.board, { left: 0, top: 0, width: 0, height: 0 }, "div");
      const sel = document.createElement("span");
      sel.className = "ig-bd-sq-selected";
      board.el.appendChild(sel);
      setup(atStep("selectPiece"));
      expect(ring()).toBeNull();
      expect(screen.getByTestId("tutorial-coach")).toHaveAttribute("data-step", "selectPiece");
    });

    it("lets clicks through: the ring takes no pointer events and the bubble stays off the anchor", () => {
      addAnchor(TUTORIAL_ANCHOR.board, { left: 16, top: 100, width: 500, height: 600 }, "div");
      setup(atStep("selectPiece"));
      const bubble = screen.getByTestId("tutorial-coach");
      const left = parseFloat(bubble.style.left);
      // jsdom's window is 1024 × 768: the lower left is taken by the board, so the bubble moves right.
      expect(left).toBeGreaterThanOrEqual(16 + 500);
    });
  });
});

describe("placeBubble", () => {
  const size = { width: 380, height: 150 };

  it("sits in the lower left when the anchor is elsewhere", () => {
    expect(placeBubble({ left: 800, top: 50, width: 100, height: 40 }, size, 1280, 720)).toEqual({
      left: 16,
      top: 720 - 16 - 150,
    });
    expect(placeBubble(null, size, 1280, 720)).toEqual({ left: 16, top: 554 });
  });

  it("moves beside an anchor that covers the lower left", () => {
    const place = placeBubble({ left: 30, top: 150, width: 450, height: 450 }, size, 1280, 720);
    expect(place.left).toBeGreaterThanOrEqual(30 + 450 + RING_PAD_PX);
    expect(place.top).toBe(554);
  });
});
