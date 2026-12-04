import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeState, setChapters, skipTutorial } from "@/components/testing";
import { chapterStatus, type GameAction, type GameState } from "@/lib/game";
import { CHAPTERS } from "@/lib/school";
import { MasterClass } from "./MasterClass";

const fx = vi.hoisted(() => ({
  burst: vi.fn(),
  shatter: vi.fn(),
  coins: vi.fn(),
  floatText: vi.fn(),
  stamp: vi.fn(),
  clearStamps: vi.fn(),
  banner: vi.fn(),
  shake: vi.fn(),
  flash: vi.fn(),
}));
vi.mock("@/components/fx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/fx")>()),
  useFx: () => fx,
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

function stateAt(title: number, edit: (s: GameState) => void = () => {}): GameState {
  return makeState((s) => {
    skipTutorial(s);
    s.bestTitle = title;
    edit(s);
  });
}

function setup(state: GameState, paused = false) {
  const dispatch = vi.fn<(a: GameAction) => void>();
  const utils = render(<MasterClass state={state} dispatch={dispatch} paused={paused} seed={11} />);
  return { ...utils, dispatch };
}

describe("MasterClass chapter list", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the eight chapters with stars, progress to the next star and locks", () => {
    const state = stateAt(4, (s) => {
      s.chapters.safety.progress = 7;
      s.chapters.mates.progress = 30;
    });
    setup(state);
    for (const id of ["safety", "tactics", "mates", "principles", "italian", "e4e5", "qgd", "endgames"] as const) {
      expect(screen.getByTestId(`chapter-${id}`)).toBeInTheDocument();
    }

    const safety = screen.getByTestId("chapter-safety");
    expect(within(safety).getByText(CHAPTERS.safety.name)).toBeInTheDocument();
    expect(within(safety).getByRole("img", { name: "1 of 3 stars" })).toBeInTheDocument();
    expect(within(safety).getByTestId("chapter-progress").textContent).toBe("7 / 15");
    expect(within(safety).getByText("Drills")).toBeInTheDocument();

    const mates = screen.getByTestId("chapter-mates");
    expect(within(mates).getByRole("img", { name: "3 of 3 stars" })).toBeInTheDocument();
    expect(within(mates).getByTestId("chapter-progress").textContent).toBe("3 stars");

    const tactics = screen.getByTestId("chapter-tactics");
    expect(within(tactics).getByTestId("chapter-progress").textContent).toBe("0 / 5");
    expect(within(tactics).queryByTestId("chapter-lock")).toBeNull();

    // Title 5 chapters are locked with their requirement.
    const italian = screen.getByTestId("chapter-italian");
    const requirement = chapterStatus(state, "italian").requirement;
    expect(requirement).not.toBe("");
    expect(italian).toHaveAttribute("aria-disabled", "true");
    expect(within(italian).getByTestId("chapter-lock").textContent).toContain(requirement);
    expect(within(italian).getByText("Opening lines · you play White")).toBeInTheDocument();
    expect(within(screen.getByTestId("chapter-e4e5")).getByText("Opening lines · you play Black")).toBeInTheDocument();
    expect(within(screen.getByTestId("chapter-endgames")).getByText("Endgames")).toBeInTheDocument();
  });

  it("cards fill their grid cell (a row's cards share one height) and end with the kind line", () => {
    setup(stateAt(4));
    for (const id of ["safety", "italian", "endgames"] as const) {
      const cell = screen.getByTestId(`chapter-cell-${id}`);
      const card = screen.getByTestId(`chapter-${id}`);
      // The cell is a flex box the card stretches across; the text column stretches down the card.
      expect(cell).toHaveClass("flex");
      expect(card.parentElement).toBe(cell);
      expect(card).toHaveClass("self-stretch");
      const kind = within(card).getByTestId("chapter-kind");
      const column = kind.parentElement as HTMLElement;
      expect(column).toHaveClass("self-stretch");
      expect(column.lastElementChild).toBe(kind);
      expect(kind).toHaveClass("mt-auto");
    }
  });

  it("a locked chapter does not open", () => {
    setup(stateAt(4));
    fireEvent.click(screen.getByTestId("chapter-endgames"));
    expect(screen.queryByTestId("chapter-view")).toBeNull();
  });

  it("opens a chapter on its lesson card, Start shows the trainer, Rules reopens the card, Esc goes back", () => {
    setup(stateAt(5));
    fireEvent.click(screen.getByTestId("chapter-tactics"));
    expect(screen.getByTestId("chapter-view")).toBeInTheDocument();
    const card = screen.getByTestId("chapter-intro");
    for (const rule of CHAPTERS.tactics.rules) expect(within(card).getByText(rule)).toBeInTheDocument();
    expect(within(card).getByText(CHAPTERS.tactics.tip)).toBeInTheDocument();
    expect(within(card).getAllByTestId("highlight")).toHaveLength(CHAPTERS.tactics.demo.highlights.length);
    expect(screen.queryByTestId("trainer")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.queryByTestId("chapter-intro")).toBeNull();
    expect(screen.getByTestId("prompt")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Rules" }));
    expect(screen.getByTestId("chapter-intro")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to training" }));
    expect(screen.queryByTestId("chapter-intro")).toBeNull();

    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(esc);
    });
    expect(esc.defaultPrevented).toBe(true);
    expect(screen.queryByTestId("chapter-view")).toBeNull();
    expect(screen.getByTestId("chapter-tactics")).toBeInTheDocument();
  });

  it("a chapter with progress seen before opens straight on the trainer; with progress 0 it shows the card again", () => {
    setup(
      stateAt(5, (s) => {
        setChapters(s, 0);
        s.chapters.safety.progress = 3;
      }),
    );
    fireEvent.click(screen.getByTestId("chapter-safety"));
    expect(screen.getByTestId("chapter-intro")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to the chapters" }));

    fireEvent.click(screen.getByTestId("chapter-safety"));
    expect(screen.queryByTestId("chapter-intro")).toBeNull();
    expect(screen.getByTestId("chapter-view-progress").textContent).toBe("3 / 5");
    fireEvent.click(screen.getByRole("button", { name: "Back to the chapters" }));

    // Tactics: seen now, but still no progress, so the card comes again.
    fireEvent.click(screen.getByTestId("chapter-tactics"));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to the chapters" }));
    fireEvent.click(screen.getByTestId("chapter-tactics"));
    expect(screen.getByTestId("chapter-intro")).toBeInTheDocument();
  });

  it("Esc does nothing while paused, and on the list it is left to the game", () => {
    const { rerender, dispatch } = setup(stateAt(5, (s) => setChapters(s, 1)));
    fireEvent.click(screen.getByTestId("chapter-safety"));
    rerender(<MasterClass state={stateAt(5, (s) => setChapters(s, 1))} dispatch={dispatch} paused={true} seed={11} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByTestId("chapter-view")).toBeInTheDocument();

    rerender(<MasterClass state={stateAt(5, (s) => setChapters(s, 1))} dispatch={dispatch} paused={false} seed={11} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("chapter-view")).toBeNull();
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(esc);
    });
    expect(esc.defaultPrevented).toBe(false);
  });

  it("the line chapters for Black show the board with Black at the bottom", () => {
    setup(stateAt(5, (s) => setChapters(s, 1)));
    fireEvent.click(screen.getByTestId("chapter-e4e5"));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    const field = document.querySelector("[data-testid='trainer'] [data-board-field]");
    expect(field).toHaveAttribute("data-orientation", "black");
  });
});
