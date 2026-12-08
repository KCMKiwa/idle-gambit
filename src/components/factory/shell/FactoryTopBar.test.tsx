import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FactoryTopBar, type FactoryTopBarProps } from "./FactoryTopBar";

function props(patch: Partial<FactoryTopBarProps> = {}): FactoryTopBarProps {
  return {
    gold: 1234,
    goldRate: 12,
    mates: 12_345,
    target: 1_000_000,
    fraction: 0.012345,
    mateRate: 3.5,
    league: 4,
    leagueName: "City League",
    leagueLine: "Boss in 655",
    atGate: false,
    blitzMs: 0,
    blitzTotalMs: 30_000,
    blitzFactor: 5,
    trophies: null,
    tempo: null,
    muted: false,
    onToggleMute: vi.fn(),
    onOpenSettings: vi.fn(),
    ...patch,
  };
}

describe("FactoryTopBar", () => {
  it("shows gold with the fly-coins anchor, the counter against the million and the league", () => {
    render(<FactoryTopBar {...props()} />);
    const gold = screen.getByTestId("gold-value");
    expect(gold).toHaveAttribute("data-gold-counter");
    expect(gold).toHaveTextContent("1,234");
    expect(screen.getByTestId("mates-value")).toHaveTextContent("12,345");
    expect(screen.getByLabelText("Checkmates 12,345 of 1,000,000")).toBeInTheDocument();
    expect(screen.getByTestId("league-block")).toHaveTextContent("City League");
    expect(screen.getByTestId("league-line")).toHaveTextContent("Boss in 655");
    expect(screen.getByTestId("mate-rate")).toHaveTextContent("/s");
  });

  it("marks the gate line as a warning", () => {
    render(<FactoryTopBar {...props({ atGate: true, leagueLine: "Pete blocks the way" })} />);
    expect(screen.getByTestId("league-line")).toHaveTextContent("Pete blocks the way");
    expect(screen.getByTestId("league-line").className).toContain("text-bad");
  });

  it("mute and settings buttons call back", () => {
    const p = props();
    render(<FactoryTopBar {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Mute sound" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(p.onToggleMute).toHaveBeenCalledTimes(1);
    expect(p.onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("shows the Blitz chip only while Blitz runs", () => {
    const { rerender } = render(<FactoryTopBar {...props()} />);
    expect(screen.queryByTestId("blitz-chip")).toBeNull();
    rerender(<FactoryTopBar {...props({ blitzMs: 20_000 })} />);
    expect(screen.getByTestId("blitz-chip")).toHaveAccessibleName(/Blitz: production ×\d+, 20 seconds left/);
  });

  it("shows the Trophy chip only once the player has had a Trophy", () => {
    const { rerender } = render(<FactoryTopBar {...props()} />);
    expect(screen.queryByTestId("trophy-chip")).toBeNull();
    rerender(<FactoryTopBar {...props({ trophies: 0 })} />);
    expect(screen.getByTestId("trophy-chip")).toHaveAccessibleName("Trophies: 0");
  });

  it("reserves the Tempo row and fills it once Tempo is unlocked", () => {
    const { rerender } = render(<FactoryTopBar {...props()} />);
    expect(screen.getByTestId("tempo-slot")).toBeEmptyDOMElement();
    rerender(<FactoryTopBar {...props({ tempo: { value: 0.5, multiplier: 1.25, onFire: false } })} />);
    const meter = screen.getByRole("meter", { name: "Tempo" });
    expect(meter).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByTestId("tempo-label")).toHaveTextContent("×1.3 gold");
    rerender(<FactoryTopBar {...props({ tempo: { value: 1, multiplier: 1.5, onFire: true } })} />);
    expect(screen.getByTestId("tempo-flames")).toBeInTheDocument();
  });
});
