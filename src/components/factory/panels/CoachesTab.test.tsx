import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FactoryState } from "@/lib/factory";
import { atLeague, makeState } from "@/lib/factory/testing";
import type { ForemanBuy } from "../root";
import { CoachesTab } from "./CoachesTab";

function setup(state: FactoryState, foremanBuy: ForemanBuy | null = null) {
  const h = { onHire: vi.fn(), onBench: vi.fn(), onForeman: vi.fn(), onBuyUpgrade: vi.fn() };
  render(<CoachesTab state={state} foremanBuy={foremanBuy} {...h} />);
  return h;
}

describe("CoachesTab", () => {
  it("before league 3 coaches and foreman are locked", () => {
    setup(makeState());
    const locked = screen.getAllByTestId("locked");
    expect(locked).toHaveLength(2);
    expect(locked[0]).toHaveTextContent("Beat Bianca Bishop");
  });

  it("hires a coach for a board when the gold is there", () => {
    const poor = setup(atLeague(3, { gold: 0 }));
    expect(screen.getByRole("button", { name: /Hire a coach for board 1/ })).toBeDisabled();
    expect(poor.onHire).not.toHaveBeenCalled();
    document.body.innerHTML = "";
    const h = setup(atLeague(3, { gold: 1e9 }));
    fireEvent.click(screen.getByRole("button", { name: /Hire a coach for board 2/ }));
    expect(h.onHire).toHaveBeenCalledWith(1);
  });

  it("benches a coach with his switch", () => {
    const s = atLeague(3, { gold: 0 });
    s.boards = s.boards.map((b, i) => (i === 0 ? { ...b, coach: true } : b));
    const h = setup(s);
    const row = screen.getByRole("list", { name: "Coaches per board" }).querySelector('[data-board="0"]') as HTMLElement;
    fireEvent.click(within(row).getByRole("switch", { name: "At work" }));
    expect(h.onBench).toHaveBeenCalledWith(0, true);
  });

  it("buys Coach Training from the tab", () => {
    // Coach Training sits behind Night Shift in the Opening Tree.
    const h = setup(atLeague(3, { gold: 1e9, upgrades: { ...makeState().upgrades, nightShift: 1 } }));
    const training = screen.getByRole("list", { name: "Coach Training" });
    fireEvent.click(within(training).getByRole("button"));
    expect(h.onBuyUpgrade).toHaveBeenCalledWith("coachTraining");
  });

  it("the foreman switches on and says what he bought", () => {
    const h = setup(atLeague(5, { gold: 1e6 }));
    fireEvent.click(within(screen.getByTestId("foreman")).getByRole("switch"));
    expect(h.onForeman).toHaveBeenCalledWith(true);
    document.body.innerHTML = "";
    setup(atLeague(5, { gold: 1e6, foreman: true }), { piece: "knight", count: 3, at: 0 });
    expect(screen.getByTestId("foreman-bought")).toHaveTextContent("Just bought 3 Knight Stables.");
  });
});
