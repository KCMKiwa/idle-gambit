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
  it("shows the goal banner, one large board and the full boss panel", () => {
    setup(makeState({ mates: 3 }));
    expect(screen.getByTestId("goal-banner")).toHaveTextContent("7 checkmates until Pete the Pawn-Pusher");
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-large");
    expect(screen.getByTestId("boss-panel")).toHaveAttribute("data-variant", "full");
    expect(screen.getByTestId("boss-panel")).toHaveAttribute("data-mode", "road");
    expect(screen.queryByRole("button", { name: /CHALLENGE/ })).toBeNull();
  });

  it("lays the boards out 2 → side by side, 4 → 2×2, 8 → 4×2", () => {
    const { rerender } = setup(atLeague(1));
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-tall");
    rerender(atLeague(3));
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-wide");
    expect(screen.getByTestId("boss-panel")).toHaveAttribute("data-variant", "full");
    rerender(atLeague(7));
    expect(screen.getByTestId("board-grid")).toHaveClass("ig-fx3-grid-small");
    expect(screen.getAllByRole("article")).toHaveLength(8);
    expect(screen.getByTestId("boss-panel")).toHaveAttribute("data-variant", "strip");
  });

  it("at the gate: the boss panel is the challenge card, the boards are dimmed", () => {
    const { onChallenge } = setup(makeState({ mates: 10, stock: stockOf({ pawn: 150 }) }));
    const panel = screen.getByTestId("boss-panel");
    expect(panel).toHaveAttribute("data-mode", "gate");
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
    // One board: the card fills the space under it, even while locked.
    expect(screen.getByTestId("buy-board")).toHaveTextContent("Beat Pete the Pawn-Pusher to unlock board 2");
    rerender(atLeague(1, { boards: [atLeague(1).boards[0]], gold: 1e9 }));
    fireEvent.click(screen.getByRole("button", { name: /Buy board/ }));
    expect(onBuyBoard).toHaveBeenCalled();
    // A full grid with a locked next board: the boss panel already names it.
    rerender(atLeague(1));
    expect(screen.queryByTestId("buy-board")).toBeNull();
    rerender(atLeague(2, { boards: atLeague(1).boards, gold: 1e9 }));
    expect(screen.getByTestId("buy-board")).toHaveTextContent("Buy board");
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

  it("the coach's last step rings the boss panel", () => {
    setup(makeState({ mates: 3 }));
    expect(screen.getByTestId("boss-panel")).toHaveAttribute("data-factory-tutorial", "gate");
  });

  it("draws the league's backdrop behind the boards, the Hall of Fame's in league 8", () => {
    const { rerender } = setup(makeState());
    expect(document.querySelector(".ig-tr-backdrop")).toHaveAttribute("data-league", "0");
    rerender(atLeague(8));
    expect(document.querySelector(".ig-tr-backdrop")).toHaveAttribute("data-league", "8");
  });

  it("stamps IMMORTAL!!! over the hall on a new Immortal, not while covered", () => {
    const handlers = { onAttack: vi.fn(), onBrilliancy: vi.fn(), onBench: vi.fn(), onChallenge: vi.fn(), onBuyBoard: vi.fn() };
    const s = atLeague(3);
    const { rerender } = render(<Hall state={s} boardMates={[]} boardLastMates={[]} immortalKey={0} {...handlers} />);
    rerender(<Hall state={s} boardMates={[]} boardLastMates={[]} immortalKey={1} boardImmortal={[1]} {...handlers} />);
    expect(screen.getByTestId("immortal-stamp")).toBeInTheDocument();
    rerender(<Hall state={s} boardMates={[]} boardLastMates={[]} immortalKey={2} boardImmortal={[2]} quiet {...handlers} />);
    expect(screen.queryByTestId("immortal-stamp")).toBeNull();
  });

  it("shows Season N when a new season starts", () => {
    const s = atLeague(8);
    const { rerender } = setup(s);
    expect(screen.queryByTestId("season-banner")).toBeNull();
    rerender({ ...makeState(), season: { ...s.season, number: 2 } });
    expect(screen.getByTestId("season-banner")).toHaveTextContent("Season 2");
  });
});

