import { describe, expect, it } from "vitest";
import { applyMove, isLegalMove, legalMoves, moveToUci, sameMove, uciToMove } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { checkDrillAnswer, generateDrill } from "./drill";
import { PRINCIPLES, principleDrill, principlePosition, principleWrong } from "./drills/principles";
import { bestCapture, moveRisk } from "./material";

const byId = (id: string) => PRINCIPLES.find((p) => p.id === id)!;

describe("principle positions", () => {
  it("has at least 24 curated positions with unique ids", () => {
    expect(PRINCIPLES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(PRINCIPLES.map((p) => p.id)).size).toBe(PRINCIPLES.length);
  });

  it("replays every move list legally to a White-to-move position", () => {
    for (const p of PRINCIPLES) {
      const pos = principlePosition(p);
      expect(pos.turn).toBe("w");
      expect(p.moves.split(" ").filter(Boolean).length % 2).toBe(0);
    }
  });

  it("every accepted move is legal, unique and has a reason", () => {
    for (const p of PRINCIPLES) {
      const pos = principlePosition(p);
      expect(p.accepted.length).toBeGreaterThan(0);
      expect(new Set(p.accepted.map((a) => a.move)).size).toBe(p.accepted.length);
      for (const a of p.accepted) {
        expect(isLegalMove(pos, uciToMove(a.move)), `${p.id} ${a.move}`).toBe(true);
        expect(a.reason.length).toBeGreaterThan(10);
        expect(a.reason).not.toMatch(/—/);
      }
      expect(p.hint).not.toMatch(/—/);
    }
  });

  it("accepted moves do not hang material (gambits only leave the c4 pawn)", () => {
    for (const p of PRINCIPLES) {
      const pos = principlePosition(p);
      for (const a of p.accepted) {
        const risk = moveRisk(pos, uciToMove(a.move));
        if (a.gambit) {
          expect(risk.net, `${p.id} ${a.move}`).toBe(-1);
          expect(moveToUci(risk.threat!.move), `${p.id} ${a.move}`).toBe("d5c4");
        } else {
          expect(risk.net, `${p.id} ${a.move}`).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("specific explanations belong to legal moves that are not accepted", () => {
    for (const p of PRINCIPLES) {
      const pos = principlePosition(p);
      for (const [uci, text] of Object.entries(p.others ?? {})) {
        expect(isLegalMove(pos, uciToMove(uci)), `${p.id} ${uci}`).toBe(true);
        expect(p.accepted.some((a) => a.move === uci)).toBe(false);
        expect(text).not.toMatch(/—/);
      }
    }
  });

  it("covers castling, threats to answer and the taught openings", () => {
    expect(PRINCIPLES.filter((p) => p.accepted.some((a) => a.move === "e1g1")).length).toBeGreaterThanOrEqual(4);
    const threats = PRINCIPLES.filter((p) => p.threat);
    expect(threats.length).toBeGreaterThanOrEqual(5);
    // A threat is real: Black wins material by a capture now, or White is a pawn down after a capture.
    for (const p of threats) {
      const pos = principlePosition(p);
      const attacked = (bestCapture(pos, "b")?.gain ?? 0) > 0;
      const recapture = p.moves.split(" ").at(-1)!.endsWith("d4");
      expect(attacked || recapture, p.id).toBe(true);
    }
    const names = new Set(PRINCIPLES.map((p) => p.name));
    for (const n of ["Italian Game", "Queen's Gambit Declined", "London System"]) expect(names.has(n)).toBe(true);
  });

  it("every legal move gets an answer: accepted ones with their reason, others explained", () => {
    for (const p of PRINCIPLES) {
      const d = principleDrill(p);
      for (const m of legalMoves(d.position)) {
        if (m.promotion) continue;
        const r = checkDrillAnswer(d, m);
        const accepted = p.accepted.find((a) => sameMove(uciToMove(a.move), m));
        expect(r.correct).toBe(!!accepted);
        expect(r.message.length).toBeGreaterThan(10);
        expect(r.message).not.toMatch(/—/);
        if (accepted) expect(r.message).toBe(accepted.reason);
      }
    }
  });
});

describe("bad-move explanations", () => {
  const msg = (id: string, uci: string) => {
    const p = byId(id);
    return principleWrong(p, principlePosition(p), uciToMove(uci));
  };

  it("names the common mistakes", () => {
    expect(msg("start", "a2a4")).toMatch(/^Edge pawn/);
    expect(msg("start", "h2h3")).toMatch(/^Edge pawn/);
    expect(msg("start", "f2f4")).toMatch(/f-pawn/);
    expect(msg("start", "g1h3")).toMatch(/knight on the edge/);
    expect(msg("e4-e5", "d1h5")).toMatch(/queen out early/);
    expect(msg("e4-e5", "e1e2")).toMatch(/gives up castling/);
    expect(msg("italian-castle", "f3g5")).toMatch(/knight a second time/);
    // Here Ng5 would simply lose the knight to the queen on d8.
    expect(msg("italian-bc5", "f3g5")).toBe(
      "After that move, Black can take your knight on g5 with the queen on d8 and win material.",
    );
    expect(msg("e4-e5-nf3-nc6", "f3e5")).toBe(
      "After that move, Black can take your knight on e5 with the knight on c6 and win material.",
    );
    expect(msg("scandinavian", "g1f3")).toBe("Deal with the threat first. The pawn on d5 attacks your pawn on e4.");
    expect(msg("spanish-a6", "e1g1")).toBe("Deal with the threat first. The pawn on a6 attacks your bishop on b5.");
    expect(msg("scotch-recapture", "d1d4")).toBe(
      "After that move, Black can take your queen on d4 with the knight on c6 and win material.",
    );
    expect(msg("two-knights", "e1g1")).toMatch(/^Castling is a good idea/);
  });

  it("does not call moving an attacked piece again a mistake of moving twice", () => {
    expect(msg("spanish-a6", "b5c4")).toMatch(/^That saves the bishop/);
    expect(msg("qgd-h6", "g5h6")).toMatch(/^After that move, Black can take your bishop on h6/);
  });

  it("generates principle drills from the curated list", () => {
    const ids = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const d = generateDrill("principles", mulberry32(seed));
      expect(d.kind).toBe("principle");
      expect(d.history).toEqual(byId(d.principleId!).moves.split(" ").filter(Boolean));
      let pos = principlePosition(byId("start"));
      for (const uci of d.history!) pos = applyMove(pos, uciToMove(uci));
      expect(pos.board).toEqual(d.position.board);
      ids.add(d.principleId!);
    }
    expect(ids.size).toBe(PRINCIPLES.length);
  });
});
