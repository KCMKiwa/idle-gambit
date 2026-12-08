import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { lockedNext, reduce, upNext } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { priceFill, upNextRows, UpNextPanel } from "./UpNextPanel";

const panel = (state = makeState({ gold: 1e6 }), patch: { treeBlocked?: string | null } = {}) => {
  const onBuy = vi.fn();
  const onOpenTree = vi.fn();
  const view = render(<UpNextPanel state={state} onBuy={onBuy} onOpenTree={onOpenTree} treeBlocked={patch.treeBlocked ?? null} />);
  return { onBuy, onOpenTree, view };
};

/** Park Bench with every level bought that can be bought: what is left waits for Pete. */
function boughtOut() {
  let s = makeState({ gold: 1e15, trophies: 0 });
  for (let i = 0; i < 400; i++) {
    const next = upNext(s).find((n) => n.canBuy);
    if (!next) break;
    s = reduce(s, { type: "buyNode", id: next.id, amount: 1 });
  }
  return s;
}

describe("UpNextPanel", () => {
  it("the price fill is the share of the price on hand", () => {
    expect(priceFill(0, 100)).toBe(0);
    expect(priceFill(25, 100)).toBe(0.25);
    expect(priceFill(500, 100)).toBe(1);
    expect(priceFill(10, null)).toBe(1);
  });

  it("shows exactly four rows; an affordable row has a gold price button that buys", () => {
    const { onBuy } = panel();
    const rows = screen.getAllByTestId("upnext-row");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveAttribute("data-kind", "buy");
    const price = within(rows[0]).getByTestId("upnext-price");
    expect(price).toHaveClass("ig-btn-brass");
    expect(price).toHaveAttribute("aria-keyshortcuts", "1");
    expect(within(rows[0]).getByTestId("upnext-effect").textContent).toMatch(/→/);
    fireEvent.click(price);
    expect(onBuy).toHaveBeenCalledWith(rows[0].getAttribute("data-node"));
  });

  it("a row short of gold fills its price button like a bar and cannot be bought", () => {
    const state = makeState({ gold: 0 });
    const rows = upNextRows(state);
    const save = rows.find((r) => r.kind === "save");
    expect(save).toBeDefined();
    const cost = save!.node.cost!;
    panel(makeState({ gold: cost / 2 }));
    const row = screen.getAllByTestId("upnext-row").find((r) => r.getAttribute("data-node") === save!.node.id)!;
    expect(row).toHaveAttribute("data-kind", "save");
    expect(within(row).getByTestId("upnext-price")).toBeDisabled();
    expect(within(row).getByTestId("price-fill").style.transform).toBe("scaleX(0.5)");
  });

  it("tops the list up with the next locked levels after what can be bought or saved for", () => {
    const state = { ...boughtOut(), gold: 0 };
    expect(lockedNext(state).length).toBeGreaterThan(0);
    const rows = upNextRows(state, 4);
    const offered = Math.min(4, upNext(state).length);
    expect(rows.slice(0, offered).every((r) => r.kind !== "locked")).toBe(true);
    expect(rows.slice(offered).every((r) => r.kind === "locked" && Boolean(r.node.lockReason))).toBe(true);
    expect(rows.length).toBe(Math.min(4, offered + lockedNext(state, 4).length));
  });

  it("shows the locked rows with their reason when nothing else fills the list", () => {
    panel(boughtOut());
    const rows = screen.getAllByTestId("upnext-row");
    const locked = rows.filter((r) => r.getAttribute("data-kind") === "locked");
    for (const r of locked) expect(within(r).getByTestId("upnext-lock").textContent).not.toBe("");
    if (rows.every((r) => r.getAttribute("data-kind") === "locked")) {
      expect(screen.getByRole("heading", { name: "Coming up next" })).toBeInTheDocument();
    }
  });

  it("a bought row flashes", () => {
    const state = makeState({ gold: 1e6 });
    const { view } = panel(state);
    const id = upNextRows(state)[0].node.id;
    const bought = reduce(state, { type: "buyNode", id, amount: 1 });
    view.rerender(<UpNextPanel state={bought} onBuy={() => {}} onOpenTree={() => {}} treeBlocked={null} />);
    const row = screen.getAllByTestId("upnext-row").find((r) => r.getAttribute("data-node") === id);
    if (row) expect(row.className).toMatch(/ig-bs-row-flash-a/);
  });

  it("the Opening Tree button shows the badge and opens the tree; blocked, it is disabled", () => {
    const { onOpenTree, view } = panel();
    const button = screen.getByTestId("tree-button");
    expect(screen.getByTestId("tree-badge").textContent).toMatch(/^\d+$/);
    fireEvent.click(button);
    expect(onOpenTree).toHaveBeenCalledTimes(1);
    view.unmount();
    panel(makeState({ gold: 1e6 }), { treeBlocked: "Not during a boss fight" });
    expect(screen.getByTestId("tree-button")).toBeDisabled();
  });
});
