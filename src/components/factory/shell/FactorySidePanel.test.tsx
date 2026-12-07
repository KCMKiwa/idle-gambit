import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FactorySidePanel } from "./FactorySidePanel";

describe("FactorySidePanel", () => {
  it("renders three tabs, the active one selected, and the children in the panel", () => {
    render(
      <FactorySidePanel active="coaches" alerts={{ upgrades: false, coaches: false }} onChange={() => {}}>
        <p>panel body</p>
      </FactorySidePanel>,
    );
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.trim())).toEqual(["Upgrades", "Coaches", "Records"]);
    expect(screen.getByRole("tab", { name: /Coaches/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("panel body");
  });

  it("a click on a tab calls onChange with its id", () => {
    const onChange = vi.fn();
    render(
      <FactorySidePanel active="upgrades" alerts={{ upgrades: false, coaches: false }} onChange={onChange}>
        <p />
      </FactorySidePanel>,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Records/ }));
    expect(onChange).toHaveBeenCalledWith("records");
  });

  it("shows alert dots for affordable upgrades and coaches", () => {
    const { container, rerender } = render(
      <FactorySidePanel active="records" alerts={{ upgrades: false, coaches: false }} onChange={() => {}}>
        <p />
      </FactorySidePanel>,
    );
    expect(container.querySelectorAll(".ig-pip")).toHaveLength(0);
    rerender(
      <FactorySidePanel active="records" alerts={{ upgrades: true, coaches: true }} onChange={() => {}}>
        <p />
      </FactorySidePanel>,
    );
    expect(container.querySelectorAll(".ig-pip")).toHaveLength(2);
  });
});
