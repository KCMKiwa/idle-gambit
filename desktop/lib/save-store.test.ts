// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readTextSync, writeFileAtomicSync } from "./atomic-file.cjs";
import { MAX_SAVE_BYTES, createSaveStore, isJsonObject, isSaveText, isVersion3 } from "./save-store.cjs";

let tmp = "";

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-saves-"));
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

const save = (insight: number) => JSON.stringify({ version: 1, insight });

describe("writeFileAtomicSync", () => {
  it("creates the folder, writes the file and leaves no temp files", () => {
    const file = path.join(tmp, "a", "b", "data.json");
    writeFileAtomicSync(file, "one");
    writeFileAtomicSync(file, "two");
    expect(readTextSync(file)).toBe("two");
    expect(fs.readdirSync(path.dirname(file))).toEqual(["data.json"]);
  });

  it("throws and cleans up when the target cannot be replaced", () => {
    const target = path.join(tmp, "folder.json");
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, "keep"), "x");
    expect(() => writeFileAtomicSync(target, "data")).toThrow();
    expect(fs.readdirSync(tmp)).toEqual(["folder.json"]);
  });

  it("readTextSync gives null for missing files", () => {
    expect(readTextSync(path.join(tmp, "nope.json"))).toBeNull();
  });
});

describe("createSaveStore", () => {
  it("has no save at first", () => {
    const store = createSaveStore(path.join(tmp, "saves"));
    expect(store.read()).toBeNull();
    expect(store.file).toBe(path.join(tmp, "saves", "save.json"));
  });

  it("writes save.json and keeps the previous save as save.bak.json", () => {
    const store = createSaveStore(path.join(tmp, "saves"));
    expect(store.write(save(1))).toBe(true);
    expect(fs.existsSync(store.backupFile)).toBe(false);
    expect(store.write(save(2))).toBe(true);
    expect(store.write(save(3))).toBe(true);
    expect(readTextSync(store.file)).toBe(save(3));
    expect(readTextSync(store.backupFile)).toBe(save(2));
    expect(store.read()).toBe(save(3));
    expect(fs.readdirSync(store.dir).sort()).toEqual(["save.bak.json", "save.json"]);
  });

  it("falls back to the backup when save.json is corrupt or missing", () => {
    const store = createSaveStore(tmp);
    store.write(save(1));
    store.write(save(2));
    fs.writeFileSync(store.file, '{"version":1,"insi');
    expect(store.read()).toBe(save(1));
    fs.writeFileSync(store.file, "[1,2]");
    expect(store.read()).toBe(save(1));
    fs.rmSync(store.file);
    expect(store.read()).toBe(save(1));
  });

  it("returns the unreadable main text when there is no good backup", () => {
    const store = createSaveStore(tmp);
    fs.writeFileSync(store.file, "garbage");
    expect(store.read()).toBe("garbage");
    fs.writeFileSync(store.backupFile, "also garbage");
    expect(store.read()).toBe("garbage");
  });

  it("does not let a corrupt save.json overwrite a good backup", () => {
    const store = createSaveStore(tmp);
    store.write(save(1));
    store.write(save(2));
    fs.writeFileSync(store.file, "garbage");
    expect(store.write(save(3))).toBe(true);
    expect(readTextSync(store.backupFile)).toBe(save(1));
    expect(store.read()).toBe(save(3));
  });

  it("refuses empty, oversized and non-string saves", () => {
    const store = createSaveStore(tmp);
    expect(store.write("")).toBe(false);
    expect(store.write("x".repeat(MAX_SAVE_BYTES + 1))).toBe(false);
    expect(store.write(42 as unknown as string)).toBe(false);
    expect(store.write(null as unknown as string)).toBe(false);
    expect(fs.readdirSync(tmp)).toEqual([]);
  });

  it("returns false when the folder cannot be created", () => {
    const blocker = path.join(tmp, "blocker");
    fs.writeFileSync(blocker, "a file, not a folder");
    const store = createSaveStore(path.join(blocker, "saves"));
    expect(store.write(save(1))).toBe(false);
    expect(store.backupUnreadable("x")).toBe(false);
    expect(store.read()).toBeNull();
  });

  it("keeps a copy of an unreadable save", () => {
    const store = createSaveStore(tmp);
    expect(store.backupUnreadable("not a save")).toBe(true);
    expect(readTextSync(store.unreadableFile)).toBe("not a save");
    expect(store.backupUnreadable("")).toBe(false);
    expect(fs.existsSync(store.v3File)).toBe(false);
  });

  it("files a version 3 save as save.v3.json, apart from other unreadable saves", () => {
    const store = createSaveStore(tmp);
    const v3 = JSON.stringify({ version: 3, gold: 12 });
    expect(store.backupUnreadable(v3)).toBe(true);
    expect(readTextSync(store.v3File)).toBe(v3);
    expect(fs.existsSync(store.unreadableFile)).toBe(false);
    // A later version 2 save goes to save.unreadable.json and leaves the version 3 copy alone.
    expect(store.backupUnreadable(save(2))).toBe(true);
    expect(readTextSync(store.unreadableFile)).toBe(save(2));
    expect(readTextSync(store.v3File)).toBe(v3);
  });
});

describe("validation helpers", () => {
  it("isSaveText", () => {
    expect(isSaveText("{}")).toBe(true);
    expect(isSaveText("")).toBe(false);
    expect(isSaveText(undefined)).toBe(false);
    // Multi-byte characters count in bytes.
    expect(isSaveText("é".repeat(MAX_SAVE_BYTES / 2))).toBe(true);
    expect(isSaveText("é".repeat(MAX_SAVE_BYTES / 2 + 1))).toBe(false);
  });

  it("isVersion3", () => {
    expect(isVersion3('{"version":3}')).toBe(true);
    expect(isVersion3('{"version":4}')).toBe(false);
    expect(isVersion3('{"version":"3"}')).toBe(false);
    expect(isVersion3("[3]")).toBe(false);
    expect(isVersion3("{")).toBe(false);
  });

  it("isJsonObject", () => {
    expect(isJsonObject('{"a":1}')).toBe(true);
    expect(isJsonObject("[]")).toBe(false);
    expect(isJsonObject("null")).toBe(false);
    expect(isJsonObject("1")).toBe(false);
    expect(isJsonObject("{")).toBe(false);
    expect(isJsonObject(null)).toBe(false);
  });
});
