import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";
import { attackMsOf, pieceRate, recipeOf, tablesOf, toolMultiplier, overtimeMultiplier, productionMultiplier } from "@/lib/factory/rules";
import { PIECES } from "@/lib/factory/constants";

it("bottle", () => {
  const out: string[] = [];
  simulate({ ...ACTIVE_PLAYER, seed: Number(process.env.SEED ?? 1) }, {
    maxHours: 6,
    sampleS: Number(process.env.SAMPLE ?? 300),
    onSample: (t, s) => {
      if (s.league < Number(process.env.FROML ?? 5)) return;
      const r = recipeOf(s.league);
      const caps = PIECES.map((p) => `${p[0]}:${(pieceRate(s, p) / Math.max(1e-9, r[p])).toFixed(0)}(w${s.workshops[p]} t${toolMultiplier(s, p)} o${overtimeMultiplier(s, p).toFixed(2)})`);
      let boards = 0;
      for (const b of s.boards) boards += (tablesOf(s) * 1000) / attackMsOf(s, b, Infinity);
      out.push(`${(t / 60).toFixed(0)} L${s.league} prod×${productionMultiplier(s).toFixed(2)} ${caps.join(" ")} boards:${boards.toFixed(0)}`);
    },
  });
  console.log(out.join("\n"));
}, 600_000);
