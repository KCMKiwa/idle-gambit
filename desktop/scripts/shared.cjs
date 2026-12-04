"use strict";
// Helpers for the desktop npm scripts (Node only, never packaged).
const { spawn } = require("node:child_process");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");

/** Chromium refuses to start as root on Linux without --no-sandbox (containers, CI). */
function needsNoSandbox() {
  return process.platform === "linux" && typeof process.getuid === "function" && process.getuid() === 0;
}

/** Electron arguments: the app folder (unless a packaged executable runs), then `extra`. */
function electronArgs(extra = [], { packaged = false } = {}) {
  const args = packaged ? [...extra] : [ROOT, ...extra];
  if (needsNoSandbox() && !args.includes("--no-sandbox")) args.push("--no-sandbox");
  return args;
}

/** Starts the Electron binary from node_modules on this repository. */
function spawnElectron(extra = [], env = {}) {
  const electronPath = require("electron");
  return spawn(electronPath, electronArgs(extra), { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env } });
}

/** The globally installed Playwright (not a project dependency), or exit with a hint. */
function requirePlaywright() {
  try {
    return require("playwright");
  } catch {
    console.error("Playwright is needed for this script: npm i -g playwright (or put it on NODE_PATH).");
    process.exit(1);
  }
}

module.exports = { ROOT, needsNoSandbox, electronArgs, spawnElectron, requirePlaywright };
