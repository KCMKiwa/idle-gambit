// @vitest-environment node
import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import {
  MIN_RELEASE_FILE_BYTES,
  SYSTEMS,
  checkReleaseFiles,
  expandArtifactName,
  parseSystem,
  releaseBuilds,
  releaseFileNames,
} from "./release-artifacts.cjs";

describe("release file names (the contract with the release workflow)", () => {
  it("names every download file exactly", () => {
    expect(releaseFileNames("linux", "2.0.0")).toEqual([
      "Idle-Gambit-2.0.0-linux-x64.AppImage",
      "Idle-Gambit-2.0.0-linux-x64.tar.gz",
    ]);
    expect(releaseFileNames("win", "2.0.0")).toEqual(["Idle-Gambit-2.0.0-windows-x64.zip"]);
    expect(releaseFileNames("mac", "2.0.0")).toEqual([
      "Idle-Gambit-2.0.0-macos-apple-silicon.dmg",
      "Idle-Gambit-2.0.0-macos-intel.dmg",
    ]);
  });

  it("uses names GitHub keeps as they are (no spaces or other characters it rewrites)", () => {
    for (const system of SYSTEMS) {
      for (const name of releaseFileNames(system, packageJson.version)) expect(name).toMatch(/^[0-9A-Za-z._-]+$/);
    }
  });

  it("builds macOS twice, arm64 and x64, into the unpacked folders electron-builder uses", () => {
    expect(releaseBuilds("mac").map((b) => [b.arch, b.unpacked])).toEqual([
      ["arm64", "mac-arm64"],
      ["x64", "mac"],
    ]);
    expect(releaseBuilds("linux").map((b) => [b.arch, b.unpacked, b.executable])).toEqual([["x64", "linux-unpacked", "idle-gambit"]]);
    expect(releaseBuilds("win").map((b) => [b.arch, b.unpacked, b.executable])).toEqual([["x64", "win-unpacked", "Idle Gambit.exe"]]);
  });

  it("keeps the Steam native files of the right architecture in each build", () => {
    expect(releaseBuilds("win")[0].required).toContain("steam_api64.dll");
    const [arm64, x64] = releaseBuilds("mac");
    expect(arm64.required.some((f) => f.endsWith("steamworksjs.darwin-arm64.node"))).toBe(true);
    expect(x64.required.some((f) => f.endsWith("steamworksjs.darwin-x64.node"))).toBe(true);
    expect(releaseBuilds("linux")[0].required.some((f) => f.endsWith("libsteam_api.so"))).toBe(true);
  });

  it("hands out copies", () => {
    releaseBuilds("linux")[0].targets.push("deb");
    expect(releaseBuilds("linux")[0].targets).toEqual(["AppImage", "tar.gz"]);
  });

  it("rejects unknown systems", () => {
    expect(parseSystem("mac")).toBe("mac");
    expect(parseSystem("windows")).toBeNull();
    expect(parseSystem(undefined)).toBeNull();
    expect(() => releaseBuilds("darwin")).toThrow(/expected one of linux, win, mac/);
  });

  it("expands only the macros it knows", () => {
    expect(expandArtifactName("A-${version}.${ext}", { version: "2.0.0", ext: "zip" })).toBe("A-2.0.0.zip");
    expect(() => expandArtifactName("A-${arch}.${ext}", { version: "2.0.0", ext: "zip" })).toThrow(/\$\{arch\}/);
  });
});

describe("checkReleaseFiles", () => {
  const dir = "/rel";
  const sizes = (map: Record<string, number>) => (file: string) => map[file] ?? null;

  it("lists the absolute paths when every file is there and big enough", () => {
    const big = MIN_RELEASE_FILE_BYTES;
    const result = checkReleaseFiles("mac", "2.0.0", dir, sizes({
      "/rel/Idle-Gambit-2.0.0-macos-apple-silicon.dmg": big,
      "/rel/Idle-Gambit-2.0.0-macos-intel.dmg": big + 1,
    }));
    expect(result.problems).toEqual([]);
    expect(result.files).toEqual(["/rel/Idle-Gambit-2.0.0-macos-apple-silicon.dmg", "/rel/Idle-Gambit-2.0.0-macos-intel.dmg"]);
  });

  it("names each missing or too small file with the expected size", () => {
    const result = checkReleaseFiles("linux", "2.0.0", dir, sizes({ "/rel/Idle-Gambit-2.0.0-linux-x64.tar.gz": 1234 }));
    expect(result.problems).toEqual([
      "missing: /rel/Idle-Gambit-2.0.0-linux-x64.AppImage",
      `too small: /rel/Idle-Gambit-2.0.0-linux-x64.tar.gz is 1234 bytes, expected at least ${MIN_RELEASE_FILE_BYTES} bytes (30 MB)`,
    ]);
  });

  it("uses 30 MB as the lower bound", () => {
    expect(MIN_RELEASE_FILE_BYTES).toBe(30 * 1024 * 1024);
  });
});

describe("package.json", () => {
  it("is the version of the next release (shown in the game through the desktop bridge)", () => {
    expect(packageJson.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("keeps the shared packaging settings and an explicit ad-hoc signature without notarisation for macOS", () => {
    const build = packageJson.build;
    expect(build.asar).toBe(true);
    expect(build.asarUnpack).toEqual(["node_modules/steamworks.js/dist/**/*"]);
    expect(build.npmRebuild).toBe(false);
    expect(build.publish).toBeNull();
    expect(build.mac.identity).toBe("-");
    expect(build.mac.hardenedRuntime).toBe(false);
    expect(build.mac.notarize).toBe(false);
    // A platform's own `files` list replaces the shared one instead of adding to it (electron-builder
    // 26): the whole repository would end up in app.asar.
    for (const platform of [build.mac, build.win, build.linux]) expect(platform).not.toHaveProperty("files");
    // The depot builds (`desktop:dist*`) stay unpacked folders.
    expect(build.win.target).toEqual([{ target: "dir", arch: ["x64"] }]);
    expect(build.linux.target).toEqual([{ target: "dir", arch: ["x64"] }]);
  });
});
