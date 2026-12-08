import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { lockedNext, treeBadge, treeView, upNext, type FactoryState } from "@/lib/factory";
import { makeState } from "@/lib/factory/testing";
import { MASTERY_LINE, TreeTab } from "./TreeTab";

function setup(state: FactoryState, blocked: string | null = null) {
  const onBuy = vi.fn();
  const onOpenTree = vi.fn();
  render(<TreeTab state={state} onBuy={onBuy} onOpenTree={onOpenTree} treeBlocked={blocked} />);
  return { onBuy, onOpenTree };
}

describe("TreeTab", () => {
  it("opens the tree from the big button with the number of affordable nodes", () => {
    const s = makeState({ gold: 1e9 });
    const { onOpenTree } = setup(s);
    const badge = treeBadge(s);
    expect(badge).toBeGreaterThan(0);
    expect(screen.getByTestId("tree-badge")).toHaveTextContent(String(badge));
    fireEvent.click(screen.getByRole("button", { name: /^Opening Tree \(T\)/ }));
    expect(onOpenTree).toHaveBeenCalled();
  });

  it("has no badge when nothing can be bought, and a greyed button with the reason when the tree cannot open", () => {
    setup(makeState({ gold: 0 }), "Not during a boss fight");
    expect(screen.queryByTestId("tree-badge")).toBeNull();
    expect(screen.getByRole("button", { name: "Opening Tree (T)" })).toBeDisabled();
  });

  it("lists up next with level, effect and price, and buys a row", () => {
    const s = makeState({ gold: 1e9 });
    const rows = upNext(s);
    const { onBuy } = setup(s);
    const list = screen.getByRole("list", { name: "Up next" });
    expect(list.children).toHaveLength(rows.length);
    const first = list.children[0] as HTMLElement;
    expect(within(first).getByTestId("upnext-level")).toHaveTextContent(`${rows[0].level}/${rows[0].maxLevel}`);
    expect(within(first).getByTestId("upnext-effect")).toHaveTextContent(rows[0].effectLine.replace(/\s+/g, " "));
    fireEvent.click(within(first).getByRole("button", { name: new RegExp(`^Buy ${rows[0].name}`) }));
    expect(onBuy).toHaveBeenCalledWith(rows[0].id, 1);
    expect(screen.getByRole("list", { name: "Up next" }).querySelector(".ig-fx3-upnext-flash")).not.toBeNull();
  });

  it("a row short of gold is greyed out and says why", () => {
    const s = makeState({ gold: 0 });
    setup(s);
    const row = screen.getByRole("list", { name: "Up next" }).children[0] as HTMLElement;
    const button = within(row).getByRole("button");
    expect(button).toBeDisabled();
    expect(button.parentElement?.getAttribute("title")).toMatch(/^Not enough gold/);
  });

  it("with nothing to buy with gold, lists the next locked levels with their reason and price", () => {
    // Max every gold node that is open, until only locked levels are left.
    let s = makeState({ gold: 0 });
    for (let pass = 0; pass < 30; pass++) {
      const open = treeView(s).nodes.filter((n) => n.state !== "hidden" && n.currency === "gold" && n.cost !== null && n.lockReason === null);
      if (open.length === 0) break;
      s = { ...s, upgrades: { ...s.upgrades, ...Object.fromEntries(open.map((n) => [n.id, n.maxLevel])) } };
    }
    const locked = lockedNext(s);
    expect(locked.length).toBeGreaterThan(0);
    setup(s);
    expect(screen.getByText(/Coming up next:/)).toBeInTheDocument();
    const list = screen.getByTestId("locked-next");
    expect(within(list).getAllByRole("listitem")).toHaveLength(locked.length);
    expect(within(list).getAllByTestId("locked-reason")[0]).toHaveTextContent(locked[0].lockReason!);
    expect(within(list).queryAllByRole("button")).toHaveLength(0);
  });

  it("shows no locked list while a gold level can be bought", () => {
    setup(makeState({ gold: 1e9 }));
    expect(screen.queryByTestId("locked-next")).toBeNull();
  });

  it("shows the Trophies and the Mastery line once one was earned", () => {
    setup(makeState());
    expect(screen.queryByTestId("tree-tab-trophies")).toBeNull();
    document.body.innerHTML = "";
    setup(makeState({ trophies: 3 }));
    expect(screen.getByTestId("tree-tab-trophies")).toHaveTextContent(MASTERY_LINE);
    expect(screen.getByTestId("trophy-chip")).toHaveTextContent("3");
  });
});
