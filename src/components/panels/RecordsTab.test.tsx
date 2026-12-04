import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS } from "@/lib/game";
import { makeState } from "@/components/testing";
import { RecordsTab } from "./RecordsTab";

describe("RecordsTab", () => {
  it("shows stats, multipliers and achievements", () => {
    const state = makeState((s) => {
      s.stats.manualSolves = 1234;
      s.stats.timePlayedMs = 3_723_000;
      s.titles = 2;
      s.achievements = ["first-solve", "solves-10"];
      s.stats.checkmates = 12_345.7;
      s.stats.gamesPlayed = 9;
      s.stats.gamesWon = 4;
      s.chapters.safety.progress = 15;
    });
    const { container } = render(<RecordsTab state={state} />);
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("1h 2m")).toBeInTheDocument();
    expect(screen.getByText("Titles (2)")).toBeInTheDocument();
    const stat = (label: string) => screen.getByText(label).closest("div");
    expect(stat("Checkmates")).toHaveTextContent("12,345");
    expect(stat("Games played")).toHaveTextContent("9");
    expect(stat("Games won")).toHaveTextContent("4");
    expect(stat("Master Class stars")).toHaveTextContent("2");
    // 12,345 checkmates: the milestones 1, 10, 100, 1,000 and 10,000, +10 % each.
    expect(screen.getByText("Checkmate milestones (5)").closest("div")).toHaveTextContent("×1.5");
    expect(screen.getByText(`2 / ${ACHIEVEMENTS.length} · +1 % production each`)).toBeInTheDocument();
    expect(container.querySelectorAll('[data-earned="true"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-earned="false"]')).toHaveLength(ACHIEVEMENTS.length - 2);
  });
});
