import { it } from "vitest";
import { toFen, moveToUci } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { generateDrill, fallbackDrill, isValidDrill } from "./drill";
import type { DrillKind, DrillChapterId } from "./types";

const kinds: [DrillChapterId, DrillKind][] = [["safety","free-piece"],["safety","save-piece"],["tactics","pin"],["tactics","skewer"],["mates","mate1"],["mates","mate2"],["principles","principle"]];
it("scratch", () => {
  for (const k of ["free-piece","save-piece","pin","skewer","mate1","mate2","principle"] as DrillKind[]) {
    const f = fallbackDrill(k);
    console.log("fallback", k, f && isValidDrill(f), f?.solutions.map(moveToUci));
  }
  for (const [c, k] of kinds) {
    const t0 = performance.now();
    const fens = new Set<string>();
    let fallbacks = 0;
    const N = 100;
    for (let s = 0; s < N; s++) {
      const d = generateDrill(c, mulberry32(s), k);
      fens.add(toFen(d.position));
      if (toFen(d.position) === toFen(fallbackDrill(k).position)) fallbacks++;
    }
    const ms = (performance.now() - t0) / N;
    console.log(k, ms.toFixed(2), "ms/drill", fens.size, "distinct", fallbacks, "fallbacks");
  }
}, 600000);
