import { it } from "vitest";
import { ACTIVE_PLAYER, simulate } from "@/lib/factory/simulate";

it("gaps", () => {
  for (const seed of (process.env.SEEDS ?? "1,4,5,6,7").split(",").map(Number)) {
    const targets: { t: number; what: string }[] = [];
    (globalThis as Record<string, unknown>).__simDebug = (t: number, best: { a: { type: string; id?: string; piece?: string }; c: number } | null) => {
      targets.push({ t, what: best ? (best.a.id ?? best.a.piece ?? best.a.type) + `@${best.c.toExponential(1)}` : "-" });
    };
    const buys: { t: number; l: number; what: string }[] = [];
    const r = simulate({ ...ACTIVE_PLAYER, seed }, {
      maxHours: 6,
      onPurchase: (t, a, s) => buys.push({ t, l: s.league, what: a.type === "buyNode" ? a.id : a.type === "buyWorkshop" ? a.piece : a.type }),
    });
    const lines: string[] = [];
    for (let i = 1; i <= buys.length; i++) {
      const a = buys[i - 1];
      const bT = i < buys.length ? buys[i].t : r.millionAt ?? 0;
      if (bT - a.t > 150 && a.l >= 2) {
        const mid = targets.filter((x) => x.t > a.t + 20 && x.t < bT - 5);
        const kinds = [...new Set(mid.map((x) => x.what.split("@")[0]))].slice(0, 4).join(",");
        const gate = r.gateAt.findIndex((g, l) => g !== null && g >= a.t && g <= bT && l >= 0);
        lines.push(`  L${a.l} ${Math.round(a.t)}->${Math.round(bT)} (${Math.round(bT - a.t)} s) saving for ${kinds}${gate >= 0 ? ` [gate L${gate} at ${Math.round(r.gateAt[gate]!)}, win ${Math.round(r.bossWinAt[gate] ?? 0)}]` : ""} then ${i < buys.length ? buys[i].what : "million"}`);
      }
    }
    console.log(`seed ${seed}: million ${(r.millionAt! / 3600).toFixed(2)} h\n${lines.join("\n")}`);
  }
}, 900_000);
