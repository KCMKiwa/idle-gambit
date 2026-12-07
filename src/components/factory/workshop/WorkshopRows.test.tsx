import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { workshopRows, type FactoryState } from "@/lib/factory";
import { atLeague, makeState, stockOf } from "@/lib/factory/testing";
import { WorkshopRows } from "./WorkshopRows";

function setup(state: FactoryState) {
  const onBuy = vi.fn();
  const onBreakFreeze = vi.fn();
  const r = render(<WorkshopRows rows={workshopRows(state)} onBuy={onBuy} onBreakFreeze={onBreakFreeze} />);
  return { onBuy, onBreakFreeze, ...r };
}

const row = (piece: string) => document.querySelector(`[data-piece="${piece}"]`) as HTMLElement;

describe("WorkshopRows", () => {
  it("renders five rows; later pieces are locked and name the boss to beat", () => {
    setup(makeState({ gold: 0 }));
    expect(screen.getByRole("list", { name: "Workshops" }).children).toHaveLength(5);
    expect(row("pawn")).toHaveAttribute("data-state", "open");
    expect(row("knight")).toHaveAttribute("data-state", "locked");
    expect(row("knight")).toHaveTextContent("Beat Pete the Pawn-Pusher");
    expect(row("bishop")).toHaveTextContent("Beat Sir Knightley");
  });

  it("buy buttons follow the gold and dispatch the amount", () => {
    const { onBuy } = setup(makeState({ gold: 0 }));
    const pawn = within(row("pawn"));
    expect(pawn.getByRole("button", { name: /^Buy 1 Pawn Carver/ })).toBeDisabled();
    expect(pawn.getByRole("button", { name: /Buy as many/ })).toBeDisabled();
    document.body.innerHTML = "";
    const rich = setup(makeState({ gold: 1000 }));
    const p2 = within(row("pawn"));
    fireEvent.click(p2.getByRole("button", { name: /^Buy 1 Pawn Carver/ }));
    fireEvent.click(p2.getByRole("button", { name: /^Buy 10 Pawn Carvers/ }));
    const buttons = p2.getAllByRole("button");
    expect(buttons[2]).toHaveTextContent(/^Max \d+/);
    fireEvent.click(buttons[2]);
    expect(rich.onBuy.mock.calls).toEqual([
      ["pawn", 1],
      ["pawn", 10],
      ["pawn", "max"],
    ]);
    expect(onBuy).not.toHaveBeenCalled();
  });

  it("shows stock, rate, workshop count and the needed marker", () => {
    setup(makeState({ stock: stockOf({ pawn: 7 }), workshops: stockOf({ pawn: 1 }) }));
    const pawn = within(row("pawn"));
    expect(pawn.getByTestId("stock")).toHaveTextContent("7");
    expect(pawn.getByTestId("rate")).toHaveTextContent("/s");
    expect(pawn.getByTestId("workshop-count")).toHaveTextContent("1");
    expect(pawn.getByTestId("needed")).toBeInTheDocument();
  });

  it("a frozen row breaks free click by click", () => {
    const s = atLeague(3, {
      mates: 1500,
      incidents: { nextAt: 1e9, blitzUntil: 0, active: { kind: "zugzwang", piece: "knight", boss: "rosa", startedAt: 0, endsAt: 45_000, clicksLeft: 3 } },
    });
    const { onBreakFreeze } = setup(s);
    expect(row("knight")).toHaveAttribute("data-state", "frozen");
    const btn = within(row("knight")).getByRole("button");
    expect(btn).toHaveTextContent("Frozen! Click to break free (3)");
    fireEvent.click(btn);
    expect(onBreakFreeze).toHaveBeenCalledTimes(1);
    expect(row("pawn")).toHaveAttribute("data-state", "open");
  });
});
