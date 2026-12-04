"use strict";
// npm run desktop:build — static export of the game into out/ for the Electron shell
// (`DESKTOP_BUILD=1 next build`, see next.config.ts). The variable is set here rather than in the
// npm script so the command works in every shell, cmd.exe and PowerShell included.
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./shared.cjs");

const OUT = path.join(ROOT, "out");

fs.rmSync(OUT, { recursive: true, force: true });
const nextBin = require.resolve("next/dist/bin/next", { paths: [ROOT] });
const result = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, DESKTOP_BUILD: "1" },
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
if (!fs.existsSync(path.join(OUT, "index.html"))) {
  console.error("next build finished but out/index.html is missing: is `output: 'export'` still set for DESKTOP_BUILD?");
  process.exit(1);
}
console.log("Desktop static export written to out/");
