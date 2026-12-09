import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ladderView } from "@/lib/factory";
import { atLeague } from "@/lib/factory/testing";
import { LeagueLadder, rungTip } from "./LeagueLadder";

describe("LeagueLadder", () => {
  it("eight crests and the crown: done, current, later; the line under them", () => {
    render(<LeagueLadder view={ladderView(atLeague(1))} />);
    const rungs = screen.getAllByTestId("ladder-rung");
    expect(rungs).toHaveLength(8);
    expect(rungs.map((r) => r.getAttribute("data-status"))).toEqual(["done", "current", "later", "later", "later", "later", "later", "later"]);
    expect(screen.getByTestId("ladder-crown")).toHaveAttribute("data-status", "later");
    expect(screen.getByTestId("ladder-line")).toHaveTextContent("League 2 of 8 · Chess Café");
    expect(screen.getByTestId("league-ladder")).toHaveAttribute("data-ladder");
  });

  it("each crest names its league and boss on hover and to screen readers", () => {
    const view = ladderView(atLeague(3));
    render(<LeagueLadder view={view} />);
    expect(rungTip(view.rungs[3])).toBe(`${view.rungs[3].name} · ${view.rungs[3].bossName}`);
    expect(screen.getAllByTestId("ladder-rung")[3]).toHaveAccessibleName(`League 4: ${view.rungs[3].name}, boss ${view.rungs[3].bossName} (now)`);
    expect(screen.getAllByTestId("ladder-rung")[0].querySelector(".ig-st-rung-tick")).not.toBeNull();
  });

  it("in the Hall of Fame the crown is current", () => {
    render(<LeagueLadder view={ladderView(atLeague(8))} />);
    expect(screen.getByTestId("ladder-crown")).toHaveAttribute("data-status", "current");
    expect(screen.getAllByTestId("ladder-rung").every((r) => r.getAttribute("data-status") === "done")).toBe(true);
  });

  it("a crest that becomes current pops; not on mount", () => {
    const { rerender } = render(<LeagueLadder view={ladderView(atLeague(2))} />);
    expect(document.querySelector(".ig-st-rung-pop")).toBeNull();
    rerender(<LeagueLadder view={ladderView(atLeague(3))} />);
    expect(screen.getAllByTestId("ladder-rung")[3]).toHaveClass("ig-st-rung-pop");
    rerender(<LeagueLadder view={ladderView(atLeague(8))} />);
    expect(screen.getByTestId("ladder-crown")).toHaveClass("ig-st-rung-pop");
  });
});
