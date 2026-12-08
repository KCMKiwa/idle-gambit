import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HALL_OF_FAME, seasonView } from "@/lib/factory";
import { atLeague } from "@/lib/factory/testing";
import { SeasonDialog } from "./SeasonDialog";

describe("SeasonDialog", () => {
  it("lists what stays and what starts over; confirm and cancel", () => {
    const state = atLeague(HALL_OF_FAME);
    const view = seasonView(state);
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(<SeasonDialog state={state} onConfirm={onConfirm} onClose={onClose} />);
    expect(screen.getByRole("dialog")).toHaveTextContent(`Start season ${view.nextSeason}?`);
    for (const line of view.keeps) expect(screen.getByTestId("season-keeps")).toHaveTextContent(line);
    for (const line of view.resets) expect(screen.getByTestId("season-resets")).toHaveTextContent(line);
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("season-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("cannot confirm before the Hall of Fame", () => {
    render(<SeasonDialog state={atLeague(2)} onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId("season-confirm")).toBeDisabled();
  });
});
