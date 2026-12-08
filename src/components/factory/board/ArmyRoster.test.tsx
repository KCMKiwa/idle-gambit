import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { armyRosterView } from "@/lib/factory";
import { atLeague, makeState, withLevels } from "@/lib/factory/testing";
import { ArmyRoster, rosterGroups } from "./ArmyRoster";

describe("ArmyRoster", () => {
  it("shows 'Your set n / 15' and fifteen slots, owned in colour, the rest as silhouettes", () => {
    const view = armyRosterView(withLevels(makeState(), { "recruit-pawn": 3 }));
    render(<ArmyRoster view={view} />);
    expect(screen.getByTestId("roster-count")).toHaveTextContent("3 / 15");
    const slots = screen.getAllByTestId("roster-slot");
    expect(slots).toHaveLength(15);
    expect(slots.filter((s) => s.hasAttribute("data-owned"))).toHaveLength(3);
    for (const s of slots.filter((x) => !x.hasAttribute("data-owned"))) expect(s).toHaveClass("ig-silhouette");
  });

  it("a kind not unlocked yet has a lock and says after which boss (hover and focus)", () => {
    render(<ArmyRoster view={armyRosterView(makeState())} />);
    const groups = screen.getAllByTestId("roster-group");
    expect(groups.map((g) => g.getAttribute("data-kind"))).toEqual(["pawn", "knight", "bishop", "rook", "queen"]);
    const knights = groups[1];
    expect(knights).toHaveAttribute("data-locked");
    expect(knights).toHaveAttribute("tabindex", "0");
    expect(knights).toHaveAccessibleName("Knights: after Pete");
    expect(within(knights).getByText("after Pete")).toBeInTheDocument();
    expect(groups[0]).not.toHaveAttribute("data-locked");
  });

  it("the full set late in the game: nothing locked", () => {
    const s = withLevels(atLeague(5), { "recruit-pawn": 8, "recruit-knight": 2, "recruit-bishop": 2, "recruit-rook": 2, "recruit-queen": 1 });
    render(<ArmyRoster view={armyRosterView(s)} />);
    expect(screen.getByTestId("roster-count")).toHaveTextContent("15 / 15");
    expect(screen.queryByText(/^after /)).toBeNull();
  });

  it("groups the slots by kind in order", () => {
    const groups = rosterGroups(armyRosterView(makeState()).slots);
    expect(groups.map((g) => g.slots.length)).toEqual([8, 2, 2, 2, 1]);
  });
});
