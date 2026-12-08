// SCRATCH (task 32): writes plausible saves from the simulation for the play-through. Delete afterwards.
import { it } from "vitest";
import * as fs from "node:fs";
import { simulate, ACTIVE_PLAYER } from "./simulate";
import { reduce } from "./reducer";
import { serialize } from "./save";
import { LEAGUES, TUTORIAL_STEPS } from "./constants";
import type { FactoryState } from "./types";

const DIR = "/tmp/claude-0/s/720608333914/scratchpad/saves";

function clean(s: FactoryState): FactoryState {
  return {
    ...s,
    introDone: true,
    tutorial: { step: TUTORIAL_STEPS.length - 1, skipped: false },
    boss: { ...s.boss, fight: null },
    incidents: { ...s.incidents, active: null },
  };
}

function write(name: string, s: FactoryState) {
  fs.writeFileSync(`${DIR}/${name}.json`, serialize(clean(s)));
}

it("writes saves", () => {
  fs.mkdirSync(DIR, { recursive: true });
  const seen = new Set<string>();
  let tempoAt: FactoryState | null = null;
  const r = simulate(ACTIVE_PLAYER, {
    sampleS: 5,
    onSample: (t, s) => {
      if (s.boss.fight) return;
      const lg = s.league;
      const key = `L${lg}`;
      if (lg <= 7) {
        const start = LEAGUES[lg].start;
        const end = LEAGUES[lg].gate;
        const mid = start + (end - start) * 0.5;
        if (!seen.has(key + "a") && s.mates > start) {
          seen.add(key + "a");
          write(`league${lg}-start`, s);
        }
        if (!seen.has(key + "m") && s.mates >= mid) {
          seen.add(key + "m");
          write(`league${lg}-mid`, s);
        }
      }
      if (!tempoAt && (s.upgrades as Record<string, number>).tempo > 0) {
        tempoAt = s;
        write("tempo-unlocked", s);
      }
      if (!seen.has("coach") && s.boards.some((b) => b.coach)) {
        seen.add("coach");
        write("first-coach", s);
      }
    },
  });
  console.info("million at", r.millionAt, "final league", r.final.league, "mates", r.final.mates);
  write("million", r.final);
  const s2 = reduce(r.final, { type: "startSeason", now: r.final.lastSeen });
  write("season2-start", s2);
  const r2 = simulate(ACTIVE_PLAYER, { from: s2, maxHours: 0.1 });
  write("season2-6min", r2.final);
}, 600_000);

import { TREE } from "./tree";
import { createInitialState } from "./state";
it("ring bought", () => {
  let s = reduce(createInitialState(0, 5), { type: "tutorialSkip" });
  s = { ...s, gold: 1e9, mates: 6 };
  for (let k = 0; k < 5; k++) for (const n of TREE) if (!n.mastery) s = reduce(s, { type: "buyNode", id: n.id, amount: "max" });
  s = { ...s, gold: 3 };
  write("ring0-bought", s);
  let t = reduce({ ...s, league: 1, mates: 12, gold: 1e12 }, { type: "tick", now: 1 });
  for (let k = 0; k < 6; k++) for (const n of TREE) if (!n.mastery) t = reduce(t, { type: "buyNode", id: n.id, amount: "max" });
  write("ring1-bought", { ...t, gold: 3 });
});
