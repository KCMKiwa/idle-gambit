import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeState } from "@/components/testing";
import { GoalBanner } from "./GoalBanner";
import { LegendModal } from "./LegendModal";
import { OfflineModal } from "./OfflineModal";
import { PauseMenu } from "./PauseMenu";
import { PromoteModal } from "./PromoteModal";
import { SIDE_TABS, SidePanel } from "./SidePanel";
import { VictoryModal } from "./VictoryModal";

describe("shell chrome", () => {
  it("goal banner: the quest scroll says what to do next", () => {
    render(<GoalBanner text="Unlock The Rook" extra="Promotion is ready" />);
    const banner = screen.getByRole("region", { name: "Next goal" });
    expect(banner).toHaveClass("ig-scroll");
    expect(banner).toHaveTextContent("Unlock The Rook");
    expect(banner).toHaveTextContent("Promotion is ready");
    expect(screen.queryByTestId("goal-mission")).toBeNull();
    expect(screen.queryByRole("button", { name: /Road to 1000/ })).toBeNull();
  });

  it("goal banner: two lines at most, the goal's extra wins over the mission line", () => {
    render(<GoalBanner text="Unlock The Rook" extra="Promotion is ready" mission="Your academy still needs 99,999 checkmates." />);
    expect(screen.getByTestId("goal-extra")).toHaveTextContent("Promotion is ready");
    expect(screen.queryByTestId("goal-mission")).toBeNull();
    expect(screen.getByTestId("goal-lines").children).toHaveLength(2);
    expect(screen.getByRole("region", { name: "Next goal" })).toHaveAttribute("title", "Unlock The Rook\nPromotion is ready");
  });

  it("goal banner: the mission line and the Road to 1000 button", () => {
    const onOpenRoad = vi.fn();
    render(<GoalBanner text="Unlock The Rook" extra={null} mission="Your academy still needs 99,999 checkmates." onOpenRoad={onOpenRoad} />);
    expect(screen.getByTestId("goal-mission")).toHaveTextContent("Mission: Your academy still needs 99,999 checkmates.");
    const road = screen.getByRole("button", { name: "Road to 1000" });
    expect(road).toHaveAttribute("data-tutorial", "road");
    fireEvent.click(road);
    expect(onOpenRoad).toHaveBeenCalledTimes(1);
  });

  it("side panel: physical tabs with icons, arrow keys, and a pip for alerts", () => {
    const onChange = vi.fn();
    render(
      <SidePanel active="academy" alerts={{ rivals: true }} onChange={onChange}>
        Content
      </SidePanel>,
    );
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(SIDE_TABS.length);
    expect(screen.getByRole("tab", { name: "Academy" })).toHaveAttribute("aria-selected", "true");
    const rivals = screen.getByRole("tab", { name: /^Rivals\s*\(something to do\)$/ });
    expect(rivals.querySelector(".ig-pip")).not.toBeNull();
    expect(rivals.querySelector("svg")).not.toBeNull();
    expect(rivals).toHaveAttribute("data-tutorial", "rivals-tab");
    expect(screen.getByRole("tab", { name: "Academy" })).not.toHaveAttribute("data-tutorial");
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("upgrades");
    fireEvent.click(rivals);
    expect(onChange).toHaveBeenCalledWith("rivals");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Content");
  });

  it("pause menu: resume, settings, how to play, credits, back to title and quit", () => {
    const p = {
      onResume: vi.fn(),
      onSettings: vi.fn(),
      onCredits: vi.fn(),
      onHowToPlay: vi.fn(),
      onBackToTitle: vi.fn(),
      onQuit: vi.fn(),
    };
    render(<PauseMenu {...p} />);
    expect(screen.getByRole("button", { name: "Resume" })).toHaveFocus();
    for (const name of ["Settings", "How to play", "Credits", "Back to title", "Quit to desktop"]) {
      fireEvent.click(screen.getByRole("button", { name }));
    }
    expect(p.onSettings).toHaveBeenCalled();
    expect(p.onHowToPlay).toHaveBeenCalled();
    expect(p.onCredits).toHaveBeenCalled();
    expect(p.onBackToTitle).toHaveBeenCalled();
    expect(p.onQuit).toHaveBeenCalled();
  });

  it("offline report: time away and the gain", () => {
    const onClose = vi.fn();
    render(
      <OfflineModal
        report={{ elapsedMs: 7_200_000, creditedMs: 7_200_000, gain: 12_345, efficiency: 0.5, capped: false }}
        onClose={onClose}
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "While you were away" });
    expect(dialog).toHaveTextContent("+12,345");
    expect(dialog).toHaveTextContent("at 50 % efficiency");
    fireEvent.click(screen.getByRole("button", { name: "Back to the board" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("promote and victory dialogs", () => {
    const onConfirm = vi.fn();
    const { unmount } = render(<PromoteModal crownsGain={3} onConfirm={onConfirm} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Promote for 3 Crowns" }));
    expect(onConfirm).toHaveBeenCalled();
    unmount();
    const stats = makeState((s) => (s.stats.manualSolves = 1234)).stats;
    const victory = render(<VictoryModal stats={stats} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Club Champion" })).toHaveTextContent("1,234");
    expect(screen.queryByTestId("victory-mission")).toBeNull();
    victory.unmount();
    render(<VictoryModal stats={stats} missionOpen onClose={vi.fn()} />);
    expect(screen.getByTestId("victory-mission")).toHaveTextContent("One goal left: 100,000 checkmates");
  });

  it("Chess Legend: the totals that exist", () => {
    const onClose = vi.fn();
    const stats = makeState((s) => {
      s.stats.timePlayedMs = 5 * 3_600_000;
      s.stats.gamesWon = 12;
      s.stats.checkmates = 100_000.4;
      s.stats.promotions = 3;
    }).stats;
    render(<LegendModal stats={stats} stars={17} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Chess Legend" });
    const value = (label: string) => screen.getByText(label).nextElementSibling;
    expect(value("Time played")).toHaveTextContent("5h");
    expect(value("Games won")).toHaveTextContent("12");
    expect(value("Checkmates")).toHaveTextContent("100,000");
    expect(value("Master Class stars")).toHaveTextContent("17");
    expect(value("Promotions")).toHaveTextContent("3");
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep playing" }));
    expect(onClose).toHaveBeenCalled();
  });
});
