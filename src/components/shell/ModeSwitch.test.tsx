import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCK_LINE_MS, ModeSwitch, type ModeSwitchProps } from "./ModeSwitch";

function setup(overrides: Partial<ModeSwitchProps> = {}) {
  const props: ModeSwitchProps = {
    mode: "lessons",
    onChange: vi.fn(),
    locks: { masterClass: "Requires Hobby Player", play: "Win the title Club Player · Reach mastery 1 in Special Moves" },
    alerts: {},
    keysEnabled: true,
    ...overrides,
  };
  const view = render(<ModeSwitch {...props} />);
  return { props, ...view };
}

afterEach(() => vi.useRealTimers());

describe("ModeSwitch", () => {
  it("three parts, the active one pressed; a locked one shows a lock and its line for a few seconds", () => {
    vi.useFakeTimers();
    const { props } = setup();
    const group = screen.getByRole("group", { name: "Centre stage" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Lessons", "Master Class (locked)", "Play (locked)"]);
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(buttons[1]);
    expect(props.onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("mode-lock-line")).toHaveTextContent("Master Class: Requires Hobby Player");
    act(() => vi.advanceTimersByTime(LOCK_LINE_MS - 1));
    expect(screen.getByTestId("mode-lock-line")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByTestId("mode-lock-line")).toBeNull();
    fireEvent.click(buttons[2]);
    expect(screen.getByTestId("mode-lock-line")).toHaveTextContent(
      "Play: Win the title Club Player · Reach mastery 1 in Special Moves",
    );
  });

  it("changes an open mode by click and by F1–F3, with alert dots", () => {
    const { props } = setup({ locks: {}, alerts: { play: true, masterClass: false } });
    expect(screen.getByRole("button", { name: /^Play\s*\(something to do\)$/ }).querySelector(".ig-pip")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Master Class" }));
    expect(props.onChange).toHaveBeenLastCalledWith("masterClass");
    fireEvent.keyDown(window, { key: "F3" });
    expect(props.onChange).toHaveBeenLastCalledWith("play");
    fireEvent.keyDown(window, { key: "F1" });
    expect(props.onChange).toHaveBeenLastCalledWith("lessons");
    expect(props.onChange).toHaveBeenCalledTimes(3);
  });

  it("ignores the keys while disabled, while typing and under a dialog", () => {
    const { props, rerender } = setup({ locks: {}, keysEnabled: false });
    fireEvent.keyDown(window, { key: "F2" });
    rerender(<ModeSwitch {...props} keysEnabled />);
    const input = document.createElement("input");
    document.body.append(input);
    fireEvent.keyDown(input, { key: "F2" });
    const dialog = document.createElement("div");
    dialog.setAttribute("aria-modal", "true");
    document.body.append(dialog);
    fireEvent.keyDown(window, { key: "F2" });
    expect(props.onChange).not.toHaveBeenCalled();
    input.remove();
    dialog.remove();
  });
});
