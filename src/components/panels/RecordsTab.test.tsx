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
    });
    const { container } = render(<RecordsTab state={state} />);
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("1h 2m")).toBeInTheDocument();
    expect(screen.getByText("Titles (2)")).toBeInTheDocument();
    expect(screen.getByText(`2 / ${ACHIEVEMENTS.length} · +1 % production each`)).toBeInTheDocument();
    expect(container.querySelectorAll('[data-earned="true"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-earned="false"]')).toHaveLength(ACHIEVEMENTS.length - 2);
  });
});
