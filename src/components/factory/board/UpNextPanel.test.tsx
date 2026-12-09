import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { coachBoardsView, reduce, upNext, upNextEffect, upNextTeaser, UP_NEXT_EFFECT_MAX, type FactoryState, type NodeId } from "@/lib/factory";
import { atLeague, makeState, withLevels } from "@/lib/factory/testing";
import { priceFill, upNextPanel, upNextRows, UpNextPanel } from "./UpNextPanel";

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

  it("rich: four buyable rows; an affordable row has a green price button that buys", () => {
    const { onBuy } = panel();
    const rows = screen.getAllByTestId("upnext-row");
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.getAttribute("data-shop-row"))).toEqual(["0", "1", "2", "3"]);
    expect(rows[0]).toHaveAttribute("data-kind", "buy");
    const price = within(rows[0]).getByTestId("upnext-price");
    expect(price).toHaveClass("ig-btn-good");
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

  it("at most one locked row: the teaser of what the next boss unlocks, always last, whole names", () => {
    const state: FactoryState = { ...boughtOut(), gold: 0 };
    expect(upNextTeaser(state)).not.toBeNull();
    panel(state);
    const items = screen.getAllByRole("listitem");
    const teasers = screen.getAllByTestId("upnext-teaser");
    expect(teasers).toHaveLength(1);
    expect(items[items.length - 1]).toBe(teasers[0]);
    expect(teasers[0].textContent).toMatch(/^After Pete: /);
    const names = upNextTeaser(state)!.names;
    const body = teasers[0].textContent!.replace(/^After Pete: /, "").replace(/ \+\d+ more$/, "");
    for (const part of body.split(", ")) expect(names).toContain(part);
    // No other locked row.
    expect(screen.queryAllByTestId("upnext-row").every((r) => r.getAttribute("data-kind") !== "locked")).toBe(true);
  });

  it("rows freed stay empty: a short list is not topped up with locked rows", () => {
    const state: FactoryState = { ...boughtOut(), gold: 0 };
    const { rows, teaser } = upNextPanel(state);
    panel(state);
    expect(screen.queryAllByTestId("upnext-row")).toHaveLength(rows.length);
    expect(rows.length + (teaser ? 1 : 0)).toBeLessThanOrEqual(4);
  });

  it("keeps four rows with coaches (they have their own card), each effect line within its budget", () => {
    const coached: FactoryState = {
      ...withLevels(atLeague(4), { "recruit-pawn": 8, coaches: 2 }),
      coaches: [
        { progress: 0.2, wins: 1 },
        { progress: 0.6, wins: 0 },
      ],
    };
    expect(coachBoardsView(coached).coaches.length).toBeGreaterThan(0);
    const rich = { ...coached, gold: 1e18 };
    expect(upNextRows(rich)).toHaveLength(4);
    panel(rich);
    const rows = screen.getAllByTestId("upnext-row");
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      const effect = upNextEffect(rich, row.getAttribute("data-node") as NodeId);
      expect(effect.text.length).toBeLessThanOrEqual(UP_NEXT_EFFECT_MAX);
      expect(within(row).getByTestId("upnext-effect").textContent).toBe(effect.text);
    }
  });

  it("a bought row flashes", () => {
    const state = makeState({ gold: 1e6 });
    const { view } = panel(state);
    const id = upNextRows(state)[0].node.id;
    const bought = reduce(state, { type: "buyNode", id, amount: 1 });
    view.rerender(<UpNextPanel state={bought} onBuy={() => {}} onOpenTree={() => {}} treeBlocked={null} />);
    const row = screen.getAllByTestId("upnext-row").find((r) => r.getAttribute("data-node") === id);
    if (row) expect(row.className).toMatch(/ig-st-row-flash-a/);
  });

  it("sits in a green SHOP card", () => {
    panel();
    expect(screen.getByRole("heading", { name: "Shop" })).toHaveClass("ig-st-tab");
    expect(screen.getByTestId("shop-card")).toHaveAttribute("data-tone", "green");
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
