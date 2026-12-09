import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const burst = vi.fn();
vi.mock("@/components/fx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/fx")>();
  return { ...actual, useFx: () => ({ ...actual.NOOP_FX, burst }) };
});

import { BuyButton } from "./BuyButton";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Modal } from "./Modal";
import { ProgressBar } from "./ProgressBar";
import { Switch } from "./Switch";
import { lessonPiece } from "./lessonPiece";

describe("ui primitives", () => {
  it("maps button variants and sizes onto the chunky kit", () => {
    render(
      <>
        <Button>Plain</Button>
        <Button variant="primary" size="lg">
          Go
        </Button>
        <Button variant="danger" size="sm" icon aria-label="Bad" />
        <Button variant="light">Resume</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Resume" })).toHaveClass("ig-btn", "ig-st-btn-light");
    expect(screen.getByRole("button", { name: "Plain" })).toHaveClass("ig-btn");
    expect(screen.getByRole("button", { name: "Go" })).toHaveClass("ig-btn", "ig-btn-brass", "ig-btn-lg");
    expect(screen.getByRole("button", { name: "Bad" })).toHaveClass("ig-btn-bad", "ig-btn-sm", "ig-btn-icon");
    expect(screen.getByRole("button", { name: "Plain" })).toHaveAttribute("type", "button");
  });

  it("buy button: price in its name, a burst and the purchase on click, disabled when unaffordable", () => {
    burst.mockClear();
    const onBuy = vi.fn();
    const { rerender } = render(<BuyButton label="Hire 1" cost={1500} affordable onBuy={onBuy} />);
    const button = screen.getByRole("button", { name: "Hire 1 · 1,500" });
    expect(button).toHaveClass("ig-btn-brass");
    fireEvent.click(button);
    expect(onBuy).toHaveBeenCalledTimes(1);
    expect(burst).toHaveBeenCalledWith(button, "coin");
    rerender(<BuyButton label="Buy" cost={3} currency="crown" affordable={false} onBuy={onBuy} />);
    expect(screen.getByRole("button", { name: "Buy · 3" })).toBeDisabled();
  });

  it("clamps the progress bar and reports it", () => {
    render(<ProgressBar value={1.7} label="Mastery" color="var(--info)" />);
    const bar = screen.getByRole("progressbar", { name: "Mastery" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveClass("ig-bar");
    expect(bar.style.getPropertyValue("--bar-color")).toBe("var(--info)");
  });

  it("toggles a switch and labels a chip", () => {
    const onChange = vi.fn();
    render(
      <>
        <Switch label="CRT filter" checked={false} onChange={onChange} />
        <Chip tone="good">Owned</Chip>
      </>,
    );
    fireEvent.click(screen.getByRole("switch", { name: "CRT filter" }));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByText("Owned")).toHaveClass("ig-chip");
  });

  it("modal: named dialog that pops in and closes with Esc or the close button", () => {
    const onClose = vi.fn();
    render(
      <Modal title="Settings" onClose={onClose}>
        Body
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Settings" });
    expect(dialog).toHaveClass("ig-panel", "ig-pop");
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("modal title tones: gold by default, plain cream on request", () => {
    const { rerender } = render(<Modal title="Shop">Body</Modal>);
    expect(screen.getByRole("heading", { name: "Shop" })).toHaveClass("text-brass");
    rerender(<Modal title="Menu" tone="plain">Body</Modal>);
    expect(screen.getByRole("heading", { name: "Menu" })).toHaveClass("text-text");
  });

  it("finds the piece of every lesson icon", () => {
    expect(lessonPiece("pawn")).toBe("p");
    expect(lessonPiece("knight")).toBe("n");
    expect(lessonPiece("mate1")).toBe("q");
  });
});
