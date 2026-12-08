import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { tutorialView, type TutorialView } from "@/lib/factory";
import { createInitialState } from "@/lib/factory";
import { reduce, treeBadge, upNext } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { coachAnchors, coachArrow, FactoryCoach, TREE_HINT_TEXT, treeHintView } from "./FactoryCoach";

const fresh = () => tutorialView(createInitialState(0, 1));

describe("FactoryCoach", () => {
  it("rings the board, then the king, then Up next", () => {
    const v: TutorialView = fresh();
    expect(v).toMatchObject({ step: "hit", anchor: "board" });
    expect(coachAnchors(v)).toEqual(["board"]);
    expect(coachAnchors({ ...v, step: "mate", anchor: "king" })).toEqual(["king", "board"]);
    expect(coachAnchors({ ...v, step: "buy", anchor: "up-next" })).toEqual(["up-next"]);
    expect(coachAnchors({ ...v, anchor: null })).toEqual([]);
  });

  it("points its arrow left to the board and the king, up to Up next", () => {
    const v: TutorialView = fresh();
    expect(coachArrow(v)).toBe("left");
    expect(coachArrow({ ...v, step: "mate", anchor: "king" })).toBe("left");
    expect(coachArrow({ ...v, step: "buy", anchor: "up-next" })).toBe("up");
    render(<FactoryCoach view={{ ...v, step: "buy", anchor: "up-next" }} hidden={false} onSkip={() => {}} />);
    expect(screen.getByTestId("factory-coach")).toHaveAttribute("data-arrow", "up");
  });

  it("shows the knight's line and the step count; Skip skips", () => {
    const onSkip = vi.fn();
    render(
      <>
        <div data-factory-tutorial="board">board</div>
        <FactoryCoach view={fresh()} hidden={false} onSkip={onSkip} />
      </>,
    );
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click a black piece to take it.");
    expect(screen.getByTestId("factory-coach-count")).toHaveTextContent("1 / 3");
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onSkip).toHaveBeenCalled();
  });

  it("stays away while hidden, finished or under a dialog", () => {
    const { rerender } = render(<FactoryCoach view={fresh()} hidden onSkip={() => {}} />);
    expect(screen.queryByTestId("factory-coach")).toBeNull();
    rerender(<FactoryCoach view={{ ...fresh(), active: false }} hidden={false} onSkip={() => {}} />);
    expect(screen.queryByTestId("factory-coach")).toBeNull();
    rerender(
      <>
        <div aria-modal="true" />
        <FactoryCoach view={fresh()} hidden={false} onSkip={() => {}} />
      </>,
    );
    expect(screen.queryByTestId("factory-coach")).toBeNull();
  });

  it("the Opening Tree hint: after the tutorial, once a node is affordable, until the first gold node is bought", () => {
    const poor = makeState({ gold: 0 });
    expect(treeBadge(poor)).toBe(0);
    expect(treeHintView(poor, false).active).toBe(false);
    const rich = makeState({ gold: 1e15 });
    expect(treeBadge(rich)).toBeGreaterThan(0);
    const hint = treeHintView(rich, false);
    expect(hint).toMatchObject({ active: true, text: TREE_HINT_TEXT, anchor: "tree-button" });
    expect(coachAnchors(hint)).toEqual(["tree-button"]);
    expect(treeHintView(rich, true).active).toBe(false);
    const first = upNext(rich).find((n) => n.currency === "gold" && n.canBuy)!;
    const bought = reduce(rich, { type: "buyNode", id: first.id, amount: 1 });
    expect(treeHintView(bought, false).active).toBe(false);
  });

  it("a one-step hint has no count and its own dismiss label", () => {
    const onSkip = vi.fn();
    render(<FactoryCoach view={treeHintView(makeState({ gold: 1e15 }), false)} hidden={false} onSkip={onSkip} skipLabel="Got it" />);
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent(TREE_HINT_TEXT);
    expect(screen.queryByTestId("factory-coach-count")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
