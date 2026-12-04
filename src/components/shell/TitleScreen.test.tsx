import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TITLE_FADE_MS, TitleScreen, type TitleScreenProps } from "./TitleScreen";

function setup(overrides: Partial<TitleScreenProps> = {}) {
  const props: TitleScreenProps = {
    progress: null,
    version: null,
    covered: false,
    reducedMotion: false,
    onContinue: vi.fn(),
    onSettings: vi.fn(),
    onCredits: vi.fn(),
    onNewGame: vi.fn(),
    onQuit: null,
    ...overrides,
  };
  const view = render(<TitleScreen {...props} />);
  return { props, ...view };
}

const PROGRESS = { elo: 742, title: "Club Rookie", playedMs: (72 * 60 + 5) * 1000 };

afterEach(() => vi.useRealTimers());

describe("TitleScreen", () => {
  it("offers Start for a fresh save, without summary, New game or Quit", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Idle Gambit" })).toBeInTheDocument();
    expect(screen.getByText("Learn chess. Teach it. Become Club Champion.")).toBeInTheDocument();
    const start = screen.getByRole("button", { name: "Start" });
    expect(start).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Continue" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New game" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quit" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("title-summary")).not.toBeInTheDocument();
    expect(screen.queryByText(/^v\d/)).not.toBeInTheDocument();
  });

  it("offers Continue with the summary line for a save with progress", () => {
    setup({ progress: PROGRESS });
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
    expect(screen.getByTestId("title-summary")).toHaveTextContent("Elo 742 · Club Rookie · 1h 12m played");
    expect(screen.getByRole("button", { name: "New game" })).toBeInTheDocument();
  });

  it("shows Quit and the version only with the desktop bridge", () => {
    const onQuit = vi.fn();
    setup({ onQuit, version: "1.2.3" });
    expect(screen.getByText("v1.2.3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quit" }));
    expect(onQuit).toHaveBeenCalledTimes(1);
  });

  it("moves focus through the menu with the arrow keys and wraps", () => {
    setup({ progress: PROGRESS, onQuit: vi.fn() });
    const names = ["Continue", "Settings", "Credits", "New game", "Quit"];
    for (const name of names.slice(1)) {
      fireEvent.keyDown(window, { key: "ArrowDown" });
      expect(screen.getByRole("button", { name })).toHaveFocus();
    }
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(screen.getByRole("button", { name: "Quit" })).toHaveFocus();
  });

  it("ignores the arrow keys while a modal covers it and refocuses the menu afterwards", () => {
    const { props, rerender } = setup();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("button", { name: "Settings" })).toHaveFocus();
    rerender(<TitleScreen {...props} covered />);
    screen.getByRole("button", { name: "Settings" }).blur();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(document.body).toHaveFocus();
    rerender(<TitleScreen {...props} covered={false} />);
    expect(screen.getByRole("button", { name: "Settings" })).toHaveFocus();
  });

  it("opens settings and credits", () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Credits" }));
    expect(props.onSettings).toHaveBeenCalledTimes(1);
    expect(props.onCredits).toHaveBeenCalledTimes(1);
  });

  it("asks for confirmation before starting a new game", () => {
    const { props } = setup({ progress: PROGRESS });
    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    const dialog = screen.getByRole("dialog", { name: "Start a new game?" });
    expect(dialog).toHaveTextContent("erases everything");
    expect(props.onNewGame).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(props.onNewGame).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "New game" }));
    fireEvent.click(screen.getByRole("button", { name: "Erase and start over" }));
    expect(props.onNewGame).toHaveBeenCalledTimes(1);
    expect(props.onContinue).not.toHaveBeenCalled();
  });

  it("fades out before continuing, once", () => {
    vi.useFakeTimers();
    const { props } = setup({ progress: PROGRESS });
    const button = screen.getByRole("button", { name: "Continue" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(props.onContinue).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Title screen" })).toHaveClass("opacity-0");
    act(() => {
      vi.advanceTimersByTime(TITLE_FADE_MS);
    });
    expect(props.onContinue).toHaveBeenCalledTimes(1);
  });

  it("continues at once with reduced motion", () => {
    const { props } = setup({ reducedMotion: true });
    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(props.onContinue).toHaveBeenCalledTimes(1);
  });

  it("offers How to play when Game passes it", () => {
    const onHowToPlay = vi.fn();
    setup({ onHowToPlay });
    fireEvent.click(screen.getByRole("button", { name: "How to play" }));
    expect(onHowToPlay).toHaveBeenCalledTimes(1);
  });
});
