import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MissionStatus } from "@/lib/game";
import { TopBar, type TopBarProps } from "./TopBar";

const MISSION: MissionStatus = {
  checkmates: 1,
  target: 100_000,
  ratePerSecond: 0,
  nextMilestone: 10,
  previousMilestone: 1,
  unlocked: false,
  requirement: "Win the title Club Player and learn Checkmate in One to let your academy checkmate",
  done: false,
};

function props(overrides: Partial<TopBarProps> = {}): TopBarProps {
  return {
    insight: 100,
    perSecond: 10,
    elo: 742,
    titleName: "Club Rookie",
    eloFraction: 0.5,
    nextRivalName: "Bianca Bishop",
    nextRivalElo: 900,
    eloCap: null,
    mission: MISSION,
    onOpenRoad: vi.fn(),
    showCrowns: false,
    crowns: 0,
    muted: false,
    onToggleMute: vi.fn(),
    onOpenSettings: vi.fn(),
    ...overrides,
  };
}

afterEach(() => document.documentElement.classList.remove("reduced-motion"));

describe("TopBar", () => {
  it("shows Insight, rate, Elo progress, Crowns and the extra slot after them", () => {
    render(<TopBar {...props({ showCrowns: true, crowns: 3, extra: <span>Blitz 0:30</span> })} />);
    expect(screen.getByTestId("insight-value")).toHaveTextContent("100");
    expect(screen.getByText("+10 /s")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progress to the next rival" })).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByText("Next: Bianca Bishop at 900")).toBeInTheDocument();
    const crowns = screen.getByLabelText("Crowns");
    expect(crowns).toHaveTextContent("3");
    expect(crowns.compareDocumentPosition(screen.getByText("Blitz 0:30")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("follows passive income and drops at once, bumps on a jump", () => {
    const p = props();
    const { rerender } = render(<TopBar {...p} />);
    const value = screen.getByTestId("insight-value");
    rerender(<TopBar {...p} insight={101} />);
    expect(value).toHaveTextContent(/^101$/);
    expect(value).not.toHaveClass("ig-bump");
    rerender(<TopBar {...p} insight={20} />);
    expect(value).toHaveTextContent(/^20$/);
    rerender(<TopBar {...p} insight={5000} />);
    expect(value).toHaveClass("ig-bump");
  });

  it("shows a jump at once with reduced motion", () => {
    document.documentElement.classList.add("reduced-motion");
    const p = props();
    const { rerender } = render(<TopBar {...p} />);
    rerender(<TopBar {...p} insight={5000} />);
    const value = screen.getByTestId("insight-value");
    expect(value).toHaveTextContent(/^5,000$/);
    expect(value).not.toHaveClass("ig-bump");
  });

  it("mutes and opens settings", () => {
    const p = props({ muted: true });
    render(<TopBar {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Unmute sound" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(p.onToggleMute).toHaveBeenCalledTimes(1);
    expect(p.onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("shows the mission next to Elo: count, bar between milestones and the rate once it is above zero", () => {
    const { rerender } = render(<TopBar {...props()} />);
    const mission = screen.getByRole("button", { name: /^Checkmates 1 of 100,000/ });
    expect(mission).toHaveAttribute("data-tutorial", "mission");
    expect(screen.getByTestId("checkmates-value")).toHaveTextContent("Checkmates 1 / 100,000");
    expect(screen.getByRole("progressbar", { name: "Progress to the next checkmate milestone" })).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
    expect(mission).toHaveTextContent("Next: 10");
    expect(mission).not.toHaveTextContent("/s");
    rerender(
      <TopBar
        {...props({
          mission: { ...MISSION, checkmates: 55_555.9, previousMilestone: 10_000, nextMilestone: 100_000, ratePerSecond: 0.4321, unlocked: true, requirement: "" },
        })}
      />,
    );
    expect(screen.getByTestId("checkmates-value")).toHaveTextContent("Checkmates 55,555 / 100,000");
    expect(screen.getByRole("progressbar", { name: "Progress to the next checkmate milestone" })).toHaveAttribute(
      "aria-valuenow",
      "51",
    );
    expect(mission).toHaveTextContent("+0.43/s");
    rerender(<TopBar {...props({ mission: { ...MISSION, ratePerSecond: 0.001, unlocked: true } })} />);
    expect(mission).toHaveTextContent("+0.06/min");
  });

  it("says who holds the Elo cap and opens the Road from the Elo block and the mission", () => {
    const p = props({ eloCap: { rivalName: "Bianca Bishop", cap: 525 } });
    render(<TopBar {...p} />);
    // Short enough for the 240 px block with the longest rival name ("Pete the Pawn-Pusher").
    expect(screen.getByText("Next: beat Bianca Bishop")).toBeInTheDocument();
    expect(screen.queryByText("Next: Bianca Bishop at 900")).toBeNull();
    const eloBlock = screen.getByTitle("Your Elo stays at 525 until you beat Bianca Bishop. Open the Road to 1000 (R)");
    expect(eloBlock).toHaveAttribute("data-tutorial", "elo");
    fireEvent.click(eloBlock);
    fireEvent.click(screen.getByRole("button", { name: /^Checkmates/ }));
    expect(p.onOpenRoad).toHaveBeenCalledTimes(2);
  });
});
