"use strict";
// node desktop/scripts/release-files.cjs <linux|win|mac>
// Prints the absolute paths of a system's download files in release/ (the files the release
// workflow uploads), one per line. Exits with 1 and says which file is missing or smaller than
// 30 MB when any is. Names: release-artifacts.cjs; version: package.json.
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./shared.cjs");
const { SYSTEMS, checkReleaseFiles, parseSystem } = require("./release-artifacts.cjs");

const system = parseSystem(process.argv[2]);
if (system === null) {
  console.error(`usage: node desktop/scripts/release-files.cjs <${SYSTEMS.join("|")}> (got "${process.argv[2] ?? ""}")`);
  process.exit(2);
}
const version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const { files, problems } = checkReleaseFiles(system, version, path.join(ROOT, "release"));
if (problems.length > 0) {
  console.error(`release-files: the ${system} download files for version ${version} are not ready (run npm run desktop:release:${system}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
for (const file of files) console.log(file);
