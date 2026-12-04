import { describe, expect, it } from "vitest";
import { isLegalMove, toFen, uciToMove } from "../chess";
import { OPENINGS, OPENING_IDS, applyPlayerMove, autoReply, expectedMove, isLineDone, isPlayerTurn, lineMoves, linePositions, startLine } from "./openings";
import type { LineRun, OpeningId } from "./types";

const lines = (id: OpeningId) => OPENINGS[id].lines.map((_l, i) => i);

/** Plays a whole line through the trainer helpers, always answering correctly. */
function playThrough(id: OpeningId, index: number): LineRun {
  let run = startLine(id, index);
  let guard = 0;
  while (!isLineDone(run) && guard++ < 100) {
    if (isPlayerTurn(run)) {
      const exp = expectedMove(run)!;
      const r = applyPlayerMove(run, exp.move);
      expect(r.correct).toBe(true);
      expect(r.idea).toBe(exp.idea);
      run = r.run;
    } else {
      expect(expectedMove(run)).toBeNull();
      run = autoReply(run)!.run;
    }
  }
  return run;
}

describe("openings", () => {
  it("has the three openings with the right colours", () => {
    expect(OPENING_IDS).toEqual(["italian", "e4e5", "qgd"]);
    expect(OPENINGS.italian.playerColor).toBe("w");
    expect(OPENINGS.e4e5.playerColor).toBe("b");
    expect(OPENINGS.qgd.playerColor).toBe("b");
    expect(OPENINGS.italian.lines).toHaveLength(2);
    expect(OPENINGS.e4e5.lines).toHaveLength(3);
    expect(OPENINGS.qgd.lines).toHaveLength(2);
  });

  it("every move of every line is legal (replayed with the move generator)", () => {
    for (const id of OPENING_IDS) {
      for (const i of lines(id)) {
        const positions = linePositions(id, i);
        const plies = OPENINGS[id].lines[i].plies;
        expect(positions).toHaveLength(plies.length + 1);
        plies.forEach((ply, k) => expect(isLegalMove(positions[k], uciToMove(ply.move))).toBe(true));
      }
    }
  });

  it("player moves belong to the player's colour and carry an idea; plies alternate from White", () => {
    for (const id of OPENING_IDS) {
      const color = OPENINGS[id].playerColor;
      for (const line of OPENINGS[id].lines) {
        line.plies.forEach((ply, k) => {
          const mover = k % 2 === 0 ? "w" : "b";
          expect(ply.player).toBe(mover === color);
          if (ply.player) {
            expect(ply.idea && ply.idea.length).toBeGreaterThan(10);
            expect(ply.idea).not.toMatch(/—/);
          }
          if (ply.note) expect(ply.note).not.toMatch(/—/);
        });
        expect(line.plies.at(-1)!.player).toBe(true);
      }
    }
  });

  it("follows SPEC §12.3 move for move", () => {
    const uci = (id: OpeningId, i: number) => lineMoves(id, i).map((m) => toUci(m));
    expect(uci("italian", 0).join(" ")).toBe("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1");
    expect(uci("italian", 1).join(" ")).toBe("e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 c2c3 d7d6 e1g1");
    expect(uci("e4e5", 0).join(" ")).toBe("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6");
    expect(uci("e4e5", 1).join(" ")).toBe("e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7");
    // 2.Bc4 Nf6, extended by 3.d3 c6.
    expect(uci("e4e5", 2).join(" ")).toBe("e2e4 e7e5 f1c4 g8f6 d2d3 c7c6");
    expect(uci("qgd", 0).join(" ")).toBe("d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7");
    expect(uci("qgd", 1).join(" ")).toBe("d2d4 d7d5 c1f4 g8f6 e2e3 c7c5 c2c3 b8c6");
  });

  it("the trainer helpers walk every line to the end", () => {
    for (const id of OPENING_IDS) {
      for (const i of lines(id)) {
        const run = playThrough(id, i);
        expect(isLineDone(run)).toBe(true);
        expect(run.mistakes).toBe(0);
        expect(toFen(run.position)).toBe(toFen(linePositions(id, i).at(-1)!));
        expect(expectedMove(run)).toBeNull();
        expect(autoReply(run)).toBeNull();
      }
    }
  });

  it("Black lines start with White's move played automatically", () => {
    const run = startLine("qgd", 0);
    expect(isPlayerTurn(run)).toBe(false);
    expect(applyPlayerMove(run, uciToMove("d7d5")).correct).toBe(false);
    const r = autoReply(run)!;
    expect(r.move).toEqual(uciToMove("d2d4"));
    expect(r.note).toBe("White takes the centre.");
    expect(isPlayerTurn(r.run)).toBe(true);
  });

  it("a wrong move keeps the ply, counts a mistake and returns the idea", () => {
    const run = startLine("italian", 0);
    const r = applyPlayerMove(run, uciToMove("d2d4"));
    expect(r.correct).toBe(false);
    expect(r.run.ply).toBe(0);
    expect(r.run.mistakes).toBe(1);
    expect(r.idea).toBe(OPENINGS.italian.lines[0].plies[0].idea);
    const ok = applyPlayerMove(r.run, uciToMove("e2e4"));
    expect(ok.correct).toBe(true);
    expect(ok.run.ply).toBe(1);
    expect(ok.run.mistakes).toBe(1);
  });

  it("castling is the king's two-square move", () => {
    let run = startLine("italian", 0);
    for (let k = 0; k < 10; k++) run = isPlayerTurn(run) ? applyPlayerMove(run, expectedMove(run)!.move).run : autoReply(run)!.run;
    expect(expectedMove(run)!.move).toEqual(uciToMove("e1g1"));
    const done = applyPlayerMove(run, uciToMove("e1g1")).run;
    expect(done.position.board[5]?.type).toBe("r");
    expect(isLineDone(done)).toBe(true);
  });

  it("rejects an unknown line", () => {
    expect(() => startLine("qgd", 5)).toThrow();
  });
});

function toUci(m: { from: number; to: number }): string {
  const f = "abcdefgh";
  return `${f[m.from % 8]}${Math.floor(m.from / 8) + 1}${f[m.to % 8]}${Math.floor(m.to / 8) + 1}`;
}
