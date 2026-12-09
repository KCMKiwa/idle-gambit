import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { tutorialView, type TutorialView } from "@/lib/factory";
import { createInitialState } from "@/lib/factory";
import { reduce, treeBadge, upNext } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { coachAnchors, FactoryCoach, TREE_HINT_TEXT, treeHintView } from "./FactoryCoach";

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

  it("rings the target, padded, and lets clicks through", () => {
    const board = document.createElement("div");
    board.setAttribute("data-factory-tutorial", "board");
    board.getBoundingClientRect = () => ({ left: 300, top: 50, width: 600, height: 600, right: 900, bottom: 650, x: 300, y: 50, toJSON: () => ({}) }) as DOMRect;
    document.body.appendChild(board);
    render(<FactoryCoach view={fresh()} hidden={false} />);
    const ring = screen.getByTestId("factory-tutorial-ring");
    expect(ring).toHaveAttribute("data-anchor", "board");
    expect(ring).toHaveAttribute("aria-hidden", "true");
    expect(ring).toHaveClass("ig-st-ring");
    expect(parseFloat(ring.style.left)).toBeLessThan(300);
    expect(parseFloat(ring.style.width)).toBeGreaterThan(600);
    board.remove();
  });

  it("stays away while hidden, finished or under a dialog", () => {
    const { rerender } = render(<FactoryCoach view={fresh()} hidden />);
    expect(screen.queryByTestId("factory-tutorial-ring")).toBeNull();
    rerender(<FactoryCoach view={{ ...fresh(), active: false }} hidden={false} />);
    expect(screen.queryByTestId("factory-tutorial-ring")).toBeNull();
    rerender(
      <>
        <div aria-modal="true" />
        <FactoryCoach view={fresh()} hidden={false} />
      </>,
    );
    expect(screen.queryByTestId("factory-tutorial-ring")).toBeNull();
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

});
