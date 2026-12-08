import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";

it("late", () => {
  const from = Number(process.env.FROML ?? 6);
  const lines: string[] = [];
  let lastT = 0;
  let lastLeague = -1;
  simulate(ACTIVE_PLAYER, {
    maxHours: 8,
    onPurchase: (t, a, s) => {
      if (s.league !== lastLeague) { lines.push(`--- league ${s.league} at ${Math.round(t)}`); lastLeague = s.league; }
      if (s.league >= from) {
        const what = a.type === "buyNode" ? `${a.id}${s.upgrades[a.id]}` : a.type === "buyWorkshop" ? `${a.piece}(${s.workshops[a.piece]})` : a.type;
        lines.push(`${Math.round(t)} (+${Math.round(t - lastT)}) L${s.league} gold ${s.gold.toExponential(2)} mates ${Math.round(s.mates)}: ${what}`);
      }
      lastT = t;
    },
  });
  console.log(lines.join("\n"));
}, 600_000);
