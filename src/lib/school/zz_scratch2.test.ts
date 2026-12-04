import { it } from "vitest";
import { mulberry32 } from "../puzzles/rng";
import { generateMateInTwo, hasMateInOne, mateInTwoSolutions, mateInTwoDrill } from "./drills/mates";
import type { Position } from "../chess";

it("scratch2", () => {
  const rng = mulberry32(1);
  const positions: Position[] = [];
  let ok = 0; let t0 = performance.now(); const N = 3000;
  for (let i = 0; i < N; i++) { const d = generateMateInTwo(rng); if (d) { ok++; positions.push(d.position); } }
  console.log("attempts", N, "ok", ok, "ms/attempt", ((performance.now()-t0)/N).toFixed(3));
  t0 = performance.now();
  for (const p of positions) hasMateInOne(p);
  console.log("mate1 check ms", ((performance.now()-t0)/positions.length).toFixed(3));
  t0 = performance.now();
  for (const p of positions) mateInTwoSolutions(p);
  console.log("solutions ms", ((performance.now()-t0)/positions.length).toFixed(3));
  t0 = performance.now();
  for (const p of positions) mateInTwoDrill(p);
  console.log("drill ms", ((performance.now()-t0)/positions.length).toFixed(3));
}, 600000);
