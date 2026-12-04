"use strict";
// npm run desktop:release:<linux|win|mac> — the download files of a GitHub release (SPEC §11),
// after `npm run desktop:build` (the npm script runs it first). Names and contents come from
// release-artifacts.cjs; the shared electron-builder settings from package.json "build".
//
//   linux  release/Idle-Gambit-<version>-linux-x64.AppImage and .tar.gz   (+ release/linux-unpacked/)
//   win    release/Idle-Gambit-<version>-windows-x64.zip                  (+ release/win-unpacked/)
//   mac    release/Idle-Gambit-<version>-macos-apple-silicon.dmg          (+ release/mac-arm64/)
//          release/Idle-Gambit-<version>-macos-intel.dmg                  (+ release/mac/)
//
// The unpacked folders stay in release/ for the smoke test. Nothing is code-signed except the
// macOS app, which gets an ad-hoc signature (package.json build.mac.identity "-"; Apple Silicon
// refuses unsigned code) and is not notarised. A macOS build needs macOS (hdiutil, codesign): on
// another system this script only packs the unpacked apps as a configuration check and fails.
// After the build it checks every file and, on macOS, the signature and the architectures.
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./shared.cjs");
const { checkReleaseFiles, parseSystem, releaseBuilds } = require("./release-artifacts.cjs");

const RELEASE_DIR = path.join(ROOT, "release");
const PLATFORM_NAMES = { linux: "LINUX", win: "WINDOWS", mac: "MAC" };
const MACHO_ARCH = { arm64: "arm64", x64: "x86_64" };

function log(message) {
  console.log(`[release] ${message}`);
}

function fail(message) {
  console.error(`[release] FAILED: ${message}`);
  process.exit(1);
}

/** Runs a command; returns { status, output } (stdout + stderr). */
function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.error) return { status: null, output: String(result.error.message) };
  return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim() };
}

/** Problems with the unpacked app folder of one build (missing executable or native files). */
function checkUnpacked(build) {
  const dir = path.join(RELEASE_DIR, build.unpacked);
  return [build.executable, ...build.required]
    .map((file) => path.join(dir, file))
    .filter((file) => !fs.existsSync(file))
    .map((file) => `missing in the unpacked app: ${file}`);
}

/**
 * macOS only: the app is validly signed (ad-hoc expected), the executable has the build's
 * architecture, and the Steam native files of that architecture are signed too (dlopen refuses
 * unsigned code on Apple Silicon; steam.cjs would then run without Steam).
 */
function checkMacApp(build) {
  const problems = [];
  const appPath = path.join(RELEASE_DIR, build.unpacked, "Idle Gambit.app");
  const verify = run("codesign", ["--verify", "--deep", "--strict", "--verbose=2", appPath]);
  if (verify.status !== 0) problems.push(`codesign --verify failed for ${appPath} (exit ${verify.status}): ${verify.output}`);
  const display = run("codesign", ["--display", "--verbose=2", appPath]);
  const signature = /^Signature=(.*)$/m.exec(display.output);
  log(`${build.arch}: signature ${signature ? signature[1] : "unknown"}`);
  if (display.status !== 0) {
    problems.push(`codesign --display failed for ${appPath} (exit ${display.status}): ${display.output}`);
  } else if (!signature || signature[1] !== "adhoc") {
    log(`warning: expected an ad-hoc signature, found ${signature ? signature[1] : "none"}:\n${display.output}`);
  }
  const executable = path.join(RELEASE_DIR, build.unpacked, build.executable);
  const archs = run("lipo", ["-archs", executable]);
  const expected = MACHO_ARCH[build.arch];
  if (archs.status !== 0 || !archs.output.split(/\s+/).includes(expected)) {
    problems.push(`${executable} should contain ${expected}, lipo -archs says: ${archs.output || `exit ${archs.status}`}`);
  }
  for (const file of build.required.filter((f) => f.endsWith(".node") || f.endsWith(".dylib"))) {
    const full = path.join(RELEASE_DIR, build.unpacked, file);
    const native = run("codesign", ["--verify", "--strict", "--verbose=2", full]);
    if (native.status !== 0) problems.push(`codesign --verify failed for ${full} (exit ${native.status}): ${native.output}`);
  }
  return problems;
}

async function main() {
  const system = parseSystem(process.argv[2]);
  if (system === null) fail(`usage: node desktop/scripts/release.cjs <linux|win|mac> (got "${process.argv[2] ?? ""}")`);
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
  if (!fs.existsSync(path.join(ROOT, "out", "index.html"))) fail("out/index.html is missing: run `npm run desktop:build` first.");

  const macOnOtherSystem = system === "mac" && process.platform !== "darwin";
  const builds = releaseBuilds(system);
  const { build, Platform, Arch } = require("electron-builder");

  // Old download files of this version must not survive a failed build.
  for (const file of checkReleaseFiles(system, version, RELEASE_DIR).files) fs.rmSync(file, { force: true });

  if (system === "mac") {
    // electron-builder skips all macOS signing on pull-request builds (GITHUB_BASE_REF set) unless
    // this is true; the identity is the ad-hoc "-", so no certificate or secret is involved.
    process.env.CSC_FOR_PULL_REQUEST = "true";
  }

  for (const entry of builds) {
    const targets = macOnOtherSystem ? ["dir"] : entry.targets;
    log(`${system} ${entry.arch}: ${targets.join(", ")} (version ${version})`);
    await build({
      projectDir: ROOT,
      targets: Platform[PLATFORM_NAMES[system]].createTarget(targets, Arch[entry.arch]),
      config: { [entry.platform]: { artifactName: entry.artifactName } },
      publish: "never",
    });
  }

  const problems = builds.flatMap(checkUnpacked);
  if (macOnOtherSystem) {
    if (problems.length > 0) fail(problems.join("\n  "));
    fail(
      `the macOS download files need macOS (hdiutil for the DMG, codesign for the ad-hoc signature); this is ${process.platform}. ` +
        `Only the unsigned unpacked apps were built as a configuration check (${builds.map((b) => `release/${b.unpacked}/`).join(", ")}); they will not start on Apple Silicon.`,
    );
  }
  if (system === "mac") problems.push(...builds.flatMap(checkMacApp));
  const files = checkReleaseFiles(system, version, RELEASE_DIR);
  problems.push(...files.problems);
  if (problems.length > 0) fail(`\n  ${problems.join("\n  ")}`);
  for (const file of files.files) log(`ok ${file} (${(fs.statSync(file).size / 1024 / 1024).toFixed(1)} MB)`);
  log(`unpacked: ${builds.map((b) => path.join(RELEASE_DIR, b.unpacked, b.executable)).join(", ")}`);
}

main().catch((err) => fail(err && err.stack ? err.stack : String(err)));
