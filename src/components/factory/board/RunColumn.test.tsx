import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ladderView, tempoView } from "@/lib/factory";
import { atLeague, makeState } from "@/lib/factory/testing";
import { GoldCard, MatesCard, PowerChips, RunColumn, RunFooter } from "./RunColumn";

describe("RunColumn", () => {
  it("the checkmates card: blue tab, the total, 'of 1,000,000' and a thin bar", () => {
    render(<MatesCard mates={12_345} target={1_000_000} fraction={0.25} />);
    const card = screen.getByTestId("mates-card");
    expect(card).toHaveAttribute("data-tone", "blue");
    expect(card.querySelectorAll("[data-mates-counter]")).toHaveLength(1);
    expect(screen.getByTestId("mates-value")).toHaveTextContent("12,345");
    expect(screen.getByTestId("mates-target")).toHaveTextContent("of 1,000,000");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
  });

  it("the power chips: red HAND, blue ARMY, Tempo only once unlocked", () => {
    const state = makeState();
    render(<PowerChips hand={6.1} army={148} tempo={tempoView(state)} />);
    expect(screen.getByTestId("power-hand")).toHaveTextContent("HAND 6.1");
    expect(screen.getByTestId("power-hand")).toHaveAttribute("data-tone", "red");
    expect(screen.getByTestId("power-army")).toHaveTextContent("ARMY 148/s");
    expect(screen.getByTestId("power-army")).toHaveAttribute("data-tone", "blue");
  });

  it("the gold card: gold tab, the amount, the rate; the purple Trophies chip opens Records", () => {
    const onOpenRecords = vi.fn();
    render(<GoldCard gold={1234} goldRate={39} trophies={3} onOpenRecords={onOpenRecords} />);
    expect(screen.getByTestId("gold-card")).toHaveAttribute("data-tone", "gold");
    expect(document.querySelectorAll("[data-gold-counter]")).toHaveLength(1);
    expect(screen.getByTestId("gold-value")).toHaveTextContent("1,234");
    expect(screen.getByTestId("gold-rate")).toHaveTextContent("+39 /s");
    fireEvent.click(screen.getByTestId("trophy-chip"));
    expect(onOpenRecords).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("trophy-chip")).toHaveAccessibleName("Trophies 3: open Records");
  });

  it("the footer: Records, mute and settings", () => {
    const onOpenRecords = vi.fn();
    const onToggleMute = vi.fn();
    const onOpenSettings = vi.fn();
    render(<RunFooter muted={false} onOpenRecords={onOpenRecords} onToggleMute={onToggleMute} onOpenSettings={onOpenSettings} />);
    fireEvent.click(screen.getByTestId("records-button"));
    fireEvent.click(screen.getByRole("button", { name: "Mute sound" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect([onOpenRecords, onToggleMute, onOpenSettings].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("the column in order; the ladder steps aside in a fight", () => {
    const state = atLeague(2);
    const props = {
      opponent: <section data-testid="opp" />,
      mates: { mates: 500, target: 1_000_000, fraction: 0.0005 },
      power: { hand: 1, army: 2, tempo: tempoView(state) },
      gold: { gold: 10, goldRate: 1, trophies: 0 },
      ladder: ladderView(state),
      footer: { muted: true, onToggleMute: () => {}, onOpenSettings: () => {} },
      onOpenRecords: () => {},
    };
    const { rerender } = render(<RunColumn {...props} fight={false} />);
    const order = [...screen.getByTestId("run-column").children].map((c) => c.getAttribute("data-testid") ?? c.className);
    expect(order[0]).toBe("opp");
    expect(order[1]).toBe("mates-card");
    expect(screen.getByTestId("league-ladder")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unmute sound" })).toHaveAttribute("aria-pressed", "true");
    rerender(<RunColumn {...props} fight />);
    expect(screen.queryByTestId("league-ladder")).toBeNull();
  });
});
