import { it } from "vitest";
import { ACTIVE_PLAYER, IDLE_PLAYER, LAZY_PLAYER, formatTimeline, simulate, simulateTwoSeasons, type SimResult } from "@/lib/factory/simulate";
import { nodeById } from "@/lib/factory/tree";

function table(r: SimResult) {
  let prev = 0;
  const rows: string[] = [];
  for (let l = 0; l < 8; l++) {
    const end = r.bossWinAt[l];
    if (end === null) break;
    const d = end - prev;
    const tree = r.nodeBuys.filter((b) => b.t > prev && b.t <= end && !nodeById(b.id).mastery).length;
    rows.push(`L${l}: ${(d / 60).toFixed(1)} min, buys ${r.purchasesByLeague[l]} (${(r.purchasesByLeague[l] / (d / 60)).toFixed(1)}/min), tree ${tree}, longest gap ${Math.round(r.longestNoBuyByLeague[l])} s`);
    prev = end;
  }
  const before = (l: number) => r.nodeBuys.filter((b) => b.t <= (r.bossWinAt[l] ?? 0) && !nodeById(b.id).mastery).length;
  rows.push(`tree levels before Pete ${before(0)}, before Knightley ${before(1)}; million ${r.millionAt ? (r.millionAt / 3600).toFixed(2) : "-"} h`);
  return rows.join("\n");
}

it("tune", () => {
  const which = process.env.TUNE ?? "active";
  if (which === "early") {
    const r = simulate(ACTIVE_PLAYER, { stopAfterBoss: 1 });
    console.log(table(r));
    console.log(r.nodeBuys.map((b) => `${b.id}@${Math.round(b.t)}`).join(" "));
    return;
  }
  if (which === "active" || which === "all") {
    const [a, b] = simulateTwoSeasons(ACTIVE_PLAYER, { maxHours: 8 });
    console.log(formatTimeline(a));
    console.log(table(a));
    if (b) console.log(table(b));
    if (b && a.millionAt && b.millionAt) console.log("season 2 / season 1:", (b.millionAt / a.millionAt).toFixed(3));
  }
  if (which === "seeds") {
    for (const seed of [1, 4, 5, 6, 7]) {
      const [a, b] = simulateTwoSeasons({ ...ACTIVE_PLAYER, seed }, { maxHours: 8 });
      console.log(`seed ${seed}: ${(a.millionAt! / 3600).toFixed(2)} h, L7 ${((a.bossWinAt[7]! - a.bossWinAt[6]!) / 60).toFixed(1)} min, gaps ${a.longestNoBuyByLeague.map(Math.round).join("/")}, L0/L1 buys/min ${(a.purchasesByLeague[0] / (a.bossWinAt[0]! / 60)).toFixed(1)}/${(a.purchasesByLeague[1] / ((a.bossWinAt[1]! - a.bossWinAt[0]!) / 60)).toFixed(1)}, s2 ${(b!.millionAt! / a.millionAt!).toFixed(2)}`);
    }
  }
  if (which === "all") {
    const l = simulate(LAZY_PLAYER, { maxHours: 8 });
    console.log(formatTimeline(l)); console.log(table(l));
    const i = simulate(IDLE_PLAYER, { maxHours: 8 });
    console.log(formatTimeline(i)); console.log(table(i));
  }
}, 600_000);
