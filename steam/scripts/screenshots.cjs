"use strict";
// Store screenshots for the Steam page (steam/README.md, section 9), version 3: the Checkmate
// Factory. Not part of npm run check.
//
//   npm run desktop:build        # writes out/ (once; the script stops if out/index.html is missing)
//   xvfb-run -a -s "-screen 0 1920x1080x24" node steam/scripts/screenshots.cjs
//   ... node steam/scripts/screenshots.cjs 02 05   # only the scenes whose file name starts with these
//
// Needs Playwright with its Electron support (`require("playwright")`, global install; not a
// project dependency) and the dev dependency `typescript` (the saves are built with the game's own
// simulation in src/lib/factory, and the Champion's final mate in one is found with src/lib/chess).
// --no-sandbox is added automatically when running as root on Linux.
//
// How: the game's own simulation (src/lib/factory/simulate.ts, the active player) is run once and
// sampled at the moments the scenes need (the first minutes, mid-game, the gates, late in the first
// season), so every save is a state a real player reaches. Each sample is made ready to load (intro
// and tutorial done, no fight or incident open, clocks moved so `lastSeen` = now, so no "while you
// were away" card; strikes in stock where a scene fights, Tempo bought where it shows Tempo),
// written to `<temp user data>/saves/save.json`, and the app is launched on it with the window
// content at exactly 1920×1080 (the shell zooms the 1280×720 stage ×1.5, SPEC §11). The scene plays
// its way to the moment and saves `steam/store/screenshots/<scene>.png`. Still scenes wait until
// no toast is on screen and no finite animation runs; action scenes (BRILLIANT!!, a CHECK!, The
// Daily Gambit, Tempo on fire, ONE MILLION) are captured at a fixed moment.
// Captures come from the window itself (`webContents.capturePage()`): the real device pixels, CRT
// filter included.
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
/** Toasts stay 4 s each, at most three at a time; a prepared save should raise none. */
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
 * The game's TypeScript modules (src/lib/factory, src/lib/chess) through a transpile-on-require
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
      chess: require(path.join(ROOT, "src", "lib", "chess", "index.ts")),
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

async function openTab(page, label) {
  // An alert dot adds " (something to do)" to the accessible name.
  const tab = page.getByRole("tab", { name: new RegExp(`^${label}\\b`) });
  await tab.click();
  await poll(async () => (await tab.getAttribute("aria-selected")) === "true", `the ${label} tab`);
}

/** Mouse parked on the empty top-left corner of the title, so no hover state shows. */
async function parkMouse(page) {
  await page.mouse.move(2, 2);
}

/** No toast on screen for a moment; lists any that appeared (a prepared save should raise none). */
async function waitForNoToasts(page, seen) {
  const toasts = page.locator('div[aria-live="polite"].fixed > div');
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

/**
 * No finite CSS animation or transition is running. Infinite ones (a hint pulse, blinking eyes, a
 * floating crest) and the tick-driven progress bar transitions are not waited for.
 */
async function waitForStill(page) {
  await poll(
    () =>
      page.evaluate(() => {
        const running = document
          .getAnimations()
          .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity)
          // Progress bars glide with every 100 ms tick (sub-pixel steps); they are never "done".
          .filter((a) => !(a instanceof CSSTransition && a.effect?.target?.parentElement?.getAttribute("role") === "progressbar"));
        if (running.length === 0) return true;
        return running.map((a) => {
          const el = a.effect?.target;
          const name = a.animationName ?? a.transitionProperty ?? "?";
          return `${name} on <${el?.tagName?.toLowerCase()} class="${String(el?.className ?? "").slice(0, 80)}">`;
        });
      }),
    "animations to finish",
  );
}

/** No FX on screen: no stamp, float or banner in the text layer. */
async function waitForNoFx(page) {
  await poll(async () => (await page.locator('[data-testid="fx-layer"] > *').count()) === 0, "the FX layer to empty");
}

async function settle(page, seenToasts) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await waitForNoToasts(page, seenToasts);
  await parkMouse(page);
  await waitForNoFx(page);
  await waitForStill(page);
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

/** The board in `root` (default: the page) as a rules-engine position, from the squares' labels. */
async function readBoard(root, chess) {
  const labels = await root
    .locator("button[aria-label]")
    .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? "").filter((l) => /^(empty [a-h][1-8]|(white|black) \w+ on [a-h][1-8])/.test(l)));
  if (labels.length !== 64) throw new Error(`expected 64 board squares, found ${labels.length}`);
  const types = { pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q", king: "k" };
  const board = Array.from({ length: 64 }, () => null);
  for (const label of labels) {
    const m = label.match(/^(white|black) (\w+) on ([a-h][1-8])/);
    if (m) board[chess.parseSquare(m[3])] = chess.makePiece(m[1] === "white" ? "w" : "b", types[m[2]]);
  }
  return { board, turn: "w", castling: { wK: false, wQ: false, bK: false, bQ: false }, epSquare: null };
}

// ---------------------------------------------------------------------------------- saves

/**
 * Plausible states from the game's own simulation (`src/lib/factory/simulate.ts`, the active
 * player, default seed), sampled every 5 s of play: the first minutes, each scene's league, the
 * gates. Run once per invocation (a few seconds) and shared by the scenes.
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
    sampleS: 5,
    onSample: (t, s) => {
      if (s.boss.fight) return;
      if (s.league === 0 && s.mates >= 6) keep("first", s);
      if (s.league === 0 && s.mates >= F.LEAGUES[0].gate) keep("gate0", s);
      if (s.league === 2 && s.mates >= F.LEAGUES[2].gate) keep("gate2", s);
      if (s.league === 3 && s.mates >= mid(3)) keep("mid3", s);
      if (s.league === 4 && s.mates >= mid(4)) keep("mid4", s);
      if (s.league === 7 && s.mates >= mid(7)) keep("mid7", s);
      // The simulated player challenges the Champion as soon as the counter stops: take the
      // last stretch before the gate (the scene moves the counter onto it).
      if (s.league === 7 && s.mates >= 0.9 * F.LEAGUES[7].gate) keep("late7", s);
    },
  });
  const missing = ["first", "gate0", "gate2", "mid3", "mid4", "mid7", "late7"].filter((k) => !(k in at));
  if (missing.length > 0) throw new Error(`the simulation never reached: ${missing.join(", ")}`);
  log(`simulation sampled in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  simCache = at;
  return at;
}

/**
 * A simulated state made ready to load: read back through the save rules, the intro and tutorial
 * done, no fight or incident open, no toasts, and every clock moved so that `lastSeen` is `now`
 * (no "while you were away" card). `patch` may change it further; then the cheap levels are bought,
 * and the achievements its progress implies are earned already, so no toast pops.
 */
function simSave(lib, now, key, patch = () => {}) {
  const { factory: F } = lib;
  let s = F.sanitizeState(structuredClone(simStates(lib)[key]), now);
  if (!s) throw new Error(`the simulated state ${key} does not load`);
  const d = now - s.lastSeen;
  const shift = (v) => (typeof v === "number" && v > 0 ? v + d : v);
  s.lastSeen = now;
  for (const b of s.boards) if (b.attack) b.attack.endsAt += d;
  s.boss = { ...s.boss, fight: null, cooldownUntil: shift(s.boss.cooldownUntil) };
  s.incidents = { ...s.incidents, active: null, nextAt: shift(s.incidents.nextAt), blitzUntil: shift(s.incidents.blitzUntil) };
  s.tempo = { ...s.tempo, lastHandAt: shift(s.tempo.lastHandAt) };
  s.introDone = true;
  s.tutorial = { step: F.TUTORIAL_STEPS.length - 1, skipped: false };
  s.toasts = [];
  patch(s);
  // A person buys the odd cheap level the payback-driven simulated player leaves for later.
  for (let pass = 0; pass < 50; pass++) {
    const cheap = F.treeView(s).nodes.filter((n) => n.canBuy && n.currency === "gold" && n.cost <= s.gold * 0.02);
    if (cheap.length === 0) break;
    for (const n of cheap) s = F.reduce(s, { type: "buyNode", id: n.id, amount: 1 });
  }
  s.toasts = [];
  // A player who owns Tempo has filled it before ("On Fire" would pop over an action scene).
  if ((s.upgrades.tempo ?? 0) > 0) s.stats = { ...s.stats, tempoFull: Math.max(s.stats.tempoFull, 1) };
  // Every tip already seen (they are one-time explanations, not part of a still).
  s.hints = [...F.HINT_IDS];
  // Earn (with their Trophy each, as the reducer pays them) the achievements this progress
  // implies, so no toast pops later.
  for (const a of F.ACHIEVEMENTS) {
    if (s.achievements.includes(a.id) || !a.check(s)) continue;
    s.achievements = [...s.achievements, a.id];
    s.trophies += 1;
  }
  return s;
}

/** Stock for `strikes` strikes against the boss of `league`, added to what the state has. */
function addStrikes(lib, s, strikes) {
  const recipe = lib.factory.LEAGUES[s.league].recipe;
  const factor = lib.factory.BOSSES[s.league].factor * strikes;
  for (const [p, n] of Object.entries(recipe)) s.stock[p] = Math.max(s.stock[p], n * factor);
}

/** Tempo bought (Tempo, Initiative, Fianchetto), as a player of the late leagues has it. */
function withTempo(s) {
  s.upgrades.tempo = Math.max(s.upgrades.tempo ?? 0, 1);
  s.upgrades.initiative = Math.max(s.upgrades.initiative ?? 0, 2);
  s.upgrades.fianchetto = Math.max(s.upgrades.fianchetto ?? 0, 2);
}

// ---------------------------------------------------------------------------------- scene helpers

/** Leaves the title screen through `name` ("Continue" or "New game") and waits for the factory. */
async function enterGame(page, name = "Continue") {
  const title = page.getByRole("region", { name: "Title screen" });
  await title.getByRole("button", { name, exact: true }).click();
  await title.waitFor({ state: "detached" });
  await page.getByRole("button", { name: /^Carve an? / }).waitFor();
}

/** Strikes (Space) and blocks (B) until `done()`; the fight's pace is the game's own. */
async function fight(page, done, what, timeout = 60_000) {
  await poll(
    async () => {
      if (await done()) return true;
      if ((await page.getByTestId("block-button").count()) > 0) await page.keyboard.press("b");
      else await page.keyboard.press("Space");
      await sleep(120);
      return false;
    },
    what,
    timeout,
  );
}

/** The mate in one on the board in `root`, found with the rules engine. */
async function mateInOne(root, chess) {
  const pos = await readBoard(root, chess);
  const move = chess.legalMoves(pos).find((m) => chess.isCheckmate(chess.applyMove(pos, m)));
  if (!move) throw new Error("no mate in one on the board");
  return { from: chess.squareName(move.from), to: chess.squareName(move.to) };
}

async function clickSquare(root, name) {
  await root.locator(`button[aria-label^="white "][aria-label*=" on ${name}"], button[aria-label^="black "][aria-label*=" on ${name}"], button[aria-label^="empty ${name}"]`).first().click();
}

// ---------------------------------------------------------------------------------- scenes

const SCENES = [
  {
    file: "01-title.png",
    title: "title screen with a game in progress",
    save: (lib, now) => simSave(lib, now, "mid3"),
    async run({ app, page, file, seenToasts }) {
      await page.getByRole("button", { name: "Continue", exact: true }).waitFor();
      await settle(page, seenToasts);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "02-first-minutes.png",
    title: "the first minutes: the Park Bench and the Tree tab's up next list",
    save: (lib, now) => simSave(lib, now, "first"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await openTab(page, "Tree");
      await settle(page, seenToasts);
      await page.keyboard.press("1");
      await sleep(700);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "03-tree-node-card.png",
    title: "the Opening Tree mid-game with a node card",
    save: (lib, now) => simSave(lib, now, "mid3"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      // The Apprentice and the boards keep the hall moving under the tree: wait for the toasts only.
      await waitForNoToasts(page, seenToasts);
      await page.keyboard.press("t");
      await page.getByTestId("tree-screen").waitFor();
      await sleep(600);
      const node = page.locator('[data-node-id][data-state="affordable"]').first();
      await node.hover();
      await page.getByTestId("node-card").waitFor();
      await sleep(900);
      await capture(app, file);
    },
  },
  {
    file: "04-hall-brilliant.png",
    title: "the hall with its backdrop and a BRILLIANT!! checkmate",
    save: (lib, now) => simSave(lib, now, "mid4"),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      // Coached boards keep the FX layer busy: wait for the toasts only.
      await waitForNoToasts(page, seenToasts);
      await parkMouse(page);
      const stamp = page.getByTestId("brilliant-stamp");
      await poll(
        async () => {
          if ((await stamp.count()) > 0) return true;
          for (const key of ["1", "2", "3", "4", "5", "6"]) await page.keyboard.press(key);
          await sleep(150);
          return false;
        },
        "a Brilliant checkmate",
        60_000,
      );
      // The card's gold flash lasts 380 ms; the stamp stays 1.3 s. Stop the attacks and catch the
      // stamp after the flash.
      await sleep(500);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "05-boss-fight-check.png",
    title: "a boss fight with CHECK! open",
    save: (lib, now) => simSave(lib, now, "gate2", (s) => addStrikes(lib, s, 14)),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await page.getByRole("button", { name: /^CHALLENGE/ }).click();
      await page.getByTestId("strike-button").waitFor();
      await parkMouse(page);
      // Strike until the boss gives CHECK! (strikes only, so the check stays open).
      await poll(
        async () => {
          if ((await page.getByTestId("block-button").count()) > 0) return true;
          await page.keyboard.press("Space");
          await sleep(250);
          return false;
        },
        "a CHECK!",
        60_000,
      );
      await sleep(500);
      await capture(app, file);
    },
  },
  {
    file: "06-daily-gambit.png",
    title: "The Daily Gambit after beating Pete",
    save: (lib, now) => simSave(lib, now, "gate0", (s) => addStrikes(lib, s, 12)),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await page.getByRole("button", { name: /^CHALLENGE/ }).click();
      await page.getByTestId("strike-button").waitFor();
      await parkMouse(page);
      await fight(page, async () => (await page.getByTestId("arena-won").count()) > 0, "the fight won");
      await page.locator('[data-testid="factory-ceremony"][data-paper]').waitFor({ timeout: 15_000 });
      // The front page spins in for 0.9 s and stays 3 s.
      await sleep(1_500);
      await capture(app, file);
    },
  },
  {
    file: "07-eight-boards-on-fire.png",
    title: "eight coached boards, Tempo at 100 % and the bench on fire",
    save: (lib, now) => simSave(lib, now, "mid7", withTempo),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await openTab(page, "Coaches");
      await waitForNoToasts(page, seenToasts);
      const bench = page.getByRole("button", { name: /^Carve an? / });
      // Tempo rises with every carve and cools after 3 s without one: keep carving.
      await poll(
        async () => {
          for (let i = 0; i < 5; i++) await bench.click();
          return (await page.getByTestId("on-fire").count()) > 0;
        },
        "Tempo at 100 %",
        30_000,
      );
      for (let i = 0; i < 10; i++) {
        await bench.click();
        await sleep(60);
      }
      await parkMouse(page);
      await sleep(150);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "08-late-tree.png",
    title: "the Opening Tree late in the first season",
    save: (lib, now) => simSave(lib, now, "mid7", withTempo),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      // Coached boards keep the FX layer busy: wait for the toasts only.
      await waitForNoToasts(page, seenToasts);
      await page.keyboard.press("t");
      await page.getByTestId("tree-screen").waitFor();
      await page.getByRole("button", { name: /zoom out/i }).click();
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
    file: "09-one-million.png",
    title: "checkmate number 1,000,000",
    timeoutMs: 150_000,
    save: (lib, now) =>
      simSave(lib, now, "late7", (s) => {
        s.mates = lib.factory.LEAGUES[7].gate;
        withTempo(s);
        addStrikes(lib, s, 30);
        for (const b of s.boards) b.benched = true;
      }),
    async run({ app, page, file, seenToasts, chess }) {
      await enterGame(page);
      await waitForNoToasts(page, seenToasts);
      await page.getByRole("button", { name: /^CHALLENGE/ }).click();
      await page.getByTestId("strike-button").waitFor();
      await parkMouse(page);
      const arena = page.getByTestId("boss-arena");
      await fight(page, async () => (await arena.getAttribute("data-phase")) === "finalMove", "the final move", 120_000);
      const board = page.getByTestId("final-move");
      await board.waitFor();
      await sleep(600);
      const move = await mateInOne(board, chess);
      await clickSquare(board, move.from);
      await sleep(150);
      await clickSquare(board, move.to);
      await page.locator('[data-testid="factory-ceremony"][data-paper]').waitFor({ timeout: 20_000 });
      await sleep(1_500);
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
    if (!scene.fresh) {
      const save = lib.factory.serialize(scene.save(lib, Date.now()));
      fs.writeFileSync(path.join(userData, "saves", "save.json"), save);
    }
    fs.writeFileSync(
      path.join(userData, "window.json"),
      JSON.stringify({ x: 0, y: 0, width: WIDTH, height: HEIGHT, fullscreen: false, maximized: false }),
    );
    const file = path.join(OUT_DIR, scene.file);
    const work = (async () => {
      const launched = await launch(electron, userData, problems);
      app = launched.app;
      sizing = await sizeWindow(app, launched.page);
      await scene.run({ app, page: launched.page, file, seenToasts, chess: lib.chess });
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
