import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FELT_LOOP_MS, StageFelt } from "./StageFelt";

describe("StageFelt", () => {
  it("three blobs, the scanlines and the vignette, hidden from screen readers", () => {
    render(<StageFelt />);
    const felt = screen.getByTestId("stage-felt");
    expect(felt).toHaveAttribute("aria-hidden", "true");
    expect(felt.querySelectorAll(".ig-st-blob")).toHaveLength(3);
    expect(felt.querySelector(".ig-st-scan")).not.toBeNull();
    expect(felt.querySelector(".ig-st-vignette")).not.toBeNull();
    expect(felt).toHaveAttribute("data-speed", "1");
    expect(FELT_LOOP_MS).toBe(50_000);
  });

  it("changes the speed of the running loops without restarting them; bad speeds fall back to 1", () => {
    const anim = { playbackRate: 1, updatePlaybackRate: vi.fn(function (this: { playbackRate: number }, r: number) { this.playbackRate = r; }) };
    const had = Object.getOwnPropertyDescriptor(Element.prototype, "getAnimations");
    Object.defineProperty(Element.prototype, "getAnimations", { value: () => [anim], configurable: true, writable: true });
    const { rerender } = render(<StageFelt speed={1} />);
    expect(anim.updatePlaybackRate).not.toHaveBeenCalled();
    rerender(<StageFelt speed={2} />);
    expect(anim.updatePlaybackRate).toHaveBeenCalledWith(2);
    rerender(<StageFelt speed={Number.NaN} />);
    expect(screen.getByTestId("stage-felt")).toHaveAttribute("data-speed", "1");
    expect(anim.updatePlaybackRate).toHaveBeenLastCalledWith(1);
    if (had) Object.defineProperty(Element.prototype, "getAnimations", had);
    else delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
  });
});
