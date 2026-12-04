"use strict";
// The download files of a GitHub release (SPEC §11), in one place: what each system's release
// build makes, how electron-builder names it, and the check that the files are there. Used by
// release.cjs (the `desktop:release:*` npm scripts) and release-files.cjs (the list the release
// workflow uploads); release-artifacts.test.ts pins the names. Node only, never packaged.
const fs = require("node:fs");
const path = require("node:path");

const SYSTEMS = Object.freeze(["linux", "win", "mac"]);

/** A download file smaller than this is a broken build (the Electron runtime alone is bigger). */
const MIN_RELEASE_FILE_BYTES = 30 * 1024 * 1024;

const STEAMWORKS = "resources/app.asar.unpacked/node_modules/steamworks.js/dist";
const MAC_RESOURCES = "Idle Gambit.app/Contents/Resources";
const MAC_STEAMWORKS = `${MAC_RESOURCES}/app.asar.unpacked/node_modules/steamworks.js/dist/osx`;

/**
 * One electron-builder run per entry. `artifactName` is an electron-builder file name template
 * (only `${version}` and `${ext}` are used; every target name here is also its file extension); `unpacked` is the app folder electron-builder leaves
 * in release/ (the smoke test and the Steam depots use it); `executable` and `required` are
 * relative to that folder.
 */
const BUILDS = Object.freeze({
  linux: [
    {
      platform: "linux",
      arch: "x64",
      targets: ["AppImage", "tar.gz"],
      artifactName: "Idle-Gambit-${version}-linux-x64.${ext}",
      unpacked: "linux-unpacked",
      executable: "idle-gambit",
      required: ["resources/app.asar", `${STEAMWORKS}/linux64/steamworksjs.linux-x64-gnu.node`, `${STEAMWORKS}/linux64/libsteam_api.so`],
    },
  ],
  win: [
    {
      platform: "win",
      arch: "x64",
      targets: ["zip"],
      artifactName: "Idle-Gambit-${version}-windows-x64.${ext}",
      unpacked: "win-unpacked",
      executable: "Idle Gambit.exe",
      required: [
        "steam_api64.dll",
        "resources/app.asar",
        `${STEAMWORKS}/win64/steamworksjs.win32-x64-msvc.node`,
        `${STEAMWORKS}/win64/steam_api64.dll`,
      ],
    },
  ],
  // Two builds, no universal app: merging the Steam native files into one bundle is untested.
  mac: [
    {
      platform: "mac",
      arch: "arm64",
      targets: ["dmg"],
      artifactName: "Idle-Gambit-${version}-macos-apple-silicon.${ext}",
      unpacked: "mac-arm64",
      executable: "Idle Gambit.app/Contents/MacOS/Idle Gambit",
      required: [
        `${MAC_RESOURCES}/app.asar`,
        `${MAC_RESOURCES}/icon.icns`,
        `${MAC_STEAMWORKS}/steamworksjs.darwin-arm64.node`,
        `${MAC_STEAMWORKS}/libsteam_api.dylib`,
      ],
    },
    {
      platform: "mac",
      arch: "x64",
      targets: ["dmg"],
      artifactName: "Idle-Gambit-${version}-macos-intel.${ext}",
      unpacked: "mac",
      executable: "Idle Gambit.app/Contents/MacOS/Idle Gambit",
      required: [
        `${MAC_RESOURCES}/app.asar`,
        `${MAC_RESOURCES}/icon.icns`,
        `${MAC_STEAMWORKS}/steamworksjs.darwin-x64.node`,
        `${MAC_STEAMWORKS}/libsteam_api.dylib`,
      ],
    },
  ],
});

/**
 * @typedef {object} ReleaseBuild
 * @property {"linux" | "win" | "mac"} platform
 * @property {"x64" | "arm64"} arch
 * @property {string[]} targets
 * @property {string} artifactName
 * @property {string} unpacked
 * @property {string} executable
 * @property {string[]} required
 */

/**
 * The system name for a command-line argument, or null.
 * @param {unknown} arg
 * @returns {"linux" | "win" | "mac" | null}
 */
function parseSystem(arg) {
  return arg === "linux" || arg === "win" || arg === "mac" ? arg : null;
}

/**
 * The electron-builder runs for a system (copies). Throws on an unknown system.
 * @param {string} system
 * @returns {ReleaseBuild[]}
 */
function releaseBuilds(system) {
  const known = parseSystem(system);
  if (known === null) throw new Error(`Unknown system "${system}": expected one of ${SYSTEMS.join(", ")}`);
  return BUILDS[known].map((build) => ({ ...build, targets: [...build.targets], required: [...build.required] }));
}

/** Expands an artifactName template the way electron-builder does for `${version}` and `${ext}`. */
function expandArtifactName(pattern, { version, ext }) {
  return pattern.replace(/\$\{([^}]+)\}/g, (_match, macro) => {
    if (macro === "version") return version;
    if (macro === "ext") return ext;
    throw new Error(`Unsupported macro \${${macro}} in "${pattern}"`);
  });
}

/** The download file names of a system for a version, in build order. */
function releaseFileNames(system, version) {
  return releaseBuilds(system).flatMap((build) =>
    build.targets.map((target) => expandArtifactName(build.artifactName, { version, ext: target })),
  );
}

/**
 * Checks the download files of a system in `dir`. Returns `{ files, problems }`: the absolute
 * paths in build order, and one sentence per missing or too small file (empty when all is well).
 * `sizeOf(file)` returns the size in bytes or null when the file does not exist.
 */
function checkReleaseFiles(system, version, dir, sizeOf = fileSize) {
  const files = releaseFileNames(system, version).map((name) => path.resolve(dir, name));
  const problems = [];
  for (const file of files) {
    const size = sizeOf(file);
    if (size === null) {
      problems.push(`missing: ${file}`);
    } else if (size < MIN_RELEASE_FILE_BYTES) {
      problems.push(`too small: ${file} is ${size} bytes, expected at least ${MIN_RELEASE_FILE_BYTES} bytes (30 MB)`);
    }
  }
  return { files, problems };
}

/** Size of a regular file in bytes, or null when there is none. */
function fileSize(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() ? stat.size : null;
  } catch {
    return null;
  }
}

module.exports = {
  SYSTEMS,
  MIN_RELEASE_FILE_BYTES,
  parseSystem,
  releaseBuilds,
  expandArtifactName,
  releaseFileNames,
  checkReleaseFiles,
  fileSize,
};
