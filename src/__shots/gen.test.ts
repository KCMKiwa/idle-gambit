// Temporary: builds version 3.1 saves for the task 31 screenshots (deleted afterwards).
import { writeFileSync, mkdirSync } from "node:fs";
import { it } from "vitest";
import {
  MILLION,
  reduce,
  treeView,
  upNext,
  type FactoryState,
  type NodeId,
} from "@/lib/factory";
import { serialize } from "@/lib/factory/save";
import { draw } from "@/lib/factory/rng";
import { atLeague, stockOf, tickTo } from "@/lib/factory/testing";
import { defaultBoard } from "@/lib/factory/state";
import { gateOf } from "@/lib/factory/rules";

const OUT = "/tmp/claude-0/s/720608333914/scratchpad/saves";
const T0 = 1_000_000;

function settle(s: FactoryState): FactoryState {
  return { ...s, lastSeen: T0, incidents: { ...s.incidents, nextAt: T0 + 1e9 }, stats: { ...s.stats, timePlayedMs: 3 * 3_600_000 + 1_234_000 } };
}

function buyCheapest(s: FactoryState, limit: (s: FactoryState) => boolean): FactoryState {
  for (let i = 0; i < 2000 && !limit(s); i++) {
    const rows = upNext(s).filter((n) => n.canBuy && n.currency === "gold");
    if (rows.length === 0) break;
    rows.sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0));
    s = reduce(s, { type: "buyNode", id: rows[0].id, amount: 1 });
  }
  return s;
}

function buyAll(s: FactoryState): FactoryState {
  for (let round = 0; round < 50; round++) {
    const can = treeView(s).nodes.filter((n) => n.canBuy);
    if (can.length === 0) break;
    for (const n of can) s = reduce(s, { type: "buyNode", id: n.id as NodeId, amount: "max" });
  }
  return s;
}

function write(name: string, s: FactoryState) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${name}.json`, serialize(settle(s)));
}

function shown(s: FactoryState) {
  return treeView(s).nodes.filter((n) => n.state !== "hidden").length;
}

it("builds the saves", () => {
  const big = stockOf({ pawn: 5e4, knight: 5e4, bishop: 5e4, rook: 5e4, queen: 5e4 });
  // Mid-game: league 3, about forty nodes on the map.
  let mid = atLeague(3, { gold: 1e12, stock: big, introDone: true, achievements: ["firstMate"] as FactoryState["achievements"] });
  mid = buyCheapest(mid, (s) => shown(s) >= 40);
  mid = { ...mid, gold: 2.5e4, trophies: 2 };
  write("mid", mid);
  const mv = treeView(mid);
  const counts: Record<string, number> = {};
  for (const n of mv.nodes) counts[n.state] = (counts[n.state] ?? 0) + 1;
  console.log("mid", shown(mid), JSON.stringify(counts), "mastery shown", mv.nodes.filter((n) => n.mastery && n.state !== "hidden").map((n) => n.id).join(","));

  // Late: the Hall of Fame, everything bought.
  let late = atLeague(8, { gold: 1e40, trophies: 1e6, stock: big, introDone: true });
  late = buyAll(late);
  late = { ...late, gold: 1e9, trophies: 12 };
  const lc: Record<string, number> = {};
  for (const n of treeView(late).nodes) lc[n.state] = (lc[n.state] ?? 0) + 1;
  console.log("late", JSON.stringify(lc));
  write("late", late);

  // Hall of Fame, everything maxed, seasons finished: records and the season dialog.
  const seasons = { ...late, season: { number: 3, startedAtMs: 3 * 3_600_000, records: [{ season: 1, timeMs: 4 * 3_600_000 + 12 * 60_000 }, { season: 2, timeMs: 3 * 3_600_000 + 5 * 60_000 }] } };
  write("seasons", seasons);

  // Brilliant / Immortal on board 1: the first roll decides; pick seeds.
  const lucky = (want: "brilliant" | "immortal") => {
    for (let seed = 1; seed < 200000; seed++) {
      let s: FactoryState = { ...late, rng: seed, boards: late.boards.map((b) => ({ ...b, coach: false })) as FactoryState["boards"] };
      s = { ...s, lastSeen: 0 };
      s = reduce(s, { type: "attack", board: 0, now: 0 });
      s = tickTo(s, 8000, 100);
      const f = s.flashes.find((x) => x.kind === "brilliant" || x.kind === "immortal");
      if (f && f.kind === want && s.flashes.filter((x) => x.kind === "brilliant" || x.kind === "immortal").length === 1) return seed;
    }
    return null;
  };
  void draw;
  const bSeed = lucky("brilliant");
  const iSeed = lucky("immortal");
  console.log("seeds", bSeed, iSeed);
  const noCoach = late.boards.map((b) => ({ ...b, coach: false })) as FactoryState["boards"];
  if (bSeed) write("brilliant", { ...late, rng: bSeed, boards: noCoach });
  if (iSeed) write("immortal", { ...late, rng: iSeed, boards: noCoach });

  // Tempo at half and on fire (the bench and the boards burn).
  write("tempo50", { ...late, tempo: { ...late.tempo, value: 0.5, lastHandAt: T0 } });
  write("tempoFire", { ...late, tempo: { ...late.tempo, value: 1, lastHandAt: T0 } });

  // Leagues: 4 and 8 boards each.
  for (let l = 0; l <= 8; l++) {
    for (const n of [4, 8]) {
      const boards = Array.from({ length: n }, () => defaultBoard());
      write(`league${l}-${n}`, atLeague(l, { boards, stock: big, gold: 1e6, introDone: true }));
    }
  }

  // At a gate, mid-fight with one hit left: Space wins it, the LEAGUE UP ceremony follows.
  for (const l of [0, 3, 7]) {
    const f = atLeague(l, { stock: big, gold: 1e6, introDone: true });
    write(`gate${l}`, { ...f, mates: gateOf(l) });
  }
  // A checkmate short of the million.
  write("million", { ...late, mates: MILLION - 1, boards: noCoach });
});
