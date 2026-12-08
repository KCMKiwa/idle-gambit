import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HALL_OF_FAME, seasonView, treeView, trophiesSpent, trophyView } from "@/lib/factory";
import { atLeague } from "@/lib/factory/testing";
import { RecordsTab, trophyLedger } from "./RecordsTab";

describe("RecordsTab", () => {
  it("shows the ladder with beaten, current and locked leagues and their ranges", () => {
    const { container } = render(<RecordsTab state={atLeague(2)} />);
    const items = container.querySelectorAll("[data-status]");
    expect(items.length).toBeGreaterThanOrEqual(8);
    expect(items[0]).toHaveAttribute("data-status", "done");
    expect(items[1]).toHaveAttribute("data-status", "done");
    expect(items[2]).toHaveAttribute("data-status", "current");
    expect(items[3]).toHaveAttribute("data-status", "locked");
    expect(screen.getAllByTestId("ladder-range")[0]).toHaveTextContent("0–10 checkmates");
    expect(screen.getByText("World Championship")).toBeInTheDocument();
  });

  it("shows the statistics and the achievements", () => {
    render(<RecordsTab state={atLeague(2)} />);
    expect(screen.getByRole("heading", { name: "Statistics" })).toBeInTheDocument();
    const stats = screen.getByLabelText("Statistics");
    expect(stats).toHaveTextContent("Hits");
    expect(stats).toHaveTextContent("Checks parried");
    expect(screen.getByRole("heading", { name: /^Achievements 0 \/ \d+/ })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Achievements" }).children.length).toBeGreaterThan(10);
  });

  it("hides the seasons and the Trophies before they mean anything", () => {
    render(<RecordsTab state={atLeague(2)} />);
    expect(screen.queryByTestId("records-seasons")).toBeNull();
    expect(screen.queryByTestId("records-trophies")).toBeNull();
  });

  it("lists the finished seasons with the best marked, the current one and the Trophies", () => {
    const base = atLeague(HALL_OF_FAME);
    const mastery = treeView(base).nodes.find((n) => n.mastery)!;
    const state = {
      ...base,
      trophies: 3,
      upgrades: { ...base.upgrades, [mastery.id]: 1 },
      season: { number: 3, startedAtMs: 0, records: [{ season: 1, timeMs: 7_200_000 }, { season: 2, timeMs: 3_600_000 }] },
    };
    render(<RecordsTab state={state} />);
    const view = seasonView(state);
    expect(screen.getByTestId("season-current")).toHaveTextContent(`Season ${view.season}`);
    const rows = screen.getByRole("list", { name: "Finished seasons" }).children;
    expect(rows).toHaveLength(view.records.length);
    const best = view.records.findIndex((r) => r.best);
    expect(rows[best]).toHaveAttribute("data-best", "true");
    expect(rows[best]).toHaveTextContent("best");
    const ledger = trophyLedger(state);
    const t = trophyView(state);
    expect(ledger.earned).toBe(t.fromAchievements + t.fromSeasons);
    expect(ledger.spent).toBe(trophiesSpent(state));
    expect(ledger.spent).toBe(t.spent);
    expect(ledger.spent).toBeGreaterThan(0);
    expect(screen.getByTestId("records-trophies")).toHaveTextContent(`Trophies: ${ledger.earned} earned · ${ledger.spent} spent`);
  });
});
