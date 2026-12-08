import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { mateInOne } from "@/components/factory/drama/shared";
import { squareName } from "@/lib/chess";
it("solve", () => {
  const ex = mateInOne(Number(process.env.SEED));
  const m = ex.solutions[0];
  writeFileSync("/tmp/claude-0/s/720608333914/scratchpad/sol.txt", `SOL ${squareName(m.from)} ${squareName(m.to)}`);
});
