import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";
import { prizeOf } from "@/lib/factory/rules";

// Income (gold/s earned, gate excluded) per league: first 3 min, middle, last 3 min before the gate.
it("inc", () => {
  const samples: { t: number; l: number; rate: number; gpm: number; mr: number }[] = [];
  let pg = 0, pm = 0, pt = 0;
  simulate({ ...ACTIVE_PLAYER, seed: Number(process.env.SEED ?? 1) }, {
    maxHours: 6,
    sampleS: 30,
    onSample: (t, s) => {
      const dm = s.mates - pm;
      if (dm > 0) samples.push({ t, l: s.league, rate: (s.stats.goldEarned - pg) / (t - pt), gpm: prizeOf(s), mr: dm / (t - pt) });
      pg = s.stats.goldEarned; pm = s.mates; pt = t;
    },
  });
  for (let l = 2; l < 8; l++) {
    const ls = samples.filter((x) => x.l === l);
    if (!ls.length) continue;
    const avg = (a: typeof ls) => a.reduce((x, y) => x + y.rate, 0) / a.length;
    const n = ls.length;
    console.log(`L${l}: entry ${avg(ls.slice(0, 6)).toExponential(2)} mid ${avg(ls.slice(n / 2 - 3, n / 2 + 3)).toExponential(2)} exit ${avg(ls.slice(-6)).toExponential(2)} gold/s; prize/mate ${ls[0].gpm.toExponential(2)} -> ${ls[n - 1].gpm.toExponential(2)}; mates/s ${ls[2]?.mr.toFixed(1)} -> ${ls[n - 2]?.mr.toFixed(1)}`);
  }
}, 600_000);
