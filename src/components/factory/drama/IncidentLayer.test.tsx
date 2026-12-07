import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BRILLIANCY_PUZZLE_MS, GOLDEN_KNIGHT_MS, ZUGZWANG_MS, incidentView, reduce, type FactoryAction, type FactoryState, type Incident } from "@/lib/factory";
import { atLeague } from "@/lib/factory/testing";
import { IncidentLayer } from "./IncidentLayer";
import { BOSS_LINES } from "./lines";
import { BRILLIANCY_FAILED_MS, FREED_LINE_MS, ZUGZWANG_INTRO_MS } from "./shared";
import { fightState, playMateInOne } from "./testing";

function withIncident(active: Incident | null, lastSeen = 1000): FactoryState {
  return atLeague(3, { mates: 1500, lastSeen, incidents: { nextAt: 10_000_000, blitzUntil: 0, active } });
}

function setup(state: FactoryState, paused = false) {
  const dispatch = vi.fn<(a: FactoryAction) => void>();
  const ui = (s: FactoryState, p = paused) => <IncidentLayer state={s} dispatch={dispatch} now={s.lastSeen} clock={() => s.lastSeen} paused={p} />;
  const r = render(ui(state));
  return { dispatch, rerender: (s: FactoryState, p?: boolean) => r.rerender(ui(s, p)) };
}

const knight: Incident = { kind: "goldenKnight", startedAt: 1000, endsAt: 1000 + GOLDEN_KNIGHT_MS };
const offered: Incident = { kind: "brilliancy", board: 0, phase: "offered", startedAt: 1000, endsAt: 21_000, puzzleSeed: 77 };
const open: Incident = { kind: "brilliancy", board: 0, phase: "open", startedAt: 1000, endsAt: 1000 + BRILLIANCY_PUZZLE_MS, puzzleSeed: 77 };
const zug: Incident = { kind: "zugzwang", piece: "knight", boss: "rosa", startedAt: 1000, endsAt: 1000 + ZUGZWANG_MS, clicksLeft: 5 };

describe("IncidentLayer: Golden Knight", () => {
  it("hops across the hall; a click catches it", () => {
    const { dispatch, rerender } = setup(withIncident(knight, 1000));
    const btn = screen.getByTestId("golden-knight");
    expect(btn).toHaveAccessibleName("Golden Knight: click for Blitz ×5");
    expect(btn).toHaveAttribute("data-hop", "0");
    rerender(withIncident(knight, 7000));
    expect(Number(screen.getByTestId("golden-knight").getAttribute("data-hop"))).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId("golden-knight"));
    expect(dispatch).toHaveBeenCalledWith({ type: "goldenKnightCatch", now: 7000 });
    const field = screen.getByTestId("golden-field");
    expect(field.style.left).toBe("400px");
    expect(field.style.width).toBe("540px");
  });

  it("is hidden while paused or during a boss fight", () => {
    const { rerender } = setup(withIncident(knight), true);
    expect(screen.queryByTestId("golden-knight")).toBeNull();
    const f = fightState(3);
    rerender({ ...f, incidents: { ...f.incidents, active: knight } }, false);
    expect(screen.queryByTestId("golden-knight")).toBeNull();
  });
});

describe("IncidentLayer: Brilliancy", () => {
  it("nothing while only offered (the board shows !!)", () => {
    setup(withIncident(offered));
    expect(screen.queryByTestId("brilliancy-modal")).toBeNull();
  });

  it("open: the real board, the prompt, the fuse and the reward before solving; the right move solves it", () => {
    const s = withIncident(open, 6000);
    const v = incidentView(s);
    if (v?.kind !== "brilliancy") throw new Error("no view");
    const { dispatch, rerender } = setup(s);
    expect(screen.getByRole("dialog", { name: "Brilliancy!" })).toBeInTheDocument();
    expect(screen.getByText("White to move: mate in one")).toBeInTheDocument();
    expect(screen.getByTestId("brilliancy-reward")).toHaveTextContent(`+${v.rewardMates} checkmates`);
    expect(screen.getByTestId("brilliancy-seconds")).toHaveTextContent("25 s");
    expect(screen.getByRole("progressbar", { name: "Puzzle time" })).toHaveAttribute("aria-valuenow", String(Math.round((25 / 30) * 100)));
    playMateInOne(77, true);
    expect(dispatch).toHaveBeenCalledWith({ type: "brilliancyResult", solved: true, now: 6000 });
    rerender(reduce(s, { type: "brilliancyResult", solved: true, now: 6000 }));
    expect(screen.getByTestId("brilliancy-solved")).toHaveTextContent(`Solved! +${v.rewardMates} checkmates`);
  });

  it("a wrong move fails it calmly", () => {
    const s = withIncident(open, 6000);
    const { dispatch, rerender } = setup(s);
    playMateInOne(77, false);
    expect(dispatch).toHaveBeenCalledWith({ type: "brilliancyResult", solved: false, now: 6000 });
    const after = reduce(s, { type: "brilliancyResult", solved: false, now: 6000 });
    rerender(after);
    expect(screen.getByTestId("brilliancy-failed")).toHaveTextContent("Not this time.");
    rerender({ ...after, lastSeen: 6000 + BRILLIANCY_FAILED_MS });
    expect(screen.queryByTestId("brilliancy-modal")).toBeNull();
  });

  it("closing counts as not solved", () => {
    const { dispatch } = setup(withIncident(open, 6000));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "brilliancyResult", solved: false, now: 6000 });
  });

  it("time out: the puzzle closes by itself with the calm line, nothing dispatched", () => {
    const s = withIncident(open, 30_000);
    const { dispatch, rerender } = setup(s);
    const after = reduce(s, { type: "tick", now: 31_000 });
    expect(after.incidents.active).toBeNull();
    rerender(after);
    expect(screen.getByTestId("brilliancy-failed")).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("brilliancy-modal")).toBeNull();
  });
});

describe("IncidentLayer: Zugzwang", () => {
  it("the boss slides in with his line for 3 s", () => {
    const { rerender } = setup(withIncident(zug, 1000));
    expect(screen.getByTestId("zugzwang-callout")).toHaveTextContent("Your knights are going nowhere.");
    rerender(withIncident(zug, 1000 + ZUGZWANG_INTRO_MS));
    expect(screen.queryByTestId("zugzwang-callout")).toBeNull();
  });

  it("breaking it free early gets a short line; running out does not", () => {
    const s = withIncident(zug, 10_000);
    const { rerender } = setup(s);
    rerender(withIncident(null, 10_000));
    const line = screen.getByTestId("zugzwang-freed").textContent ?? "";
    expect(BOSS_LINES.rosa.freed.some((l) => line.includes(l))).toBe(true);
    rerender(withIncident(null, 10_000 + FREED_LINE_MS));
    expect(screen.queryByTestId("zugzwang-freed")).toBeNull();

    const late = withIncident(zug, 40_000);
    const second = setup(late);
    second.rerender(withIncident(null, 1000 + ZUGZWANG_MS + 100));
    expect(screen.queryAllByTestId("zugzwang-freed")).toHaveLength(0);
  });
});
