import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FactorySidePanel } from "./FactorySidePanel";

describe("FactorySidePanel", () => {
  it("renders two tabs, the active one selected, and the children in the panel", () => {
    render(
      <FactorySidePanel active="records" alerts={{ tree: false }} onChange={() => {}}>
        <p>panel body</p>
      </FactorySidePanel>,
    );
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.trim())).toEqual(["Tree", "Records"]);
    expect(screen.getByRole("tab", { name: /Records/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("panel body");
  });

  it("a click on a tab calls onChange with its id", () => {
    const onChange = vi.fn();
    render(
      <FactorySidePanel active="tree" alerts={{ tree: false }} onChange={onChange}>
        <p />
      </FactorySidePanel>,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Records/ }));
    expect(onChange).toHaveBeenCalledWith("records");
  });

  it("shows the alert dot for affordable tree nodes", () => {
    const { container, rerender } = render(
      <FactorySidePanel active="records" alerts={{ tree: false }} onChange={() => {}}>
        <p />
      </FactorySidePanel>,
    );
    expect(container.querySelectorAll(".ig-pip")).toHaveLength(0);
    rerender(
      <FactorySidePanel active="records" alerts={{ tree: true }} onChange={() => {}}>
        <p />
      </FactorySidePanel>,
    );
    expect(container.querySelectorAll(".ig-pip")).toHaveLength(1);
  });
});
