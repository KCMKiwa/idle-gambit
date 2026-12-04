"use strict";
// Helpers for the desktop npm scripts (Node only, never packaged).
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");

function readProcFlag(file) {
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    return null;
  }
}

/**
 * Why Chromium's sandbox cannot start on this Linux machine, or null (also on Windows and macOS,
 * where the sandbox needs nothing). It refuses to run as root, and without a setuid-root
 * chrome-sandbox it needs unprivileged user namespaces, which Ubuntu 23.10+ (AppArmor) and some
 * Debian kernels switch off.
 */
function noSandboxReason() {
  if (process.platform !== "linux") return null;
  if (typeof process.getuid === "function" && process.getuid() === 0) return "running as root";
  if (readProcFlag("/proc/sys/kernel/apparmor_restrict_unprivileged_userns") === "1") {
    return "AppArmor restricts unprivileged user namespaces (kernel.apparmor_restrict_unprivileged_userns=1)";
  }
  if (readProcFlag("/proc/sys/kernel/unprivileged_userns_clone") === "0") {
    return "unprivileged user namespaces are off (kernel.unprivileged_userns_clone=0)";
  }
  return null;
}

/** True when Electron must be started with --no-sandbox here (see noSandboxReason). */
function needsNoSandbox() {
  return noSandboxReason() !== null;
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

/** Playwright (not a project dependency: installed globally or with --no-save), or exit with a hint. */
function requirePlaywright() {
  try {
    return require("playwright");
  } catch {
    console.error("Playwright is needed for this script: npm install --no-save playwright, or npm i -g playwright (then put it on NODE_PATH).");
    process.exit(1);
  }
}

module.exports = { ROOT, noSandboxReason, needsNoSandbox, electronArgs, spawnElectron, requirePlaywright };
