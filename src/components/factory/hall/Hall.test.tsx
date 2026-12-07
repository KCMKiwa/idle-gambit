import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BOSS_COOLDOWN_MS, type FactoryState } from "@/lib/factory";
import { atLeague, makeState, stockOf } from "@/lib/factory/testing";
import { Hall } from "./Hall";

function setup(state: FactoryState) {
  const handlers = { onAttack: vi.fn(), onBrilliancy: vi.fn(), onBench: vi.fn(), onChallenge: vi.fn(), onBuyBoard: vi.fn() };
  const r = render(<Hall state={state} boardMates={[]} boardLastMates={[]} {...handlers} />);
  return { ...handlers, rerender: (s: FactoryState) => r.rerender(<Hall state={s} boardMates={[]} boardLastMates={[]} {...handlers} />) };
}

describe("Hall", () => {
  it("shows the goal banner and one large board", () => {
    setup(makeState({ mates: 3 }));
    expect(screen.getByTestId("goal-banner")).toHaveTextContent("7 checkmates until Pete the Pawn-Pusher");
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-large");
    expect(screen.queryByTestId("gate-panel")).toBeNull();
  });

  it("lays the boards out 2 → side by side, 4 → 2×2, 8 → 4×2", () => {
    const { rerender } = setup(atLeague(1));
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-tall");
    rerender(atLeague(3));
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-wide");
    rerender(atLeague(7));
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-small");
    expect(screen.getAllByRole("article")).toHaveLength(8);
  });

  it("at the gate: CHALLENGE with the facts, dimmed boards", () => {
    const { onChallenge } = setup(makeState({ mates: 10, stock: stockOf({ pawn: 150 }) }));
    const panel = screen.getByTestId("gate-panel");
    expect(panel).toHaveTextContent("hits");
    expect(screen.getByTestId("strikes-in-stock")).toHaveTextContent("strikes in stock");
    fireEvent.click(screen.getByRole("button", { name: /CHALLENGE PETE/ }));
    expect(onChallenge).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Board 1: stopped at the gate" })).toBeInTheDocument();
  });

  it("after a lost fight the button counts down to the rematch", () => {
    setup(makeState({ mates: 10, lastSeen: 1000, boss: { fight: null, cooldownUntil: 1000 + BOSS_COOLDOWN_MS } }));
    const btn = screen.getByRole("button", { name: /Rematch in 20 s/ });
    expect(btn).toBeDisabled();
  });

  it("the buy board card buys or names the boss to beat", () => {
    const { onBuyBoard, rerender } = setup(makeState({ mates: 3 }));
    expect(screen.getByTestId("buy-board")).toHaveTextContent("Beat Pete the Pawn-Pusher to unlock board 2");
    rerender(atLeague(1, { boards: [atLeague(1).boards[0]], gold: 1e9 }));
    fireEvent.click(screen.getByRole("button", { name: /Buy board/ }));
    expect(onBuyBoard).toHaveBeenCalled();
  });

  it("an offered Brilliancy is clicked open", () => {
    const s = atLeague(3, {
      mates: 1500,
      incidents: { nextAt: 1e9, blitzUntil: 0, active: { kind: "brilliancy", board: 1, phase: "offered", startedAt: 0, endsAt: 20_000, puzzleSeed: 3 } },
    });
    const { onBrilliancy } = setup(s);
    fireEvent.click(screen.getByRole("button", { name: /Board 2: a Brilliancy/ }));
    expect(onBrilliancy).toHaveBeenCalled();
  });

  it("from 80 % of a league the boss watches from the banner", () => {
    setup(makeState({ mates: 9 }));
    expect(screen.getByTestId("boss-taunt")).toBeInTheDocument();
  });
});
