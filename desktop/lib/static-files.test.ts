// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lookupStaticFile, mimeTypeFor, resolveStaticPath } from "./static-files.cjs";

describe("resolveStaticPath", () => {
  const root = path.resolve("/srv/out");

  it("maps URL paths inside the root", () => {
    expect(resolveStaticPath(root, "/")).toBe(root);
    expect(resolveStaticPath(root, "/index.html")).toBe(path.join(root, "index.html"));
    expect(resolveStaticPath(root, "/_next/static/chunks/a.js")).toBe(path.join(root, "_next", "static", "chunks", "a.js"));
    expect(resolveStaticPath(root, "/a%20b.txt")).toBe(path.join(root, "a b.txt"));
    expect(resolveStaticPath(root, "//double//slash/./x.css")).toBe(path.join(root, "double", "slash", "x.css"));
  });

  it("refuses everything that could leave the root", () => {
    for (const p of [
      "/../secret",
      "/a/../../secret",
      "/%2e%2e/secret",
      "/%2E%2E%2Fsecret",
      "/..%2f..%2fetc/passwd",
      "/..\\..\\windows",
      "/a%5c..%5c..%5csecret",
      "/C:/Windows/win.ini",
      "/x%00.html",
      "/%E0%A4%A", // malformed escape
    ]) {
      expect(resolveStaticPath(root, p), p).toBeNull();
    }
  });

  it("applies the same rules to Windows paths", () => {
    const winRoot = "C:\\Games\\Idle Gambit\\resources\\app.asar\\out";
    expect(resolveStaticPath(winRoot, "/_next/a.js", path.win32)).toBe(`${winRoot}\\_next\\a.js`);
    expect(resolveStaticPath(winRoot, "/", path.win32)).toBe(winRoot);
    expect(resolveStaticPath(winRoot, "/..\\..\\secret", path.win32)).toBeNull();
    expect(resolveStaticPath(winRoot, "/D:/x", path.win32)).toBeNull();
    expect(resolveStaticPath(winRoot, "/%5c%5cserver%5cshare", path.win32)).toBe(`${winRoot}\\server\\share`);
  });

  it("rejects non-strings", () => {
    expect(resolveStaticPath(root, undefined as unknown as string)).toBeNull();
    expect(resolveStaticPath(undefined as unknown as string, "/")).toBeNull();
  });
});

describe("lookupStaticFile", () => {
  let dir = "";
  let outside = "";

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-static-"));
    outside = `${dir}-secret.txt`;
    fs.writeFileSync(outside, "secret");
    fs.writeFileSync(path.join(dir, "index.html"), "<p>home</p>");
    fs.writeFileSync(path.join(dir, "404.html"), "<p>404</p>");
    fs.writeFileSync(path.join(dir, "_not-found.html"), "<p>nf</p>");
    fs.mkdirSync(path.join(dir, "docs"));
    fs.writeFileSync(path.join(dir, "docs", "index.html"), "<p>docs</p>");
    fs.mkdirSync(path.join(dir, "empty"));
    fs.mkdirSync(path.join(dir, "_next", "static"), { recursive: true });
    fs.writeFileSync(path.join(dir, "_next", "static", "app.js"), "1");
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { force: true });
  });

  it("serves index.html for the root and for folders", () => {
    expect(lookupStaticFile(dir, "/")).toEqual({ file: path.join(dir, "index.html"), status: 200 });
    expect(lookupStaticFile(dir, "/docs/")).toEqual({ file: path.join(dir, "docs", "index.html"), status: 200 });
    expect(lookupStaticFile(dir, "/docs")).toEqual({ file: path.join(dir, "docs", "index.html"), status: 200 });
  });

  it("serves files and extension-less routes", () => {
    expect(lookupStaticFile(dir, "/_next/static/app.js")).toEqual({ file: path.join(dir, "_next", "static", "app.js"), status: 200 });
    expect(lookupStaticFile(dir, "/_not-found")).toEqual({ file: path.join(dir, "_not-found.html"), status: 200 });
  });

  it("answers 404.html with status 404 for missing files, empty folders and traversal", () => {
    const notFound = { file: path.join(dir, "404.html"), status: 404 };
    expect(lookupStaticFile(dir, "/missing.js")).toEqual(notFound);
    expect(lookupStaticFile(dir, "/empty/")).toEqual(notFound);
    expect(lookupStaticFile(dir, `/../${path.basename(outside)}`)).toEqual(notFound);
    expect(lookupStaticFile(dir, `/%2e%2e/${path.basename(outside)}`)).toEqual(notFound);
  });

  it("returns no file when 404.html is missing too", () => {
    expect(lookupStaticFile(path.join(dir, "empty"), "/x")).toEqual({ file: null, status: 404 });
  });
});

describe("mimeTypeFor", () => {
  it("knows the types of a Next static export", () => {
    expect(mimeTypeFor("/a/index.html")).toBe("text/html; charset=utf-8");
    expect(mimeTypeFor("a.JS")).toBe("text/javascript; charset=utf-8");
    expect(mimeTypeFor("a.css")).toBe("text/css; charset=utf-8");
    expect(mimeTypeFor("index.txt")).toBe("text/plain; charset=utf-8");
    expect(mimeTypeFor("favicon.ico")).toBe("image/x-icon");
    expect(mimeTypeFor("font.woff2")).toBe("font/woff2");
    expect(mimeTypeFor("icon.svg")).toBe("image/svg+xml");
    expect(mimeTypeFor("blob.bin")).toBe("application/octet-stream");
    expect(mimeTypeFor("noext")).toBe("application/octet-stream");
  });
});
