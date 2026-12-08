import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { boardView, squareOf, tempoView, type FactoryState } from "@/lib/factory";
import { atLeague, makeState, withBlack, withLevels } from "@/lib/factory/testing";
import { BoardArena, boardCaption } from "./BoardArena";
import { BoardFxStore } from "./boardFx";

const sq = squareOf;

function arena(state: FactoryState, patch: { hint?: string | null; paused?: boolean } = {}) {
  const onHit = vi.fn();
  const store = new BoardFxStore();
  const view = render(
    <BoardArena view={boardView(state)} tempo={tempoView(state)} store={store} paused={patch.paused ?? false} onHit={onHit} hint={patch.hint ?? null} />,
  );
  return { onHit, store, view };
}

/** A press on a square of the hit layer (jsdom: the layer is 576 px from 0, 0). */
function press(square: number) {
  const layer = screen.getByTestId("board-hit");
  const at = { clientX: (square % 8) * 72 + 36, clientY: (7 - Math.floor(square / 8)) * 72 + 36, button: 0, buttons: 1, pointerId: 1 };
  fireEvent.pointerDown(layer, at);
  fireEvent.pointerUp(layer, { ...at, buttons: 0 });
}

describe("BoardArena", () => {
  it("renders a prepared position: black pieces on their squares, the white army, the lines above and below", () => {
    const s = withBlack(withLevels(makeState(), { "recruit-pawn": 2 }), [
      ["king", sq("e8")],
      ["pawn", sq("d7")],
      ["pawn", sq("f7")],
    ]);
    arena(s, { hint: "New: the Opening Tree. Press T." });
    const pieces = screen.getAllByTestId("arena-piece");
    const black = pieces.filter((p) => p.getAttribute("data-color") === "black");
    expect(black.map((p) => Number(p.getAttribute("data-square"))).sort((a, b) => a - b)).toEqual([sq("d7"), sq("f7"), sq("e8")].sort((a, b) => a - b));
    expect(pieces.filter((p) => p.getAttribute("data-color") === "white")).toHaveLength(2);
    expect(screen.getByTestId("board-game")).toHaveTextContent(/^Game \d/);
    expect(screen.getByTestId("board-power")).toHaveTextContent(/^Hand .* · Army .*\/s$/);
    expect(screen.getByTestId("board-hint")).toHaveTextContent("Press T");
    expect(screen.getByTestId("board-column")).toHaveAttribute("data-phase", "play");
  });

  it("a press on a square calls back with that square (a hit)", () => {
    const s = withBlack(makeState(), [
      ["king", sq("e8")],
      ["pawn", sq("d7")],
    ]);
    const { onHit } = arena(s);
    press(sq("d7"));
    press(sq("a1"));
    expect(onHit.mock.calls).toEqual([[sq("d7")], [sq("a1")]]);
  });

  it("paused: no hits", () => {
    const { onHit } = arena(withBlack(makeState(), [["king", sq("e8")]]), { paused: true });
    press(sq("e8"));
    expect(onHit).not.toHaveBeenCalled();
  });

  it("the caption stays short: compact game numbers, Simul, Boss fight", () => {
    expect(boardCaption({ phase: "play", gameNo: 1_136 })).toBe("Game 1,136");
    expect(boardCaption({ phase: "play", gameNo: 1_136_500 })).toBe("Game 1.13M");
    expect(boardCaption({ phase: "boss", gameNo: 9 })).toBe("Boss fight");
    expect(boardCaption({ phase: "bossLost", gameNo: 9 })).toBe("Boss fight");
    const late = atLeague(5);
    arena({ ...late, game: { ...late.game, gameNo: 52_345 } });
    expect(screen.getByTestId("board-game").textContent).toMatch(/^Game 52\.3K/);
  });

  it("shows the effects of the store: a damage number and the CHECKMATE! stamp", () => {
    const s = withBlack(makeState(), [
      ["king", sq("e8")],
      ["pawn", sq("d7")],
    ]);
    const { store } = arena(s);
    const flash = { id: 1, kind: "hit", square: sq("d7"), damage: 7, brilliant: false, blocked: false, by: "hand", trick: null, twice: false } as const;
    const mate = { id: 2, kind: "checkmate", mates: 3, gold: 10, immortal: false, by: "hand", boss: false } as const;
    const black = s.game.black;
    act(() => {
      store.ingest([flash, mate], { now: 0, black, tempo: 0 });
    });
    expect(screen.getByTestId("damage-pop")).toHaveTextContent("7");
    expect(screen.getByTestId("mate-stamp")).toBeInTheDocument();
    expect(screen.getByTestId("mate-gain")).toHaveTextContent("+3");
  });
});

