import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StageCard } from "./StageCard";

describe("StageCard", () => {
  it("a card with its tab as a heading, its tone and the aside on the tab row", () => {
    render(
      <StageCard tab="Gold" tone="gold" aside={<span>+39 /s</span>} testId="gold-card" data={{ "data-extra": "x" }}>
        <p>body</p>
      </StageCard>,
    );
    const card = screen.getByTestId("gold-card");
    expect(card).toHaveClass("ig-st-card");
    expect(card).toHaveAttribute("data-tone", "gold");
    expect(card).toHaveAttribute("data-extra", "x");
    expect(card).toHaveAccessibleName("Gold");
    const tab = screen.getByRole("heading", { name: "Gold" });
    expect(tab).toHaveClass("ig-st-tab");
    expect(tab).toHaveAttribute("data-testid", "gold-card-tab");
    expect(tab.parentElement).toHaveTextContent("+39 /s");
    expect(card).toHaveTextContent("body");
  });

  it("an explicit label names the card", () => {
    render(<StageCard tab="Opponent" tone="red" label="Opponent: Pete" />);
    expect(screen.getByRole("region", { name: "Opponent: Pete" })).toHaveAttribute("data-tone", "red");
  });
});
