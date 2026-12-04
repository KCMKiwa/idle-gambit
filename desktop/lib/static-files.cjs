"use strict";
// Maps `app://game/<path>` requests onto files in the static export (`out/`). Pure path logic in
// `resolveStaticPath` (no file access, so it is easy to test for traversal), file lookup with the
// index.html / `.html` / 404 rules in `lookupStaticFile`.
const fs = require("node:fs");
const path = require("node:path");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  // React Server Component payloads of the static export.
  ".txt": "text/plain; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
};

/** Content type for a file name; unknown extensions are served as bytes. */
function mimeTypeFor(file) {
  return MIME_TYPES[path.extname(String(file)).toLowerCase()] || "application/octet-stream";
}

/**
 * Absolute path of a URL pathname inside `root`, or null when the path is malformed or would
 * leave `root` (`..`, encoded `%2e%2e`, backslashes, drive letters, NUL bytes). `pathImpl` is
 * only a parameter so tests can check Windows path rules on any OS.
 */
function resolveStaticPath(root, pathname, pathImpl = path) {
  if (typeof root !== "string" || typeof pathname !== "string") return null;
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  // Both separators count, so "..\\" cannot slip through on Windows.
  const segments = decoded.split(/[\\/]+/).filter((s) => s !== "" && s !== ".");
  if (segments.some((s) => s === ".." || s.includes(":"))) return null;
  const base = pathImpl.resolve(root);
  const target = pathImpl.resolve(base, ...segments);
  const rel = pathImpl.relative(base, target);
  if (rel === "") return base;
  if (rel === ".." || rel.startsWith(`..${pathImpl.sep}`) || pathImpl.isAbsolute(rel)) return null;
  return target;
}

function statOf(file) {
  try {
    return fs.statSync(file);
  } catch {
    return null;
  }
}

function isFile(file) {
  return statOf(file)?.isFile() === true;
}

/**
 * The file to serve for a URL pathname: the file itself, `index.html` for `/` and directories,
 * `<path>.html` for extension-less routes (Next writes `/_not-found` as `_not-found.html`), and
 * otherwise `404.html` with status 404. `file` is null only when even `404.html` is missing.
 */
function lookupStaticFile(root, pathname) {
  const target = resolveStaticPath(root, pathname);
  if (target !== null) {
    const stat = statOf(target);
    if (stat?.isFile()) return { file: target, status: 200 };
    if (stat?.isDirectory()) {
      const index = path.join(target, "index.html");
      if (isFile(index)) return { file: index, status: 200 };
    } else if (path.extname(target) === "" && isFile(`${target}.html`)) {
      return { file: `${target}.html`, status: 200 };
    }
  }
  const notFound = path.join(path.resolve(root), "404.html");
  return { file: isFile(notFound) ? notFound : null, status: 404 };
}

module.exports = { MIME_TYPES, mimeTypeFor, resolveStaticPath, lookupStaticFile };
