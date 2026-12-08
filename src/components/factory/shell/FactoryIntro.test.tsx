import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { INTRO_PANELS } from "@/lib/factory";
import { FactoryIntro } from "./FactoryIntro";

describe("FactoryIntro", () => {
  it("shows the three sentences one by one; Next past the last panel finishes", () => {
    const onDone = vi.fn();
    render(<FactoryIntro panels={INTRO_PANELS} onDone={onDone} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    for (let i = 0; i < INTRO_PANELS.length; i++) {
      expect(screen.getByTestId("factory-intro")).toHaveTextContent(INTRO_PANELS[i]);
      expect(screen.getByTestId("intro-page")).toHaveTextContent(`${i + 1} / ${INTRO_PANELS.length}`);
      expect(onDone).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    }
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("Skip and Esc finish at once", () => {
    const onDone = vi.fn();
    render(<FactoryIntro panels={INTRO_PANELS} onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onDone).toHaveBeenCalledTimes(2);
  });
});
