import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";

it("gate", () => {
  const buys: number[] = [];
  const r = simulate(ACTIVE_PLAYER, { maxHours: 8, onPurchase: (t) => buys.push(t) });
  for (let l = 0; l < 8; l++) {
    const g = r.gateAt[l]!;
    const w = r.bossWinAt[l]!;
    const before = Math.max(...buys.filter((b) => b <= g));
    const after = Math.min(...buys.filter((b) => b > g));
    console.log(`L${l}: last buy ${Math.round(g - before)} s before gate, gate wait+fight ${Math.round(w - g)} s, first buy ${Math.round(after - g)} s after gate (${Math.round(after - w)} after win)`);
  }
}, 600_000);
