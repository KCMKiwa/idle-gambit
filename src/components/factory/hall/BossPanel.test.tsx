import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BOSS_COOLDOWN_MS, type FactoryState } from "@/lib/factory";
import { bossRecipeOf, gateOf } from "@/lib/factory/rules";
import { atLeague, makeState, stockOf } from "@/lib/factory/testing";
import { BOSS_TAUNTS, TAUNT_EVERY_MS, TAUNT_SHOW_MS } from "../view";
import { BossPanel, HALL_OF_FAME_LINE, SHORT_STOCK_HINT } from "./BossPanel";

function setup(state: FactoryState, compact = false) {
  const onChallenge = vi.fn();
  render(<BossPanel state={state} compact={compact} onChallenge={onChallenge} />);
  return { onChallenge, panel: screen.getByTestId("boss-panel") };
}

/** Stock for `n` strikes against the boss of `league`. */
function strikes(league: number, n: number) {
  const r = bossRecipeOf(league);
  return stockOf({ pawn: r.pawn * n, knight: r.knight * n, bishop: r.bishop * n, rook: r.rook * n, queen: r.queen * n });
}

describe("BossPanel: on the road", () => {
  it("names the next boss, his league, the league's progress and what he unlocks", () => {
    const { panel } = setup(makeState({ mates: 5 }));
    expect(panel).toHaveAttribute("data-mode", "road");
    expect(panel).toHaveAttribute("data-factory-tutorial", "gate");
    expect(panel).toHaveTextContent("Pete the Pawn-Pusher");
    expect(panel).toHaveTextContent("Boss of the Park Bench");
    expect(screen.getByTestId("boss-progress-label")).toHaveTextContent("5 / 10 checkmates");
    expect(screen.getByRole("progressbar", { name: "Park Bench: progress to the gate" })).toBeInTheDocument();
    expect(screen.getByTestId("boss-unlocks")).toHaveTextContent("Beat Pete to unlock: Knight · Board 2");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("taunts from 80 % of the league on, in the taunt window of the clock", () => {
    setup(makeState({ mates: 7, lastSeen: 0 }));
    expect(screen.queryByTestId("boss-say")).toBeNull();
    document.body.innerHTML = "";
    setup(makeState({ mates: 8, lastSeen: TAUNT_EVERY_MS + 100 }));
    expect(screen.getByTestId("boss-say")).toHaveTextContent(BOSS_TAUNTS.pete[1]);
    document.body.innerHTML = "";
    setup(makeState({ mates: 8, lastSeen: TAUNT_SHOW_MS + 100 }));
    expect(screen.queryByTestId("boss-say")).toBeNull();
  });

  it("collapses to a strip with 5–8 boards", () => {
    const { panel } = setup(atLeague(5, { mates: 30_000 }), true);
    expect(panel).toHaveAttribute("data-variant", "strip");
    expect(panel).toHaveTextContent("The Castellan");
    expect(screen.getByTestId("boss-progress-label")).toHaveTextContent("30,000 / 100,000 checkmates");
  });
});

describe("BossPanel: at the gate", () => {
  it("is the challenge card; short stock is red with the hint", () => {
    const { panel, onChallenge } = setup(makeState({ mates: 10, stock: strikes(0, 2) }));
    expect(panel).toHaveAttribute("data-mode", "gate");
    expect(screen.getByTestId("strikes-in-stock")).toHaveTextContent("2 / 5 strikes in stock");
    expect(screen.getByTestId("strikes-in-stock")).toHaveClass("text-bad");
    expect(screen.getByTestId("boss-hint")).toHaveTextContent(SHORT_STOCK_HINT);
    expect(panel).toHaveTextContent("5 hits · 45 s fuse");
    const btn = screen.getByRole("button", { name: /CHALLENGE PETE/ });
    // Short of strikes it can still be pressed, but it does not pulse and its tooltip says why.
    expect(btn).not.toHaveClass("ig-fx3-pulse");
    expect(btn).toHaveAttribute("title", expect.stringContaining("only 2 of 5 strikes"));
    fireEvent.click(btn);
    expect(onChallenge).toHaveBeenCalledTimes(1);
  });

  it("with enough strikes the count is green and the hint is gone", () => {
    setup(makeState({ mates: 10, stock: strikes(0, 5) }));
    expect(screen.getByTestId("strikes-in-stock")).toHaveClass("text-good");
    expect(screen.getByRole("button", { name: /CHALLENGE PETE/ })).toHaveClass("ig-fx3-pulse");
    expect(screen.queryByTestId("boss-hint")).toBeNull();
  });

  it("counts down to the rematch after a lost fight", () => {
    setup(makeState({ mates: 10, lastSeen: 1000, boss: { fight: null, cooldownUntil: 1000 + BOSS_COOLDOWN_MS } }));
    const btn = screen.getByRole("button", { name: "Rematch in 20 s" });
    expect(btn).toBeDisabled();
    expect(btn).not.toHaveClass("ig-fx3-pulse");
    expect(screen.queryByTestId("boss-hint")).toBeNull();
  });

  it("the strip keeps the button and the strikes", () => {
    const { onChallenge } = setup(atLeague(7, { mates: gateOf(7), stock: strikes(7, 3) }), true);
    fireEvent.click(screen.getByRole("button", { name: /CHALLENGE THE CHAMPION/ }));
    expect(onChallenge).toHaveBeenCalled();
    expect(screen.getByTestId("strikes-in-stock")).toHaveTextContent(/^3 \/ \d+ strikes$/);
  });
});

describe("BossPanel: Hall of Fame", () => {
  it("shows the beaten Champion and no more gates", () => {
    const { panel } = setup(atLeague(8));
    expect(panel).toHaveAttribute("data-mode", "fame");
    expect(panel).toHaveTextContent("The Champion");
    expect(panel).toHaveTextContent(HALL_OF_FAME_LINE);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers the next season when asked to", () => {
    const onStartSeason = vi.fn();
    render(<BossPanel state={atLeague(8)} compact={false} onChallenge={() => {}} onStartSeason={onStartSeason} />);
    fireEvent.click(screen.getByRole("button", { name: /^Start season 2/ }));
    expect(onStartSeason).toHaveBeenCalled();
    document.body.innerHTML = "";
    render(<BossPanel state={atLeague(8)} compact onChallenge={() => {}} onStartSeason={onStartSeason} />);
    expect(screen.getByTestId("start-season")).toHaveTextContent("Start season 2");
  });
});
