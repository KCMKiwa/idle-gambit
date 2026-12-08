import { it } from "vitest";
import { ACTIVE_PLAYER, IDLE_PLAYER, LAZY_PLAYER, formatTimeline, simulate, simulateTwoSeasons, type SimResult } from "@/lib/factory/simulate";
import { nodeById, TREE } from "@/lib/factory/tree";

function extra(r: SimResult) {
  const before = (l: number) => r.nodeBuys.filter((b) => b.t <= (r.bossWinAt[l] ?? 0) && !nodeById(b.id).mastery).length;
  let prev = 0;
  const rates: string[] = [];
  for (let l = 0; l < 8; l++) { const e = r.bossWinAt[l]; if (e === null) break; rates.push((r.purchasesByLeague[l] / ((e - prev) / 60)).toFixed(1)); prev = e; }
  return `  rates ${rates.join(", ")}; avg ${(r.purchases / ((r.millionAt ?? 1) / 60)).toFixed(1)}; gaps ${r.longestNoBuyByLeague.map(Math.round).join(", ")}; tree before Pete ${before(0)}, before Knightley ${before(1)}; tree levels ${r.nodeBuys.filter((b) => !nodeById(b.id).mastery).length}, mastery ${r.nodeBuys.filter((b) => nodeById(b.id).mastery).length}; firstMate ${r.firstMateAt}; gateAt ${r.gateAt.map((g) => g && Math.round(g)).join(",")}`;
}
it("final", () => {
  const [a, b] = simulateTwoSeasons(ACTIVE_PLAYER, { maxHours: 8 });
  for (const r of [a, b!]) { console.log(formatTimeline(r)); console.log(extra(r)); }
  console.log("s2 ratio", (b!.millionAt! / a.millionAt!).toFixed(3));
  const m = b!.final.upgrades; console.log("mastery at s2 end", TREE.filter((n) => n.mastery && (m[n.id] ?? 0) > 0).map((n) => `${n.name} ${m[n.id]}`).join(", "));
  const m1 = a.final.upgrades; console.log("mastery at s1 end", TREE.filter((n) => n.mastery && (m1[n.id] ?? 0) > 0).map((n) => `${n.name} ${m1[n.id]}`).join(", "));
  for (const p of [LAZY_PLAYER, IDLE_PLAYER]) { const r = simulate(p, { maxHours: 8 }); console.log(formatTimeline(r)); console.log(extra(r)); }
  for (const seed of [4, 5, 6, 7]) {
    const [x, y] = simulateTwoSeasons({ ...ACTIVE_PLAYER, seed }, { maxHours: 8 });
    const d7 = (x.bossWinAt[7]! - x.bossWinAt[6]!) / 60;
    console.log(`seed ${seed}: ${(x.millionAt! / 3600).toFixed(2)} h, L7 ${d7.toFixed(1)} min, Pete ${Math.round(x.bossWinAt[0]!)} s, ${extra(x)}, s2 ${(y!.millionAt! / x.millionAt!).toFixed(3)}`);
  }
}, 1_200_000);
