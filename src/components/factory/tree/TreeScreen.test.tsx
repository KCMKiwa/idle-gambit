import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ROOT_ID, reduce, treeView, type FactoryState, type NodeId } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { TREE_HELP, TreeScreen, showCostLabel } from "./TreeScreen";
import type { TreeCamera } from "./treeLayout";

function setup(state: FactoryState, camera: TreeCamera | null = null) {
  const onBuy = vi.fn();
  const onClose = vi.fn();
  const onCamera = vi.fn();
  const utils = render(<TreeScreen state={state} goldRate={1} camera={camera} onCamera={onCamera} onBuy={onBuy} onClose={onClose} />);
  return { ...utils, onBuy, onClose, onCamera };
}

const nodeButton = (id: string) => document.querySelector(`[data-node-id="${id}"]`) as HTMLButtonElement;
const shown = (s: FactoryState) => treeView(s).nodes.filter((n) => n.state !== "hidden");

describe("TreeScreen", () => {
  it("is a dialog with the strip and only the shown nodes", () => {
    const s = makeState({ gold: 0 });
    setup(s);
    const dialog = screen.getByRole("dialog", { name: "Opening Tree" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByTestId("tree-gold")).toHaveTextContent("0");
    expect(screen.getByTestId("trophy-chip")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Branches" })).getAllByRole("listitem")).toHaveLength(6);
    const buttons = document.querySelectorAll("[data-node-id]");
    expect(buttons).toHaveLength(shown(s).length);
    expect(shown(s).length).toBeLessThan(treeView(s).nodes.length);
    expect(screen.getByTestId("tree-help")).toHaveTextContent(TREE_HELP);
    // The king is the one tab stop of the tree before anything is selected.
    expect(nodeButton(ROOT_ID)).toHaveAttribute("tabindex", "0");
  });

  it("a hover shows the node card; a click selects, a second click buys; shift-click buys max", () => {
    const s = makeState({ gold: 1e12 });
    const target = shown(s).find((n) => n.id !== ROOT_ID && n.canBuy)!;
    const { onBuy } = setup(s);
    fireEvent.pointerEnter(nodeButton(target.id), { pointerType: "mouse" });
    expect(screen.getByTestId("node-card")).toHaveTextContent(target.name);
    fireEvent.click(nodeButton(target.id), { detail: 1 });
    expect(onBuy).not.toHaveBeenCalled();
    fireEvent.click(nodeButton(target.id), { detail: 1 });
    expect(onBuy).toHaveBeenCalledWith(target.id, 1);
    fireEvent.click(nodeButton(target.id), { detail: 1, shiftKey: true });
    expect(onBuy).toHaveBeenLastCalledWith(target.id, "max");
    fireEvent.click(within(screen.getByTestId("node-card")).getByRole("button", { name: "Buy" }));
    expect(onBuy).toHaveBeenCalledTimes(3);
  });

  it("Enter buys the selected node, Shift+Enter buys max; a refused buy shakes the node", () => {
    const s = makeState({ gold: 0 });
    const target = shown(s).find((n) => n.state === "available")!;
    const { onBuy } = setup(s);
    fireEvent.focus(nodeButton(target.id));
    fireEvent.keyDown(nodeButton(target.id), { key: "Enter" });
    expect(onBuy).toHaveBeenCalledWith(target.id, 1);
    expect(nodeButton(target.id).parentElement).toHaveAttribute("data-shakes", "1");
    fireEvent.keyDown(nodeButton(target.id), { key: "Enter", shiftKey: true });
    expect(onBuy).toHaveBeenLastCalledWith(target.id, "max");
    expect(nodeButton(target.id).parentElement).toHaveAttribute("data-shakes", "2");
    // The card's Buy is greyed out with the reason.
    expect(within(screen.getByTestId("node-card")).getByRole("button", { name: "Buy" })).toBeDisabled();
  });

  it("names every node with its level, price and state", () => {
    const s = makeState({ gold: 0 });
    setup(s);
    const target = shown(s).find((n) => n.state === "available")!;
    expect(nodeButton(target.id).getAttribute("aria-label")).toMatch(new RegExp(`^${target.name}, level 0 of ${target.maxLevel}, costs .* gold`));
  });

  it("arrow keys walk from the king to a neighbour", () => {
    const s = makeState({ gold: 0 });
    setup(s);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    // First arrow selects the king, the next one walks.
    expect(screen.getByTestId("node-card")).toHaveTextContent(treeView(s).nodes.find((n) => n.id === ROOT_ID)!.name);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    const card = screen.getByTestId("node-card");
    expect(card.getAttribute("data-branch")).not.toBeNull();
    expect(document.activeElement?.getAttribute("data-node-id")).not.toBe(ROOT_ID);
  });

  it("Esc and T close it", () => {
    const { onClose } = setup(makeState());
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "t" });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Close the tree" }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("zooms with the buttons and keeps a given camera; Home centres the king", () => {
    const { onCamera } = setup(makeState(), { x: 300, y: 200, zoom: 0.8 });
    const plane = screen.getByTestId("tree-plane");
    expect(plane.style.transform).toBe("translate(300px, 200px) scale(0.8)");
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(plane).toHaveAttribute("data-zoom", "0.6");
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
    expect(onCamera).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 0.6 }));
    fireEvent.keyDown(window, { key: "Home" });
    expect(onCamera).toHaveBeenLastCalledWith(expect.objectContaining({ zoom: 0.6 }));
  });

  it("a drag pans the plane and is not a click on the node under it", () => {
    const s = makeState({ gold: 1e12 });
    const target = shown(s).find((n) => n.id !== ROOT_ID && n.canBuy)!;
    const { onBuy, onCamera } = setup(s, { x: 400, y: 300, zoom: 1 });
    const canvas = screen.getByTestId("tree-canvas");
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 102, clientY: 101 });
    expect(screen.getByTestId("tree-plane").style.transform).toContain("translate(400px, 300px)");
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 130, clientY: 120 });
    expect(screen.getByTestId("tree-plane").style.transform).toContain("translate(430px, 320px)");
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(onCamera).toHaveBeenLastCalledWith({ x: 430, y: 320, zoom: 1 });
    fireEvent.click(nodeButton(target.id), { detail: 1 });
    fireEvent.click(nodeButton(target.id), { detail: 1 });
    expect(onBuy).not.toHaveBeenCalled();
  });

  it("a node revealed while the tree is open fades in", () => {
    const s = makeState({ gold: 1e12 });
    const parent = shown(s).find((n) => n.id !== ROOT_ID && n.canBuy && treeView(reduce(s, { type: "buyNode", id: n.id, amount: 1 })).nodes.some((c) => c.parents.includes(n.id) && c.state !== "hidden"))!;
    const { rerender } = setup(s);
    const after = reduce(s, { type: "buyNode", id: parent.id as NodeId, amount: 1 });
    rerender(<TreeScreen state={after} goldRate={1} camera={null} onCamera={() => {}} onBuy={() => {}} onClose={() => {}} />);
    const child = shown(after).find((c) => c.parents.includes(parent.id) && !shown(s).some((o) => o.id === c.id))!;
    expect(nodeButton(child.id).querySelector(".ig-tr-fadein")).not.toBeNull();
    expect(nodeButton(parent.id).querySelector(".ig-tr-fadein")).toBeNull();
  });
});

describe("showCostLabel", () => {
  it("shows every price above the smallest zoom, and only affordable or selected ones at 0.6", () => {
    const owned = { id: "chisel" as NodeId, state: "owned" as const };
    const affordable = { id: "fork" as NodeId, state: "affordable" as const };
    expect(showCostLabel(owned, 0.8, null)).toBe(true);
    expect(showCostLabel(owned, 1, null)).toBe(true);
    expect(showCostLabel(owned, 0.6, null)).toBe(false);
    expect(showCostLabel(owned, 0.6, "chisel")).toBe(true);
    expect(showCostLabel(affordable, 0.6, null)).toBe(true);
  });
});
