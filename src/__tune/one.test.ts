import { it } from "vitest";
import { ACTIVE_PLAYER, simulate, type SimResult } from "@/lib/factory/simulate";
import { nodeById } from "@/lib/factory/tree";

export function table(r: SimResult) {
  let prev = 0;
  const rows: string[] = [];
  for (let l = 0; l < 8; l++) {
    const end = r.bossWinAt[l];
    if (end === null) break;
    const d = end - prev;
    const tree = r.nodeBuys.filter((b) => b.t > prev && b.t <= end && !nodeById(b.id).mastery).length;
    rows.push(`L${l}: ${(d / 60).toFixed(1)} min (ends ${(end / 60).toFixed(1)}), buys ${r.purchasesByLeague[l]} (${(r.purchasesByLeague[l] / (d / 60)).toFixed(1)}/min), tree ${tree}, gap ${Math.round(r.longestNoBuyByLeague[l])} s`);
    prev = end;
  }
  rows.push(`million ${r.millionAt ? (r.millionAt / 3600).toFixed(2) : "-"} h`);
  return rows.join("\n");
}

it("one", () => {
  const t0 = performance.now();
  const r = simulate({ ...ACTIVE_PLAYER, seed: Number(process.env.SEED ?? 1) }, { maxHours: 6 });
  console.log(table(r));
  console.log("ms", Math.round(performance.now() - t0));
}, 600_000);
