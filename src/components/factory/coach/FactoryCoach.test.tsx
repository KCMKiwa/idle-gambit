import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { tutorialView, type TutorialView } from "@/lib/factory";
import { createInitialState } from "@/lib/factory";
import { reduce, treeBadge, upNext } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { coachAnchors, FactoryCoach, TREE_HINT_TEXT, treeHintView } from "./FactoryCoach";

const fresh = () => tutorialView(createInitialState(0, 1));

describe("FactoryCoach", () => {
  it("rings the attack button first on the attack step", () => {
    const v: TutorialView = { ...fresh(), step: "attack", anchor: "board-0" };
    expect(coachAnchors(v)).toEqual(["board-0-attack", "board-0"]);
    expect(coachAnchors({ ...v, step: "checkmate" })).toEqual(["board-0"]);
    expect(coachAnchors({ ...v, anchor: null })).toEqual([]);
  });

  it("shows the knight's line and the step count; Skip skips", () => {
    const onSkip = vi.fn();
    render(
      <>
        <button type="button" data-factory-tutorial="bench">
          bench
        </button>
        <FactoryCoach view={fresh()} hidden={false} onSkip={onSkip} />
      </>,
    );
    expect(screen.getByTestId("factory-coach-text")).toHaveTextContent("Click the workbench to carve a pawn.");
    expect(screen.getByTestId("factory-coach-count")).toHaveTextContent("1 / 6");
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
    expect(coachAnchors(hint)).toEqual(["tree-button", "tab-tree"]);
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
