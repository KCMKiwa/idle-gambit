import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeState } from "@/components/testing";
import { GoalBanner } from "./GoalBanner";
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
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("upgrades");
    fireEvent.click(rivals);
    expect(onChange).toHaveBeenCalledWith("rivals");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Content");
  });

  it("pause menu: resume, settings, credits, back to title and quit", () => {
    const p = { onResume: vi.fn(), onSettings: vi.fn(), onCredits: vi.fn(), onBackToTitle: vi.fn(), onQuit: vi.fn() };
    render(<PauseMenu {...p} />);
    expect(screen.getByRole("button", { name: "Resume" })).toHaveFocus();
    for (const name of ["Settings", "Credits", "Back to title", "Quit to desktop"]) {
      fireEvent.click(screen.getByRole("button", { name }));
    }
    expect(p.onSettings).toHaveBeenCalled();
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
    render(<VictoryModal stats={stats} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "World Champion" })).toHaveTextContent("1,234");
  });
});
