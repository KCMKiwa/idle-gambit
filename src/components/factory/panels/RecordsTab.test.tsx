import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { atLeague } from "@/lib/factory/testing";
import { RecordsTab } from "./RecordsTab";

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
    expect(screen.getByRole("heading", { name: /^Achievements 0 \/ \d+/ })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Achievements" }).children.length).toBeGreaterThan(10);
  });
});
