import { it } from "vitest";
import { ACTIVE_PLAYER, simulate, simulateTwoSeasons } from "@/lib/factory/simulate";

it("seeds", () => {
  for (const seed of (process.env.SEEDS ?? "1,4,5,6,7").split(",").map(Number)) {
    const two = process.env.TWO === "1";
    const [r, s2] = two ? simulateTwoSeasons({ ...ACTIVE_PLAYER, seed }, { maxHours: 6 }) : [simulate({ ...ACTIVE_PLAYER, seed }, { maxHours: 6 }), null];
    const d: string[] = [];
    let prev = 0;
    for (let l = 0; l < 8; l++) { const e = r.bossWinAt[l] ?? 0; d.push(((e - prev) / 60).toFixed(1)); prev = e; }
    const pm = [0, 1].map((l) => (r.purchasesByLeague[l] / (((r.bossWinAt[l] ?? 0) - (l ? r.bossWinAt[l - 1] ?? 0 : 0)) / 60)).toFixed(1));
    const gaps = r.longestNoBuyByLeague.map(Math.round).join("/");
    console.log(`seed ${seed}: ${(r.millionAt! / 3600).toFixed(2)} h | ${d.join(" ")} | gaps ${gaps} | L0/L1 ${pm.join("/")}/min${s2 ? ` | s2 ${(s2.millionAt! / r.millionAt!).toFixed(2)}` : ""}`);
  }
}, 900_000);
