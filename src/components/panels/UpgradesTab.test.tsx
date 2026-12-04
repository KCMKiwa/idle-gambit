import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UPGRADES, titleName } from "@/lib/game";
import { makeState } from "@/components/testing";
import { UpgradesTab } from "./UpgradesTab";

describe("UpgradesTab", () => {
  it("buys the next level of an affordable upgrade", () => {
    const act = vi.fn();
    render(<UpgradesTab state={makeState((s) => (s.insight = 150))} act={act} />);
    const row = screen.getByRole("listitem", { name: "Sharper Focus I" });
    fireEvent.click(within(row).getByRole("button", { name: "Buy · 100" }));
    expect(act).toHaveBeenCalledWith({ type: "buyUpgrade", id: "sharperFocus" });
  });

  it("disables unaffordable upgrades and shows requirements and maxed state", () => {
    const state = makeState((s) => {
      s.upgrades.comboTraining = 2;
    });
    render(<UpgradesTab state={state} act={vi.fn()} />);
    expect(within(screen.getByRole("listitem", { name: "Sharper Focus I" })).getByRole("button")).toBeDisabled();
    expect(within(screen.getByRole("listitem", { name: "Academy Manager" })).getByText(`Requires ${titleName(UPGRADES.find((u) => u.id === "academyManager")!.levels[0].requiresTitle)}`)).toBeInTheDocument();
    expect(within(screen.getByRole("listitem", { name: "Combo Training II" })).getByText("Maxed")).toBeInTheDocument();
  });
});
