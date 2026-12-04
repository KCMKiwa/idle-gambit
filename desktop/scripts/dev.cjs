"use strict";
// npm run desktop:dev — `next dev` on :3000 and the Electron shell against it (IDLE_GAMBIT_DEV=1),
// in one command. Closing the window stops next dev; Ctrl+C stops both. F12 opens DevTools.
const { spawn, spawnSync } = require("node:child_process");
const http = require("node:http");
const { ROOT, spawnElectron } = require("./shared.cjs");

const DEV_URL = "http://localhost:3000/";
const START_TIMEOUT_MS = 120_000;

let next = null;
let electron = null;
let stopping = false;

function isRunning(child) {
  return child !== null && child.exitCode === null && child.signalCode === null;
}

/** Stops a child with everything it started (next dev runs worker processes). */
function killTree(child) {
  if (!isRunning(child)) return;
  try {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else if (child === next) {
      process.kill(-child.pid, "SIGTERM"); // next dev leads its own process group (detached)
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    child.kill();
  }
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  killTree(electron);
  killTree(next);
}

function waitForServer(deadline) {
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (stopping) return reject(new Error("stopped"));
      const req = http.get(DEV_URL, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (Date.now() > deadline) reject(new Error(`next dev did not answer on ${DEV_URL}`));
        else setTimeout(attempt, 500);
      });
    };
    attempt();
  });
}

async function main() {
  const nextBin = require.resolve("next/dist/bin/next", { paths: [ROOT] });
  next = spawn(process.execPath, [nextBin, "dev", "--port", "3000"], {
    cwd: ROOT,
    stdio: "inherit",
    env: process.env,
    detached: process.platform !== "win32",
  });
  next.on("exit", (code) => {
    if (!stopping) {
      console.error(`next dev exited (${code}).`);
      stop(code || 1);
    }
  });
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => stop(130));
  }

  await waitForServer(Date.now() + START_TIMEOUT_MS);
  if (stopping) return;
  electron = spawnElectron([], { IDLE_GAMBIT_DEV: "1" });
  electron.on("exit", (code) => stop(code ?? 0));
}

main().catch((err) => {
  if (!stopping) console.error(err.message);
  stop(1);
});
