// Loads the game's TypeScript library modules in plain Node (dev tools only, not shipped):
// a require hook transpiles `.ts` files with the project's `typescript` dev dependency.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  const ts = require("typescript");
  require.extensions[".ts"] = (module, filename) => {
    const source = fs.readFileSync(filename, "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    module._compile(outputText, filename);
  };
}

/** `loadLib("bot")` → the exports of `src/lib/bot/index.ts`. */
export function loadLib(name) {
  hook();
  return require(path.join(ROOT, "src", "lib", name, "index.ts"));
}

/** A module by its path below `src/lib` without extension, e.g. `loadModule("bot/search")`. */
export function loadModule(name) {
  hook();
  return require(path.join(ROOT, "src", "lib", `${name}.ts`));
}
