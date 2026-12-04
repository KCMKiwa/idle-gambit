import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Windows and macOS file systems ignore case, so `./Sprite` can resolve to `sprite.ts` there.
// Linux (this project's CI) does not notice. Two modules in one folder must therefore never
// differ only in case or only in extension-plus-case.

const ROOTS = ["src", "desktop"];
const MODULE = /\.(test\.)?(tsx?|cjs|mjs|js)$/;

function walk(dir: string, out: string[]): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

describe("file names", () => {
  it("has no two modules that differ only in case", () => {
    const seen = new Map<string, string>();
    const collisions: string[] = [];
    for (const root of ROOTS) {
      for (const file of walk(join(process.cwd(), root), [])) {
        if (!MODULE.test(file)) continue;
        const moduleName = file.replace(MODULE, "");
        const key = moduleName.toLowerCase();
        const other = seen.get(key);
        if (other !== undefined && other !== moduleName) collisions.push(`${other} <-> ${moduleName}`);
        seen.set(key, moduleName);
      }
    }
    expect(collisions).toEqual([]);
  });
});
