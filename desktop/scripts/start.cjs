"use strict";
// npm run desktop:start — the Electron shell on the existing out/ (run `npm run desktop:build`
// first). Extra arguments are passed to Electron. Adds --no-sandbox when running as root on Linux.
const { spawnElectron } = require("./shared.cjs");

const child = spawnElectron(process.argv.slice(2));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
