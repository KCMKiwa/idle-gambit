import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeState, skipTutorial } from "@/components/testing";
import {
  RIVALS,
  TUTORIAL_STEPS,
  runInsightForElo,
  type GameAction,
  type GameState,
  type TutorialStep,
} from "@/lib/game";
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

/** Pete can be challenged: The Rook learned and 450 Elo. */
function peteReady(s: GameState): void {
  s.lessons.pawn.mastery = 5;
  s.lessons.rook.unlocked = true;
  s.lessons.rook.mastery = 5;
  s.runInsight = runInsightForElo(RIVALS[0].elo);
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
    ["lessonCard", "Read the card, then press Start training."],
    ["selectPiece", "Click your pawn."],
    ["moveToStar", "Now click a ★ square it can reach."],
    ["solveMore", "That earned Insight. Solve 5 more to master the pawn (0 / 5)."],
    ["hireStudent", "Hire your first student. Students solve exercises for you, forever."],
    ["unlockRook", "Save up and unlock The Rook. Every piece is a new lesson."],
    ["eloExplained", `Your Elo rises as you learn. At ${RIVALS[0].elo} ${RIVALS[0].name} tests you.`],
    ["challengeRival", "Open Rivals and challenge Pete."],
    ["finished", "You know the loop. The Road to 1000 shows what comes next."],
  ])("step %s says: %s", (step, line) => {
    setup(atStep(step, step === "challengeRival" ? peteReady : undefined));
    // The ★ text keeps a plain copy for screen readers next to the drawn star.
    expect(text()).toContain(line);
    const index = TUTORIAL_STEPS.indexOf(step);
    expect(screen.getByTestId("tutorial-count").textContent).toBe(`${index + 1} / ${TUTORIAL_STEPS.length}`);
  });

  it("solveMore counts the pawn's mastery solves", () => {
    setup(atStep("solveMore", (s) => (s.lessons.pawn.mastery = 3)));
    expect(text()).toBe("That earned Insight. Solve 2 more to master the pawn (3 / 5).");
  });

  it("challengeRival says what Pete still needs: The Rook first, then the Elo", () => {
    const rook = setup(atStep("challengeRival", (s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.rook.unlocked = true;
      s.lessons.rook.mastery = 2;
    }));
    expect(text()).toBe("To face Pete, learn The Rook by hand: 2 / 5 solves.");
    rook.unmount();
    addAnchor(TUTORIAL_ANCHOR.rookLesson, { left: 150, top: 280, width: 40, height: 30 });
    const ringed = setup(atStep("challengeRival", (s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.rook.unlocked = true;
    }));
    expect(ring()).toHaveAttribute("data-anchor", TUTORIAL_ANCHOR.rookLesson);
    ringed.unmount();
    setup(atStep("challengeRival", (s) => {
      s.lessons.pawn.mastery = 5;
      s.lessons.rook.unlocked = true;
      s.lessons.rook.mastery = 5;
      s.runInsight = runInsightForElo(RIVALS[0].elo - 24);
    }));
    expect(text()).toBe(`Keep solving and hiring students. Pete is ready for you at ${RIVALS[0].elo} Elo (24 to go).`);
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
      setup(atStep("challengeRival", peteReady));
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

    it("waits behind a dialog that does not hold its anchor, and shows inside one that does", () => {
      const dialog = document.createElement("div");
      dialog.setAttribute("aria-modal", "true");
      document.body.appendChild(dialog);
      const { unmount } = setup(atStep("hireStudent"));
      poll();
      expect(screen.queryByTestId("tutorial-coach")).toBeNull();
      dialog.remove();
      poll();
      expect(screen.getByTestId("tutorial-coach")).toBeInTheDocument();
      unmount();

      const card = document.createElement("div");
      card.setAttribute("aria-modal", "true");
      document.body.appendChild(card);
      const start = addAnchor(TUTORIAL_ANCHOR.lessonStart, { left: 700, top: 500, width: 120, height: 40 });
      card.appendChild(start.el);
      setup(atStep("lessonCard"));
      poll();
      expect(screen.getByTestId("tutorial-coach")).toBeInTheDocument();
      expect(ring()).toHaveAttribute("data-anchor", TUTORIAL_ANCHOR.lessonStart);
      card.remove();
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

  it("keeps clear of the training board while the anchor is elsewhere", () => {
    const board = { left: 95, top: 325, width: 345, height: 345 };
    const hire = { left: 826, top: 445, width: 124, height: 40 };
    const place = placeBubble(hire, size, 1280, 720, [board]);
    const hits = (r: typeof board) =>
      !(
        place.left + size.width <= r.left - 10 ||
        place.left >= r.left + r.width + 10 ||
        place.top + size.height <= r.top - 10 ||
        place.top >= r.top + r.height + 10
      );
    expect(hits(board)).toBe(false);
    expect(hits(hire)).toBe(false);
    // The bubble's real width (340) fits beside the hire button on the bottom line.
    expect(placeBubble(hire, { width: 340, height: 150 }, 1280, 720, [board])).toEqual({ left: 826 - 16 - 340, top: 554 });
    // Without an anchor the bubble still avoids the board when a corner is free.
    expect(placeBubble(null, size, 1280, 720, [board]).left).toBe(1280 - 16 - 380);
  });

  describe("a step that points at the board (cornerFirst)", () => {
    const board = { left: 95, top: 120, width: 480, height: 480 };
    const info = { left: 591, top: 120, width: 230, height: 560 };

    it("sits in the lower right corner, over the side panel, clear of the info column", () => {
      expect(placeBubble(board, { width: 340, height: 150 }, 1280, 720, [info], { cornerFirst: true })).toEqual({
        left: 1280 - 16 - 340,
        top: 720 - 16 - 150,
      });
    });

    it("without the option the same step keeps the old order (beside the board)", () => {
      expect(placeBubble(board, { width: 340, height: 150 }, 1280, 720).left).toBe(95 + 480 + 10 + RING_PAD_PX);
    });

    it("leaves the corner when it would cover the board", () => {
      const right = { left: 700, top: 300, width: 500, height: 400 };
      expect(placeBubble(right, size, 1280, 720, [], { cornerFirst: true })).toEqual({ left: 16, top: 554 });
    });

    it("leaves the corner when it would cover the info column", () => {
      const low = { left: 95, top: 300, width: 300, height: 300 };
      const wideInfo = { left: 411, top: 300, width: 800, height: 400 };
      // The corner and the bottom line are taken: above the board is the first free spot.
      expect(placeBubble(low, size, 1280, 720, [wideInfo], { cornerFirst: true })).toEqual({ left: 95, top: 134 });
    });
  });

  it("lets the anchor win when no spot clears the board as well", () => {
    const anchor = { left: 30, top: 150, width: 450, height: 450 };
    const wall = { left: 0, top: 0, width: 1280, height: 720 };
    const place = placeBubble(anchor, size, 1280, 720, [wall]);
    expect(place.left).toBeGreaterThanOrEqual(30 + 450 + RING_PAD_PX);
  });
});
