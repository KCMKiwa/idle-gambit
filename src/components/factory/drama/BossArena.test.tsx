import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { bossView, reduce, type FactoryAction, type FactoryState } from "@/lib/factory";
import { stockOf } from "@/lib/factory/testing";
import { BossArena, CASTLED_LINE } from "./BossArena";
import { BOSS_LINES, FINAL_MOVE_LINE, LOSS_LINE } from "./lines";
import { WIN_AFTERMATH_MS, puzzleSeedOf } from "./shared";
import { finalMoveState, fightState, playMateInOne } from "./testing";

/** Renders the arena; the versus card of a fresh fight is clicked away unless `intro` is set. */
function setup(state: FactoryState, opts: { paused?: boolean; clockAt?: number; intro?: boolean } = {}) {
  const dispatch = vi.fn<(a: FactoryAction) => void>();
  const clock = () => opts.clockAt ?? state.lastSeen;
  const ui = (s: FactoryState, paused = opts.paused ?? false) => (
    <BossArena state={s} dispatch={dispatch} now={s.lastSeen} clock={() => opts.clockAt ?? s.lastSeen} paused={paused} />
  );
  const r = render(ui(state));
  const card = screen.queryByTestId("versus-card");
  if (card && !opts.intro) fireEvent.click(within(card).getByRole("button"));
  return { dispatch, clock, rerender: (s: FactoryState, paused?: boolean) => r.rerender(ui(s, paused)) };
}

const speech = () => screen.getByTestId("boss-speech").textContent ?? "";
const actions = (d: ReturnType<typeof vi.fn>) => d.mock.calls.map((c) => (c[0] as FactoryAction).type);

describe("BossArena", () => {
  it("shows nothing without a fight", () => {
    const s = { ...fightState(0), boss: { fight: null, cooldownUntil: 0 } };
    const { container } = render(<BossArena state={s} dispatch={() => {}} now={0} clock={() => 0} paused={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("a running fight: boss with a taunt, pips, fuse, the cost and the stock, STRIKE by button and Space", () => {
    const s = fightState(0, 12);
    const { dispatch } = setup(s);
    expect(screen.getByRole("dialog", { name: "Boss fight: Pete the Pawn-Pusher" })).toBeInTheDocument();
    expect(BOSS_LINES.pete.start).toContain(speech());
    expect(screen.getByTestId("hit-pips")).toHaveAttribute("aria-valuenow", "5");
    expect(screen.getByTestId("fuse-seconds")).toHaveTextContent("45 s");
    expect(screen.getByTestId("strikes-in-stock")).toHaveTextContent("12");
    expect(screen.getByTestId("strikes-in-stock")).not.toHaveAttribute("data-low");
    expect(screen.getByText("strikes in stock")).toBeInTheDocument();
    const army = screen.getByRole("region", { name: "Your army" });
    expect(within(army).getByRole("img", { name: "Pawns" })).toBeInTheDocument();
    expect(army.querySelector('[data-piece="pawn"]')).toHaveTextContent(/per strike/);
    expect(screen.getByTestId("fight-log")).toHaveTextContent("The fight begins");
    const strike = screen.getByTestId("strike-button");
    expect(strike).toBeEnabled();
    fireEvent.click(strike);
    expect(dispatch).toHaveBeenLastCalledWith({ type: "bossStrike", now: 0 });
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    expect(actions(dispatch)).toEqual(["bossStrike", "bossStrike"]);
  });

  it("a strike in the air: STRIKE is disabled with the reason, the attackers walk in, the landing makes Pete react", () => {
    let s = reduce(fightState(0, 12), { type: "bossStrike", now: 0 });
    s = reduce(s, { type: "tick", now: 600 });
    const { dispatch, rerender } = setup(s);
    expect(screen.getByTestId("strike-button")).toBeDisabled();
    expect(screen.getByTestId("strike-reason")).toHaveTextContent("Strike in the air…");
    expect(screen.getByTestId("arena-board").querySelector("[data-progress]")).toHaveAttribute("data-progress", "50");
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    expect(dispatch).not.toHaveBeenCalled();
    s = reduce(s, { type: "tick", now: 1300 });
    rerender(s);
    expect(BOSS_LINES.pete.hit).toContain(speech());
    expect(screen.getByTestId("hit-pips")).toHaveAttribute("aria-valuenow", "4");
    expect(screen.getByTestId("arena-board").className).toMatch(/ig-dr-shake-/);
    expect(screen.getByTestId("arena-king").className).toMatch(/ig-dr-kingsq-hit/);
    expect(screen.getByTestId("boss-character")).toHaveAttribute("data-motion", "ig-dr-flinch");
    expect(screen.getByTestId("fight-log").firstChild).toHaveTextContent("Strike landed");
  });

  it("short stock: STRIKE is disabled and the short piece is marked", () => {
    const s = { ...fightState(0, 1), stock: stockOf({ pawn: 10 }) };
    setup(s);
    expect(screen.getByTestId("strike-button")).toBeDisabled();
    expect(screen.getByTestId("strike-reason")).toHaveTextContent("Not enough pieces for a strike.");
    const pawns = document.querySelector('[data-piece="pawn"][data-short]');
    expect(pawns).not.toBeNull();
    expect(pawns).toHaveTextContent("not enough");
    expect(screen.getByTestId("strikes-in-stock")).toHaveAttribute("data-low", "true");
  });

  it("CHECK!: the alarm, BLOCK by button and B, then Parried!", () => {
    let s = fightState(0, 12, [500]);
    const { dispatch, rerender } = setup(s, { clockAt: 600 });
    expect(screen.queryByTestId("check-alarm")).toBeNull();
    s = reduce(s, { type: "tick", now: 600 });
    rerender(s);
    expect(screen.getByTestId("check-alarm")).toBeInTheDocument();
    expect(BOSS_LINES.pete.check).toContain(speech());
    expect(screen.getByTestId("strike-reason")).toHaveTextContent("Block the check first!");
    // BLOCK takes STRIKE's place, with its own countdown bar.
    expect(screen.queryByTestId("strike-button")).toBeNull();
    expect(screen.getByTestId("block-button").closest(".ig-dr-action")).not.toBeNull();
    expect(screen.getByTestId("block-button").querySelector(".ig-dr-btnbar-fill")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("block-button"));
    expect(dispatch).toHaveBeenLastCalledWith({ type: "bossBlock", now: 600 });
    fireEvent.keyDown(window, { key: "b" });
    expect(actions(dispatch)).toEqual(["bossBlock", "bossBlock"]);
    s = reduce(s, { type: "bossBlock", now: 600 });
    rerender(s);
    expect(screen.queryByTestId("check-alarm")).toBeNull();
    expect(screen.getByTestId("parried")).toHaveTextContent("Parried!");
    expect(BOSS_LINES.pete.blocked).toContain(speech());
    expect(screen.getByTestId("strike-button")).toBeInTheDocument();
    expect(screen.getByTestId("fight-log").firstChild).toHaveTextContent("Check parried");
  });

  it("Castling blocks a CHECK!: its own log line and a shield on the action spot", () => {
    let s = fightState(0, 12, [1000]);
    s = { ...s, boss: { ...s.boss, fight: { ...s.boss.fight!, castles: 1 } } };
    const { rerender } = setup(s);
    expect(screen.queryByTestId("castled")).toBeNull();
    s = reduce(s, { type: "tick", now: 1100 });
    expect(s.flashes.some((f) => f.kind === "castled")).toBe(true);
    rerender(s);
    expect(screen.getByTestId("castled")).toHaveTextContent("Castled!");
    expect(screen.getByTestId("castled").closest(".ig-dr-action")).not.toBeNull();
    expect(screen.getByTestId("fight-log").firstChild).toHaveTextContent(CASTLED_LINE);
    expect(screen.queryByTestId("block-button")).toBeNull();
  });

  it("a missed check: the fuse loses 5 s, a pip comes back, the boss gloats", () => {
    let s = reduce(fightState(0, 12), { type: "bossStrike", now: 0 });
    s = reduce(s, { type: "tick", now: 1300 });
    s = { ...s, boss: { ...s.boss, fight: { ...s.boss.fight!, checks: [2000] } } };
    s = reduce(s, { type: "tick", now: 2100 });
    const { rerender } = setup(s);
    expect(screen.getByTestId("hit-pips")).toHaveAttribute("aria-valuenow", "4");
    s = reduce(s, { type: "tick", now: 4600 });
    rerender(s);
    expect(screen.getByTestId("fuse-loss")).toHaveTextContent("−5 s");
    expect(screen.getByTestId("hit-pips")).toHaveAttribute("aria-valuenow", "5");
    expect(BOSS_LINES.pete.missed).toContain(speech());
    expect(screen.getByTestId("fuse-seconds")).toHaveTextContent(`${Math.ceil(bossView(s)!.fuseLeftMs / 1000)} s`);
    expect(screen.getByTestId("boss-arena").className).toMatch(/ig-dr-quake-/);
    expect(screen.getByTestId("fuse-lost")).toBeInTheDocument();
    expect(screen.getByTestId("boss-character")).toHaveAttribute("data-motion", "ig-dr-cocky");
    expect(screen.getByTestId("fight-log").firstChild).toHaveTextContent("Check missed: −5 s");
    expect(screen.getByTestId("fight-log").children).toHaveLength(2);
  });

  it("the versus card opens the fight for a second; a key or a click skips it", () => {
    const s = fightState(0, 12);
    const { dispatch, rerender } = setup(s, { intro: true });
    const card = screen.getByTestId("versus-card");
    expect(card).toHaveTextContent("YOU");
    expect(card).toHaveTextContent("vs");
    expect(card).toHaveTextContent("PETE THE PAWN-PUSHER");
    expect(card).toHaveTextContent("5 hits");
    expect(card).toHaveTextContent("45 s fuse");
    // A key only skips the card.
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    expect(screen.queryByTestId("versus-card")).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    expect(actions(dispatch)).toEqual(["bossStrike"]);

    // A new fight shows it again; a click skips it, and it is gone after a second anyway.
    const next = { ...fightState(1, 12) };
    const later = { ...next, boss: { ...next.boss, fight: { ...next.boss.fight!, startedAt: 5000 } }, lastSeen: 5000 };
    rerender(later);
    fireEvent.click(within(screen.getByTestId("versus-card")).getByRole("button"));
    expect(screen.queryByTestId("versus-card")).toBeNull();
    const third = { ...later, boss: { ...later.boss, fight: { ...later.boss.fight!, startedAt: 9000 } }, lastSeen: 9000 };
    rerender(third);
    expect(screen.getByTestId("versus-card")).toBeInTheDocument();
    rerender({ ...third, lastSeen: 10_000 });
    expect(screen.queryByTestId("versus-card")).toBeNull();
  });

  it("the last 10 s tint the arena; one or two hits left make the boss sweat", () => {
    let s = fightState(0, 12);
    s = { ...s, boss: { ...s.boss, fight: { ...s.boss.fight!, hitsLeft: 2 } } };
    const { rerender } = setup(s);
    expect(screen.getByTestId("boss-sweat")).toBeInTheDocument();
    expect(screen.getByTestId("boss-arena").className).not.toMatch(/ig-dr-urgent/);
    rerender({ ...s, lastSeen: 36_000 });
    expect(screen.getByTestId("boss-arena").className).toMatch(/ig-dr-urgent/);
  });

  it("leaving needs a confirm step", () => {
    const { dispatch } = setup(fightState(0, 12));
    fireEvent.click(screen.getByRole("button", { name: "Leave the fight" }));
    expect(dispatch).not.toHaveBeenCalled();
    const group = screen.getByRole("group", { name: "Leave the fight?" });
    fireEvent.click(within(group).getByRole("button", { name: "Stay" }));
    expect(screen.queryByRole("group")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Leave the fight" }));
    fireEvent.click(within(screen.getByRole("group")).getByRole("button", { name: "Leave" }));
    expect(dispatch).toHaveBeenLastCalledWith({ type: "bossLeave", now: 0 });
  });

  it("paused: a veil, no keys, no buttons", () => {
    const s = reduce(fightState(0, 12, [500]), { type: "tick", now: 600 });
    const { dispatch } = setup(s, { paused: true });
    expect(screen.getByTestId("arena-paused")).toHaveTextContent("Paused");
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    fireEvent.click(screen.getByTestId("block-button"));
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.queryByTestId("check-alarm")).toBeNull();
  });

  it("the win: the king topples, the boss's losing line, then the arena closes", () => {
    let s = fightState(0, 12);
    s = { ...s, boss: { ...s.boss, fight: { ...s.boss.fight!, hitsLeft: 1 } } };
    s = reduce(s, { type: "bossStrike", now: 0 });
    s = reduce(s, { type: "tick", now: 600 });
    const { rerender } = setup(s);
    s = reduce(s, { type: "tick", now: 1300 });
    expect(s.boss.fight).toBeNull();
    expect(s.ceremonies[0]).toMatchObject({ kind: "leagueUp", league: 1 });
    rerender(s);
    expect(screen.getByTestId("boss-arena")).toHaveAttribute("data-phase", "won");
    expect(screen.getByTestId("arena-won")).toHaveTextContent("Beaten!");
    expect(screen.getByTestId("arena-won").closest(".ig-dr-centre")).not.toBeNull();
    expect(screen.queryByTestId("strike-button")).toBeNull();
    expect(screen.getByTestId("fight-log").firstChild).toHaveTextContent("Checkmate!");
    expect(BOSS_LINES.pete.defeat).toContain(speech());
    expect(screen.getByTestId("mini-mate")).toBeInTheDocument();
    rerender({ ...s, lastSeen: 1300 + WIN_AFTERMATH_MS });
    expect(screen.queryByTestId("boss-arena")).toBeNull();
  });

  it("the loss: the boss laughs, 'Come back with a bigger army.', Back to the hall", () => {
    let s = fightState(0, 12);
    const { rerender } = setup(s);
    s = reduce(s, { type: "tick", now: 45_100 });
    expect(s.boss.fight).toBeNull();
    rerender(s);
    expect(screen.getByTestId("arena-lost")).toHaveTextContent(LOSS_LINE);
    expect(screen.getByTestId("arena-lost").closest(".ig-dr-centre")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Leave the fight" })).toBeNull();
    expect(speech()).toMatch(/^Ha ha ha! /);
    expect(BOSS_LINES.pete.victory.some((l) => speech().endsWith(l))).toBe(true);
    rerender({ ...s, lastSeen: 200_000 });
    fireEvent.click(screen.getByRole("button", { name: "Back to the hall" }));
    expect(screen.queryByTestId("boss-arena")).toBeNull();
  });

  it("the Champion's final move: the real board, the fuse stopped; a wrong move then the right one", () => {
    let s = finalMoveState();
    const f = s.boss.fight!;
    expect(f.phase).toBe("finalMove");
    const { dispatch, rerender } = setup(s, { clockAt: 2000 });
    expect(screen.getByTestId("final-move")).toHaveTextContent(FINAL_MOVE_LINE);
    expect(screen.getByText("White to move: mate in one")).toBeInTheDocument();
    expect(screen.getByText("fuse stopped")).toBeInTheDocument();
    expect(screen.getByTestId("final-calm")).toHaveTextContent("The fuse has stopped.Take your time.");
    expect(screen.queryByTestId("strike-button")).toBeNull();
    const seed1 = puzzleSeedOf(f.puzzleSeed, f.strikes);
    expect(screen.getByTestId("mate-in-one")).toHaveAttribute("data-seed", String(seed1));
    // Space and B do nothing here.
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    expect(dispatch).not.toHaveBeenCalled();

    playMateInOne(seed1, false);
    expect(dispatch).toHaveBeenLastCalledWith({ type: "finalMove", correct: false, now: 2000 });
    s = reduce(s, { type: "finalMove", correct: false, now: 2000 });
    rerender(s);
    expect(screen.queryByTestId("final-move")).toBeNull();
    expect(screen.getByTestId("hit-pips")).toHaveAttribute("aria-valuenow", "3");
    expect(BOSS_LINES.champion.finalWrong).toContain(speech());

    // Two more strikes bring the final move back, with a new puzzle.
    for (const t of [2000, 3300]) {
      s = reduce(s, { type: "bossStrike", now: t });
      s = reduce(s, { type: "tick", now: t + 1250 });
    }
    expect(s.boss.fight!.phase).toBe("finalMove");
    rerender(s);
    const seed2 = puzzleSeedOf(s.boss.fight!.puzzleSeed, s.boss.fight!.strikes);
    expect(seed2).not.toBe(seed1);
    expect(screen.getByTestId("mate-in-one")).toHaveAttribute("data-seed", String(seed2));
    playMateInOne(seed2, true);
    expect(dispatch).toHaveBeenLastCalledWith({ type: "finalMove", correct: true, now: 2000 });
    s = reduce(s, { type: "finalMove", correct: true, now: s.lastSeen });
    expect(s.ceremonies.map((c) => c.kind)).toContain("million");
    rerender(s);
    expect(screen.getByTestId("final-move-played")).toHaveTextContent("CHECKMATE!");
    expect(screen.getByTestId("final-move-played")).toContainElement(screen.getByTestId("arena-won"));
    expect(BOSS_LINES.champion.defeat).toContain(speech());
  });

  it("keys are ignored once the arena is gone", () => {
    const s = fightState(0, 12);
    const { dispatch, rerender } = setup(s);
    rerender({ ...s, boss: { fight: null, cooldownUntil: 0 }, lastSeen: 999_999 });
    act(() => {
      fireEvent.keyDown(window, { key: " ", code: "Space" });
    });
    expect(dispatch).not.toHaveBeenCalled();
  });
});
