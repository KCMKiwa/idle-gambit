import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Hero } from "./Hero";

describe("Hero", () => {
  it("zeigt Titel und Beschreibung", () => {
    render(<Hero title="Mein Projekt" description="Eine kurze Beschreibung" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Mein Projekt");
    expect(screen.getByText("Eine kurze Beschreibung")).toBeInTheDocument();
  });
});
