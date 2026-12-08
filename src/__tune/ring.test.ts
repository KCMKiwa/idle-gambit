import { it } from "vitest";
import { TREE, ROOT_ID } from "@/lib/factory/tree";
it("ring", () => {
  for (const n of TREE) if (n.league === 0) console.log(n.id, n.parents.join(","), n.mastery ? "M" : "", n.levels.slice(0, 3).map((l) => `${l.cost}${l.workshops ? "w" + l.workshops : ""}`).join(" "), n.levels.length);
  console.log("total nodes", TREE.length, "levels", TREE.reduce((a, n) => a + n.levels.length, 0), "gold levels", TREE.filter((n) => !n.mastery && n.id !== ROOT_ID).reduce((a, n) => a + n.levels.length, 0));
});
