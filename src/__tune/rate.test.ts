import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";

it("rate", () => {
  let pg = 0, pm = 0, pt = 0;
  const out: string[] = [];
  simulate(ACTIVE_PLAYER, {
    maxHours: 8,
    sampleS: Number(process.env.SAMPLE ?? 300),
    onSample: (t, s) => {
      out.push(`${(t / 60).toFixed(0)} min L${s.league}: mates ${Math.round(s.mates)} (${((s.mates - pm) / (t - pt)).toFixed(1)}/s), gold/s ${((s.stats.goldEarned - pg) / (t - pt)).toExponential(2)}, gold ${s.gold.toExponential(2)}, ws ${Object.values(s.workshops).join("/")}`);
      pg = s.stats.goldEarned; pm = s.mates; pt = t;
    },
  });
  console.log(out.join("\n"));
}, 600_000);
