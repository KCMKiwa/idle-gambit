import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";

it("dbg", () => {
  const from = Number(process.env.T0 ?? 7300), to = Number(process.env.T1 ?? 7800);
  (globalThis as Record<string, unknown>).__simDebug = (t: number, best: { a: unknown; c: number } | null, score: number, gold: number) => {
    if (t >= from && t <= to && Math.round(t) % 20 === 0) console.log(Math.round(t), JSON.stringify(best?.a), best?.c.toExponential(2), score.toFixed(0), gold.toExponential(2));
  };
  simulate(ACTIVE_PLAYER, { maxHours: 6 });
}, 600_000);
