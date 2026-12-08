import { it } from "vitest";
import { TREE } from "@/lib/factory/tree";

it("dump", () => {
  const maxL = Number(process.env.MAXL ?? 1);
  for (const n of TREE) {
    if (!n.levels.length) continue;
    const ls = n.levels.map((l, i) => ({ l, i })).filter(({ l }) => l.league <= maxL);
    if (!ls.length) continue;
    console.log(`${n.id} [${n.branch}] parent=${n.parent} ${n.effect?.kind}: ` + ls.map(({ l, i }) => `L${l.league}:${JSON.stringify(l.cost)}=${n.effect?.values[i]}`).join(" "));
  }
});
