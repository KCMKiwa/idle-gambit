import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";
import { nodeById } from "@/lib/factory/tree";

it("econ", () => {
  const spend: Record<string, number>[] = Array.from({ length: 8 }, () => ({}));
  const earned: number[] = Array(8).fill(0);
  const start: number[] = Array(8).fill(0);
  const rateIn: number[][] = Array.from({ length: 8 }, () => []);
  let prevGE = 0;
  let prevT = 0;
  simulate(ACTIVE_PLAYER, {
    maxHours: 8,
    sampleS: 60,
    onSample: (t, s) => {
      const l = Math.min(7, s.league);
      const ge = s.stats.goldEarned;
      earned[l] += ge - prevGE;
      rateIn[l].push((ge - prevGE) / (t - prevT));
      prevGE = ge;
      prevT = t;
    },
    onPurchase: (t, a, s, cost) => {
      const l = Math.min(7, s.league);
      const k = a.type === "buyNode" ? (nodeById(a.id).effect?.kind === "tools" ? "tools" : `tree`) : a.type;
      spend[l][k] = (spend[l][k] ?? 0) + cost;
    },
  });
  for (let l = 0; l < 8; l++) {
    const r = rateIn[l];
    console.log(`L${l}: earned ${earned[l].toExponential(2)}, rate first ${r[0]?.toExponential(2)} last ${r[r.length - 2]?.toExponential(2)}; spend ` + Object.entries(spend[l]).map(([k, v]) => `${k} ${v.toExponential(2)}`).join(", "));
  }
}, 600_000);
