"use strict";
// Store screenshots for the Steam page (steam/README.md, section 9), version 4.1: the Stage (three
// columns: the run, the board, the shop; the league felt; the drama of SPEC §16.4). Seven scenes at
// 1920×1080. Not part of npm run check.
//
//   npm run desktop:build        # writes out/ (once; the script stops if out/index.html is missing)
//   xvfb-run -a -s "-screen 0 1920x1080x24" node steam/scripts/screenshots.cjs
//   ... node steam/scripts/screenshots.cjs 02 05   # only the scenes whose file name starts with these
//
// Needs Playwright with its Electron support (`require("playwright")`, global install; not a
// project dependency) and the dev dependency `typescript` (the saves are built with the game's own
// simulation in src/lib/factory). --no-sandbox is added automatically when running as root on Linux.
//
// How: the game's own simulation (src/lib/factory/simulate.ts, the active player) is run once and
// sampled at the moments the scenes need (the first game, each league, the last stretch before a
// gate), so every save is a state a real player reaches. Each sample is made ready to load (intro
// and tutorial done, every tip seen, no fight open, clocks moved so `lastSeen` = now, so no "while
// you were away" card; the achievements its progress implies already earned, so no toast pops),
// written to `<temp user data>/saves/save.json`, and the app is launched on it with the window
// content at exactly 1920×1080 (the shell zooms the 1280×720 stage ×1.5, SPEC §11). The scene plays
// its way to the moment with the mouse and the keys a player uses (hits and sweeps on the board,
// C to challenge, Space to parry, T for the Opening Tree) and saves
// `steam/store/screenshots/<scene>.png`. Captures come from the window itself
// (`webContents.capturePage()`): the real device pixels, CRT filter included.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, electronArgs, requirePlaywright } = require("../../desktop/scripts/shared.cjs");

const OUT_DIR = path.join(ROOT, "steam", "store", "screenshots");
const WIDTH = 1920;
const HEIGHT = 1080;
/** The layout's stage (desktop/lib/window-zoom.cjs): 1920×1080 shows it at ×1.5. */
const STAGE = { width: 1280, height: 720 };
const SCENE_TIMEOUT_MS = 90_000;
const STEP_TIMEOUT_MS = 20_000;
/** Toasts stay 4 s each; a prepared save should raise none. */
const TOAST_WAIT_MS = 30_000;

function log(message) {
  console.log(`[screenshots] ${message}`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Polls `fn` until it returns `true`; any other value is kept as the reason for a timeout. */
async function poll(fn, what, timeout = STEP_TIMEOUT_MS) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    last = await fn();
    if (last === true) return true;
    await sleep(50);
  }
  throw new Error(`timed out waiting for ${what} (last value: ${JSON.stringify(last)})`);
}

/** The width and height stored in a PNG's IHDR chunk. */
function pngSize(file) {
  const buf = fs.readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

/**
 * The game's TypeScript modules (src/lib/factory) through a transpile-on-require
 * hook that also resolves the `@/` path alias.
 */
function loadGame() {
  const ts = require("typescript");
  const Module = require("node:module");
  const resolve = Module._resolveFilename;
  Module._resolveFilename = function (request, parent, ...rest) {
    const mapped = request.startsWith("@/") ? path.join(ROOT, "src", request.slice(2)) : request;
    return resolve.call(this, mapped, parent, ...rest);
  };
  const previous = require.extensions[".ts"];
  require.extensions[".ts"] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    module._compile(outputText, filename);
  };
  try {
    return {
      factory: require(path.join(ROOT, "src", "lib", "factory", "index.ts")),
      sim: require(path.join(ROOT, "src", "lib", "factory", "simulate.ts")),
    };
  } finally {
    Module._resolveFilename = resolve;
    if (previous) require.extensions[".ts"] = previous;
    else delete require.extensions[".ts"];
  }
}

// ---------------------------------------------------------------------------------- the app

/** Starts the app and waits for the title screen. */
async function launch(electron, userData, problems) {
  const app = await electron.launch({
    executablePath: require("electron"),
    args: electronArgs(),
    env: { ...process.env, IDLE_GAMBIT_USER_DATA: userData },
    timeout: 60_000,
  });
  const page = await app.firstWindow({ timeout: STEP_TIMEOUT_MS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console error: ${msg.text()}`);
  });
  page.on("pageerror", (err) => problems.push(`page error: ${err.message}`));
  await page.getByRole("region", { name: "Title screen" }).waitFor();
  return { app, page };
}

/**
 * Window content WIDTH × HEIGHT, zoomed ×1.5 by the shell so the page lays out on the 1280×720
 * stage (window.json already asks for the size; this makes sure). On an X screen of exactly
 * 1920×1080 without a window manager, Chromium keeps a window one pixel smaller than the screen;
 * the window is then made one pixel wider (still ×1.5: the height decides) and the capture is
 * the 1920×1080 rectangle from its top-left corner.
 */
async function sizeWindow(app, page) {
  const state = async () => {
    const shell = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return { content: win.getContentSize(), zoom: win.webContents.getZoomFactor() };
    });
    const inner = await page.evaluate(() => [window.innerWidth, window.innerHeight]);
    return { ...shell, inner };
  };
  const fits = (s, width) =>
    s.content[0] === width &&
    s.content[1] === HEIGHT &&
    s.zoom === HEIGHT / STAGE.height &&
    Math.abs(s.inner[0] - width / s.zoom) < 1 &&
    s.inner[1] === STAGE.height;
  let last = null;
  for (const width of [WIDTH, WIDTH + 1]) {
    await app.evaluate(({ BrowserWindow }, size) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win.isFullScreen()) win.setFullScreen(false);
      if (win.isMaximized()) win.unmaximize();
      win.setContentSize(size.width, size.height);
      win.setPosition(0, 0);
    }, { width, height: HEIGHT });
    try {
      // The X server may shrink the window again right after the resize: it has to stay put.
      await poll(
        async () => {
          last = await state();
          if (!fits(last, width)) return last;
          await sleep(800);
          last = await state();
          return fits(last, width) ? true : last;
        },
        `a ${width}×${HEIGHT} window at ×1.5`,
        4_000,
      );
      return width === WIDTH ? "window" : "window 1 px wider";
    } catch {
      // Next size.
    }
  }
  throw new Error(`no ${WIDTH}×${HEIGHT} window at ×1.5 (last: ${JSON.stringify(last)})`);
}

const CAPTURE_RECT = { x: 0, y: 0, width: WIDTH, height: HEIGHT };

/** The window content (its top-left WIDTH × HEIGHT) as a PNG, in device pixels. */
async function capture(app, file) {
  const png = await app.evaluate(
    async ({ BrowserWindow }, rect) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage(rect)).toPNG().toString("base64"),
    CAPTURE_RECT,
  );
  fs.writeFileSync(file, Buffer.from(png, "base64"));
}

async function closeApp(app) {
  const exited = new Promise((resolve) => app.process().once("exit", resolve));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => {});
  await Promise.race([exited, sleep(15_000)]);
  await app.close().catch(() => {});
}

// ---------------------------------------------------------------------------------- page helpers

/** Mouse parked on the empty top-left corner of the stage, so no hover state shows. */
async function parkMouse(page) {
  await page.mouse.move(2, 2);
}

/** No toast on screen for a moment; lists any that appeared (a prepared save should raise none). */
async function waitForNoToasts(page, seen) {
  const toasts = page.getByTestId("toast");
  const deadline = Date.now() + TOAST_WAIT_MS;
  let quietSince = null;
  while (Date.now() < deadline) {
    const texts = await toasts.allInnerTexts();
    for (const t of texts) seen.add(t.replace(/\s+/g, " ").trim());
    if (texts.length === 0) {
      quietSince ??= Date.now();
      if (Date.now() - quietSince >= 600) return;
    } else {
      quietSince = null;
    }
    await sleep(100);
  }
  throw new Error(`toasts still on screen after ${TOAST_WAIT_MS / 1000} s: ${[...seen].join(" | ")}`);
}

/** Only `allowed` dialogs may be open (by accessible name); none when empty. */
async function checkDialogs(page, allowed) {
  const names = await page
    .locator('[role="dialog"]')
    .evaluateAll((els) => els.map((el) => document.getElementById(el.getAttribute("aria-labelledby") ?? "")?.textContent ?? "?"));
  const extra = names.filter((n) => !allowed.includes(n));
  if (extra.length > 0 || names.length !== allowed.length) {
    throw new Error(`expected dialogs [${allowed.join(", ")}], found [${names.join(", ")}]`);
  }
}

// ---------------------------------------------------------------------------------- saves

/**
 * Plausible states from the game's own simulation (`src/lib/factory/simulate.ts`, the active
 * player, default seed), sampled every 2 s of play outside boss fights: the first game, the middle
 * of leagues, and the last stretch before the gates of Pete's Park (late0), the Club Ladder
 * (late2) and the Champion (late7). Run once per invocation (about ten seconds) and shared.
 */
let simCache = null;
function simStates(lib) {
  if (simCache) return simCache;
  const { factory: F, sim: S } = lib;
  const at = {};
  const keep = (key, s) => {
    if (!(key in at)) at[key] = JSON.parse(F.serialize(s));
  };
  const mid = (league) => (F.LEAGUES[league].start + F.LEAGUES[league].gate) / 2;
  const started = Date.now();
  S.simulate(S.ACTIVE_PLAYER, {
    sampleS: 2,
    onSample: (t, s) => {
      if (s.boss.fight) return;
      if (s.league === 0 && s.mates >= 3) keep("early0", s);
      if (s.league === 2 && s.mates >= mid(2)) keep("mid2", s);
      if (s.league === 4 && s.mates >= mid(4)) keep("mid4", s);
      if (s.league === 6 && s.mates >= mid(6)) keep("mid6", s);
      // The last sample of a league: the simulated player challenges as soon as the gate is
      // reached, so this is the stretch just before it (a scene moves the counter onto the gate).
      if (s.league === 2) at.late2 = JSON.parse(F.serialize(s));
      if (s.league === 7) at.late7 = JSON.parse(F.serialize(s));
    },
  });
  const missing = ["early0", "mid2", "mid4", "mid6", "late2", "late7"].filter((k) => !(k in at));
  if (missing.length > 0) throw new Error(`the simulation never reached: ${missing.join(", ")}`);
  log(`simulation sampled in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  simCache = at;
  return at;
}

/** Adds `d` ms to every timestamp of a saved state (fields ending in At / Until). */
function shiftTimes(obj, d) {
  if (Array.isArray(obj)) {
    for (const v of obj) shiftTimes(v, d);
    return;
  }
  if (!obj || typeof obj !== "object") return;
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "number" && v > 0 && /(At|Until)$/.test(k)) obj[k] = v + d;
    else if (typeof v === "object") shiftTimes(v, d);
  }
}

/**
 * A simulated state made ready to load: read back through the save rules, the intro and tutorial
 * done, every tip seen, no fight or incident open, every clock moved so that `lastSeen` is `now`
 * (no "while you were away" card), and the achievements its progress implies earned (with their
 * Trophy each, as the reducer pays them), so no toast pops. `patch` may change it further.
 */
function simSave(lib, now, key, patch = () => {}) {
  const { factory: F } = lib;
  const s = F.sanitizeState(structuredClone(simStates(lib)[key]), now);
  if (!s) throw new Error(`the simulated state ${key} does not load`);
  shiftTimes(s, now - s.lastSeen);
  s.lastSeen = now;
  s.boss = { ...s.boss, fight: null, result: null, cooldownUntil: 0 };
  s.incidents = { ...s.incidents, active: null };
  s.introDone = true;
  s.tutorial = { step: F.TUTORIAL_STEPS.length - 1, skipped: false };
  s.toasts = [];
  s.hints = [...F.HINT_IDS];
  patch(s);
  for (const a of F.ACHIEVEMENTS) {
    if (s.achievements.includes(a.id) || !a.check(s)) continue;
    s.achievements = [...s.achievements, a.id];
    s.trophies += 1;
  }
  return s;
}

/** The counter on the league's gate: the boss may be challenged. */
function atGate(lib, s) {
  s.mates = lib.factory.LEAGUES[s.league].gate;
}

// ---------------------------------------------------------------------------------- scene helpers

/** Leaves the title screen through Continue and waits for the board. */
async function enterGame(page) {
  const title = page.getByRole("region", { name: "Title screen" });
  await title.getByRole("button", { name: "Continue", exact: true }).click();
  await title.waitFor({ state: "detached" });
  await page.getByTestId("board-hit").waitFor();
}

/**
 * The board's box in the mouse's coordinates (the page is zoomed ×1.5), its black pieces and the
 * ones without a guard shield (the hand's damage shows on those).
 */
async function readBoard(page) {
  const box = await page.getByTestId("board-hit").boundingBox();
  if (!box) throw new Error("the board is not on screen");
  const pieces = await page.$$eval('[data-testid="arena-piece"][data-color="black"]', (els) =>
    els.map((el) => ({ square: Number(el.getAttribute("data-square")), guarded: el.querySelector('[data-testid="piece-shield"]') !== null })),
  );
  return { box, black: pieces.map((p) => p.square), open: pieces.filter((p) => !p.guarded).map((p) => p.square) };
}

/** The centre of `square` (0 = a1 … 63 = h8) in the mouse's coordinates. */
function squareAt(board, square) {
  const size = board.box.width / 8;
  return { x: board.box.x + (square % 8) * size + size / 2, y: board.box.y + (7 - Math.floor(square / 8)) * size + size / 2 };
}

/** One sweep with the button held across every black piece, top rank first. */
async function sweep(page, pauseMs = 30) {
  const board = await readBoard(page);
  if (board.black.length === 0) return;
  const squares = [...board.black].sort((a, b) => b - a);
  const first = squareAt(board, squares[0]);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const sq of squares) {
    const p = squareAt(board, sq);
    await page.mouse.move(p.x, p.y, { steps: 3 });
    await sleep(pauseMs);
  }
  await page.mouse.up();
}

/** The board's phase: "play", "won", "boss" (a fight runs), "bossWon", "bossLost". */
async function phase(page) {
  return page.getByTestId("board-column").getAttribute("data-phase");
}

// ---------------------------------------------------------------------------------- scenes

const SCENES = [
  {
    file: "01-first-game.png",
    title: "the first game: the hand hitting a black piece",
    save: (lib, now) => simSave(lib, now, "early0"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      const board = await readBoard(page);
      // An unguarded piece, hit with the button held down.
      const target = board.open[0];
      if (target === undefined) throw new Error("no unguarded black piece on the board");
      const p = squareAt(board, target);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      // The first hits' damage numbers are up (an early piece falls within a second).
      await poll(async () => (await page.getByTestId("damage-pop").count()) > 0, "the hand's damage numbers", 5_000);
      await sleep(120);
      await checkDialogs(page, []);
      await capture(app, file);
      await page.mouse.up();
    },
  },
  {
    file: "02-sweep.png",
    title: "a sweep across the board: captures and coins",
    save: (lib, now) => simSave(lib, now, "mid2"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await sweep(page, 60);
      await sleep(120);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "03-boss-fight-check.png",
    title: "a boss fight on the chess clock with a CHECK! ring",
    save: (lib, now) => simSave(lib, now, "late2", (s) => atGate(lib, s)),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await page.keyboard.press("c");
      await page.getByTestId("chess-clock").waitFor();
      // Hits while waiting for the boss's CHECK! (no Space, so the ring stays open).
      const ring = page.getByTestId("check-ring");
      await poll(
        async () => {
          if ((await ring.count()) > 0) return true;
          const board = await readBoard(page);
          if (board.black.length > 0) {
            const p = squareAt(board, board.black[0]);
            await page.mouse.move(p.x, p.y);
            await page.mouse.down();
            await sleep(150);
            await page.mouse.up();
          }
          return false;
        },
        "a CHECK!",
        60_000,
      );
      // The ring has closed in part and the CHECK! slam has settled; the mouse is off the board.
      await parkMouse(page);
      await sleep(700);
      await capture(app, file);
    },
  },
  {
    file: "04-opening-tree.png",
    title: "the Opening Tree mid-game with a node card",
    save: (lib, now) => simSave(lib, now, "mid4"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await page.keyboard.press("t");
      await page.getByTestId("tree-screen").waitFor();
      await sleep(600);
      const node = page.locator('[data-node-id][data-state="affordable"]').first();
      if ((await node.count()) > 0) {
        await node.hover();
        await page.getByTestId("node-card").waitFor();
      } else {
        await parkMouse(page);
      }
      await sleep(900);
      await capture(app, file);
    },
  },
  {
    file: "05-simul-army.png",
    title: "late in the first season: a Simul board with the full army",
    save: (lib, now) => simSave(lib, now, "late7"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await parkMouse(page);
      await sleep(1_500);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "06-coaches.png",
    title: "the coach strip: coached boards playing beside yours",
    save: (lib, now) => simSave(lib, now, "mid6"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await page.getByTestId("coach-boards").waitFor();
      await parkMouse(page);
      // A coached board just won (its # mark shows).
      await poll(async () => (await page.getByTestId("coach-win").count()) > 0, "a coached board's win", 30_000);
      await sleep(200);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "07-one-million.png",
    title: "checkmate number 1,000,000 and the Hall of Fame",
    timeoutMs: 180_000,
    save: (lib, now) => simSave(lib, now, "late7", (s) => atGate(lib, s)),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await page.keyboard.press("c");
      await page.getByTestId("chess-clock").waitFor();
      // Sweeps and Space on every CHECK! until the Champion falls. Nothing is pressed after the
      // fight, so the ceremony's front page is not skipped.
      await poll(
        async () => {
          const now = await phase(page);
          if (now === "bossLost") throw new Error("the Champion won the fight");
          if (now !== "boss") return true;
          if ((await page.getByTestId("check-ring").count()) > 0) await page.keyboard.press("Space");
          await sweep(page, 20);
          return false;
        },
        "the Champion beaten",
        150_000,
      );
      const ceremony = page.locator('[data-testid="factory-ceremony"][data-kind="million"]');
      await ceremony.waitFor({ timeout: 20_000 });
      await parkMouse(page);
      // The special edition stays 3 s, then the ONE MILLION card.
      await poll(async () => (await ceremony.getAttribute("data-paper")) === null, "the card after the front page", 10_000);
      await sleep(1_400);
      await capture(app, file);
    },
  },
];

// ---------------------------------------------------------------------------------- main

async function shoot(electron, lib, scene) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-shots-"));
  const problems = [];
  const seenToasts = new Set();
  let app = null;
  let sizing = "";
  try {
    fs.mkdirSync(path.join(userData, "saves"), { recursive: true });
    const save = lib.factory.serialize(scene.save(lib, Date.now()));
    fs.writeFileSync(path.join(userData, "saves", "save.json"), save);
    fs.writeFileSync(
      path.join(userData, "window.json"),
      JSON.stringify({ x: 0, y: 0, width: WIDTH, height: HEIGHT, fullscreen: false, maximized: false }),
    );
    const file = path.join(OUT_DIR, scene.file);
    const work = (async () => {
      const launched = await launch(electron, userData, problems);
      app = launched.app;
      sizing = await sizeWindow(app, launched.page);
      await scene.run({ app, page: launched.page, file, seenToasts });
      return file;
    })();
    let timer;
    const limit = scene.timeoutMs ?? SCENE_TIMEOUT_MS;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${limit / 1000} s`)), limit);
    });
    await Promise.race([work, timeout]).finally(() => clearTimeout(timer));
    if (problems.length > 0) throw new Error(`console or page errors:\n  ${problems.join("\n  ")}`);
    const size = pngSize(file);
    if (size.width !== WIDTH || size.height !== HEIGHT) throw new Error(`${scene.file} is ${size.width}×${size.height}, not ${WIDTH}×${HEIGHT}`);
    const toastNote = seenToasts.size > 0 ? ` (waited out toasts: ${[...seenToasts].join(" | ")})` : "";
    log(`ok - ${scene.file}: ${size.width}×${size.height}, ${Math.round(size.bytes / 1024)} KB (${sizing})${toastNote}`);
  } catch (err) {
    throw new Error(`scene ${scene.file} (${scene.title}) failed: ${err && err.message ? err.message : err}`, { cause: err });
  } finally {
    if (app) await closeApp(app);
    fs.rmSync(userData, { recursive: true, force: true });
  }
}

async function main() {
  const { _electron: electron } = requirePlaywright();
  if (!fs.existsSync(path.join(ROOT, "out", "index.html"))) {
    throw new Error("out/index.html is missing: run `npm run desktop:build` first.");
  }
  const only = process.argv.slice(2);
  const scenes = only.length > 0 ? SCENES.filter((s) => only.some((p) => s.file.startsWith(p))) : SCENES;
  if (scenes.length === 0) throw new Error(`no scene matches ${only.join(", ")}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const lib = loadGame();
  log(`${scenes.length} scene(s) → ${path.relative(ROOT, OUT_DIR)}/`);
  for (const scene of scenes) await shoot(electron, lib, scene);
  log("done");
}

main().catch((err) => {
  console.error(`[screenshots] FAILED: ${err && err.message ? err.message : err}`);
  process.exitCode = 1;
});
