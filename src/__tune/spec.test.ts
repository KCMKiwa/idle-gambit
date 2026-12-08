import { it } from "vitest";
import { BOSSES, PIECES, PRIZE, LEAGUE_FAME } from "@/lib/factory/constants";
import { boardCost, workshopBaseCost, workshopCost, bossRecipeOf } from "@/lib/factory/rules";
import { TREE, ROOT_ID, BRANCHES, nodeById, type NodeId } from "@/lib/factory/tree";
import { createInitialState } from "@/lib/factory/state";
import { coachCost } from "@/lib/factory/rules";

function fmt(x: number): string {
  if (x >= 1e9) return (x / 1e9).toPrecision(3) + " B";
  if (x >= 1e6) return (x / 1e6).toPrecision(3) + " M";
  return Math.round(x).toLocaleString("en-US");
}
const CROWN = new Set(["coronation", "royalTreasury", "divineRight"]);
it("spec", () => {
  console.log("PRIZE", PRIZE.join(", "), "FAME", LEAGUE_FAME.join(", "));
  for (const p of PIECES) console.log("workshop", p, fmt(workshopBaseCost(p)), "tool@10", fmt(workshopCost(p, 10)));
  console.log("boards", [2, 3, 4, 5, 6, 7, 8].map((n) => fmt(boardCost(n))).join("; "));
  console.log("coach", fmt(coachCost(createInitialState(0, 1))));
  BOSSES.forEach((b, i) => console.log("boss", i, b.hits, b.fuseMs, b.factor, b.checks.join("-"), JSON.stringify(bossRecipeOf(i))));
  let tl = 0;
  for (const b of BRANCHES) {
    const ns = TREE.filter((n) => n.branch === b && n.id !== ROOT_ID && !CROWN.has(n.id));
    const gold = ns.filter((n) => !n.mastery);
    const mast = ns.filter((n) => n.mastery);
    const gl = gold.reduce((a, n) => a + n.levels.length, 0);
    const ml = mast.reduce((a, n) => a + n.levels.length, 0);
    const costs = gold.flatMap((n) => n.levels.map((l) => l.cost));
    const tro = mast.reduce((a, n) => a + n.levels.reduce((x, l) => x + l.cost, 0), 0);
    const ring = gold.filter((n) => n.league === 0 && n.levels[0].workshops === undefined).map((n) => `${n.name} ${fmt(n.levels[0].cost)}`);
    tl += gl + ml;
    console.log(`| ${b} | ${ns.length} (${gold.length} + ${mast.length}) | ${gl + ml} (${gl}) | ${fmt(Math.min(...costs))} gold – ${fmt(Math.max(...costs.filter((c, i) => true)))} | ${tro} Trophies | ${ring.join(", ")} |`);
    console.log("   max non-tools", fmt(Math.max(...gold.filter((n) => !n.id.startsWith("tools-")).flatMap((n) => n.levels.map((l) => l.cost)))));
  }
  const crown = TREE.filter((n) => CROWN.has(n.id));
  console.log("crown levels", crown.reduce((a, n) => a + n.levels.length, 0), "trophies", crown.reduce((a, n) => a + n.levels.reduce((x, l) => x + l.cost, 0), 0));
  console.log("nodes", TREE.length, "levels", TREE.reduce((a, n) => a + n.levels.length, 0));
  for (const id of ["chisel", "clocks", "tables", "prize", "fork", "tempo", "sponsors", "gambit", "queue"] as NodeId[]) {
    const n = nodeById(id);
    console.log(id, n.levels.map((l) => `${fmt(l.cost)}(L${l.league ?? n.league})`).join(", "), "values", JSON.stringify(n.effect?.values));
  }
  const ml = TREE.filter((n) => n.mastery).flatMap((n) => n.levels.map((l) => l.cost));
  console.log("mastery level costs", Math.min(...ml), Math.max(...ml));
});
