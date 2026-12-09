import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { bossCardView, LEAGUES, reduce } from "@/lib/factory";
import { atLeague, makeState } from "@/lib/factory/testing";
import { bossProgressText, OpponentCard } from "./OpponentCard";

function card(state = makeState({ mates: 3 }), patch: Partial<Parameters<typeof OpponentCard>[0]> = {}) {
  const onChallenge = vi.fn();
  const onStartSeason = vi.fn();
  const view = render(<OpponentCard card={bossCardView(state)} paused={false} onChallenge={onChallenge} onStartSeason={onStartSeason} {...patch} />);
  return { onChallenge, onStartSeason, view };
}

describe("OpponentCard", () => {
  it("compact progress whatever the gate", () => {
    expect(bossProgressText(3, 10)).toBe("3 / 10 checkmates");
    expect(bossProgressText(182_400, 250_000)).toBe("182.4K / 250K checkmates");
  });

  it("before the gate: red OPPONENT tab, portrait, name, progress, bar and the unlock line", () => {
    card();
    const c = screen.getByTestId("boss-card");
    expect(c).toHaveAttribute("data-state", "progress");
    expect(c).toHaveAttribute("data-tone", "red");
    expect(screen.getByRole("heading", { name: "Opponent" })).toHaveClass("ig-st-tab");
    expect(c.querySelectorAll("[data-boss-portrait]")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Pete the Pawn-Pusher");
    expect(screen.getByTestId("boss-progress")).toHaveTextContent("3 / 10 checkmates");
    expect(screen.getByTestId("boss-unlock").textContent!.length).toBeGreaterThan(0);
    expect(screen.queryByTestId("boss-challenge")).toBeNull();
  });

  it("at the gate: CHALLENGE (key C) calls back; paused it is disabled", () => {
    const gate = makeState({ mates: LEAGUES[0].gate });
    const { onChallenge, view } = card(gate);
    const button = screen.getByTestId("boss-challenge");
    expect(button).toHaveAttribute("aria-keyshortcuts", "C");
    expect(button).toHaveClass("ig-btn-bad");
    fireEvent.click(button);
    expect(onChallenge).toHaveBeenCalledTimes(1);
    view.unmount();
    card(gate, { paused: true });
    expect(screen.getByTestId("boss-challenge")).toBeDisabled();
  });

  it("in the fight: BOSS FIGHT tab, the clock, CHECK! parried and the king's bar", () => {
    const gate = makeState({ mates: LEAGUES[0].gate });
    const fight = reduce(gate, { type: "challengeBoss", now: gate.lastSeen });
    card(fight);
    expect(screen.getByTestId("boss-card")).toHaveAttribute("data-state", "fight");
    expect(screen.getByRole("heading", { name: "Boss fight" })).toBeInTheDocument();
    expect(document.querySelectorAll("[data-clock]")).toHaveLength(1);
    expect(screen.getByTestId("boss-checks")).toHaveTextContent(/CHECK! \d+ \/ \d+ parried/);
    expect(screen.getByRole("progressbar", { name: /king/ })).toBeInTheDocument();
  });

  it("the longest boss names stay whole (no truncation class)", () => {
    for (const league of [0, 3, 7]) {
      const { view } = card(atLeague(league));
      const name = screen.getByRole("heading", { level: 3 });
      expect(name.className).not.toMatch(/truncate|ellipsis/);
      view.unmount();
    }
  });

  it("the Hall of Fame: a purple card that offers the next season", () => {
    const { onStartSeason } = card(atLeague(8), { card: null, nextSeason: 2 });
    expect(screen.getByTestId("hall-of-fame")).toHaveAttribute("data-tone", "purple");
    fireEvent.click(screen.getByTestId("start-season"));
    expect(onStartSeason).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("start-season")).toHaveTextContent("Start season 2");
  });
});
