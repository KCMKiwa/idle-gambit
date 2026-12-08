"use strict";
// End-to-end smoke test of the desktop game (npm run desktop:smoke; not part of npm run check).
//
//   npm run desktop:build                       # writes out/ (once)
//   npm run desktop:smoke                       # Electron from node_modules on out/
//   npm run desktop:smoke -- <executable>       # a packaged build, e.g. release/linux-unpacked/idle-gambit
//   npm run desktop:smoke -- --screenshot=<png> # also saves a screenshot of the window
//
// Headless Linux (CI, containers): xvfb-run -a npm run desktop:smoke
// Packaged builds: release/linux-unpacked/idle-gambit (Linux, under xvfb-run -a),
// "release\win-unpacked\Idle Gambit.exe" (Windows), "release/mac-arm64/Idle Gambit.app" or its
// Contents/MacOS/Idle Gambit (macOS). --no-sandbox is added automatically on Linux when Chromium's
// sandbox cannot start there (root, user namespaces off; shared.cjs). Needs Playwright with its
// Electron support (`require("playwright")`, e.g. `npm install --no-save playwright`); it is not a
// project dependency.
//
// The window size checks adapt to the display: a size the display cannot give (a 1024×768 CI
// screen) is logged and its no-scroll check skipped; the zoom rule is checked at whatever size the
// window really has. Every failure says what was expected and what was found.
//
// What it does, with a fresh user-data folder (IDLE_GAMBIT_USER_DATA): check the version 4 title
// screen (tagline, "New game"), start a new game, walk through the three-panel intro, dismiss the
// tutorial (Skip) and reach the board; hit the black pieces on the board (a press on a square of
// the hit layer) until a capture pays gold and the first checkmate is on the counter; buy the
// first Up next row with key 1 (gold goes down, its level goes up); open the Opening Tree with T
// (the bought node shows its new level) and close it with T; check the bridge (platform, version,
// steamAvailable() false, no Node in the page), check the virtual resolution (zoom factor follows
// the window size, no page scroll), toggle fullscreen through the bridge and with F11, close the
// window, check saves/save.json (version 4, written on close, the gold and checkmates shown),
// relaunch, find the progress on the title screen and the same gold and checkmates after Continue,
// then quit through the bridge. Then a version 2 save file is put on disk in a second fresh folder:
// the title screen must say that version 4 is a new game, the old save must be kept as
// saves/save.unreadable.json, and New game must start the board (the intro skipped this time) and
// write a version 4 save. Any console error or page error fails the run. Exit code 0 = passed.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, electronArgs, noSandboxReason, requirePlaywright } = require("./shared.cjs");

const STEP_TIMEOUT_MS = 30_000;
// macOS animates fullscreen into its own Space; give every transition time.
const FULLSCREEN_TIMEOUT_MS = 20_000;
/** Checkmates to make by hand before closing the first run. */
const MATES_TO_MAKE = 1;
/** Below this content size the layout reflows (SPEC §11 window minimum); no-scroll is not promised. */
const LAYOUT_MIN = [1024, 640];
/** The title screen's tagline (`site.tagline` in src/lib/site.ts). */
const TAGLINE = "Take the pieces. Mate the kings. Reach one million.";
/** The title screen's line when a version 1, 2 or 3 save was found (`OLD_SAVE_NOTICE`). */
const LEGACY_LINE = "Version 4 is a new game. Your old save is kept as a backup.";
/** What the game writes into saves/save.json (FactoryState.version, src/lib/factory/types.ts). */
const SAVE_VERSION = 4;
/** A save as version 2 wrote it (enough of it to be recognised: a version and the lessons). */
const V2_SAVE = {
  version: 2,
  insight: 12345,
  runInsight: 5e6,
  combo: 0,
  stats: { totalInsight: 9e7, manualSolves: 420, mistakes: 17, bestCombo: 31, matchesWon: 3, studentsHired: 60, timePlayedMs: 7_200_000, checkmates: 900 },
  lessons: {
    pawn: { unlocked: true, students: 30, mastery: 120 },
    rook: { unlocked: true, students: 20, mastery: 90 },
  },
  titles: 3,
  bestTitle: 3,
  achievements: ["first-solve", "solves-10"],
  won: false,
};

const argv = process.argv.slice(2);
const screenshotArg = argv.find((a) => a.startsWith("--screenshot="));
const screenshotPath = screenshotArg ? path.resolve(screenshotArg.slice("--screenshot=".length)) : null;
const executableArg = argv.find((a) => !a.startsWith("--"));
const packaged = executableArg !== undefined;
const executablePath = packaged ? resolveExecutable(path.resolve(executableArg)) : require("electron");
const expectedVersion = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const expectedPlatform = process.platform === "win32" || process.platform === "darwin" ? process.platform : "linux";

const problems = [];

/** A macOS .app bundle stands for the executable inside it. */
function resolveExecutable(file) {
  if (file.endsWith(".app") && fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    return path.join(file, "Contents", "MacOS", path.basename(file, ".app"));
  }
  return file;
}

function log(message) {
  console.log(`[smoke] ${message}`);
}

function check(condition, message) {
  if (!condition) throw new Error(`Check failed: ${message}`);
  log(`ok - ${message}`);
}

/** Passes when `actual` equals `expected`; the failure names both. */
function checkEqual(actual, expected, what) {
  if (actual !== expected) throw new Error(`Check failed: ${what}: expected ${JSON.stringify(expected)}, found ${JSON.stringify(actual)}`);
  log(`ok - ${what}: ${JSON.stringify(actual)}`);
}

/**
 * Calls `fn` until it returns something truthy. On timeout the error names what was awaited and
 * what was last seen (`describe()`, or the last value).
 */
async function poll(fn, what, timeout = 10_000, describe = null) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, 100));
  }
  const seen = describe ? describe() : JSON.stringify(last);
  throw new Error(`Timed out after ${timeout} ms waiting for ${what} (last seen: ${seen})`);
}

/**
 * Starts the app and waits for the title screen. `onTitle(title)` runs there; then `enter` is
 * clicked ("New game" for a game without progress, "Continue" otherwise) and the board is
 * awaited.
 */
async function launch(electron, userData, { enter, onTitle = null, intro = null, tutorial = false }) {
  const app = await electron.launch({
    executablePath,
    args: electronArgs([], { packaged }),
    env: { ...process.env, IDLE_GAMBIT_USER_DATA: userData },
    timeout: 60_000,
  });
  const exited = new Promise((resolve) => app.process().once("exit", (code, signal) => resolve({ code, signal })));
  const page = await app.firstWindow({ timeout: STEP_TIMEOUT_MS });
  page.setDefaultTimeout(STEP_TIMEOUT_MS);
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console error: ${msg.text()}`);
  });
  page.on("pageerror", (err) => problems.push(`page error: ${err.message}`));
  const title = page.getByRole("region", { name: "Title screen" });
  const button = title.getByRole("button", { name: enter, exact: true });
  try {
    await button.waitFor();
    if (onTitle) await onTitle(title);
    await button.click();
    await title.waitFor({ state: "detached" });
    if (intro) await passIntro(page, intro);
    await board(page).waitFor();
    if (tutorial) await skipTutorial(page);
  } catch (err) {
    // A failed check must not leave the app running (main's cleanup only knows a returned session).
    await app.close().catch(() => {});
    throw err;
  }
  return { app, page, exited };
}

/**
 * The three-panel intro of a new game (version 4): "walk" clicks Next through every panel,
 * "skip" presses Skip on the first. Either way it must close and stay closed.
 */
async function passIntro(page, how) {
  const intro = page.getByTestId("factory-intro");
  await intro.waitFor();
  if (how === "skip") {
    await page.getByRole("button", { name: "Skip", exact: true }).click();
  } else {
    let panels = 0;
    while ((await intro.count()) > 0) {
      panels += 1;
      if (panels > 3) throw new Error(`Check failed: the intro has at most 3 panels, found a ${panels}th`);
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.waitForTimeout(150);
    }
    checkEqual(panels, 3, "intro panels walked through with Next");
  }
  await intro.waitFor({ state: "detached" });
  check(true, `the intro ${how === "skip" ? "was skipped" : "is done"} and closed`);
}

/** The first-minutes coach of a new game: its Skip button dismisses it for good. */
async function skipTutorial(page) {
  const coach = page.getByTestId("factory-coach");
  await coach.waitFor();
  const text = (await page.getByTestId("factory-coach-text").innerText()).trim();
  await coach.getByRole("button", { name: "Skip", exact: true }).click();
  await coach.waitFor({ state: "detached" });
  check(true, `the tutorial ("${text}") is dismissed with Skip`);
}

/**
 * Buys the first "Up next" row with key 1 (the first checkmate pays for one). Returns its name and
 * the level it reaches; the row may leave the list afterwards, so the new level is read in the
 * tree (`openAndCloseTree`).
 */
async function buyWithKey1(page) {
  const row = page.getByTestId("upnext-row").first();
  await poll(async () => (await row.count()) > 0 && (await row.getAttribute("data-kind")) === "buy", "an affordable first row in Up next (the first checkmate pays for one)", 20_000);
  const id = await row.getAttribute("data-node");
  const name = (await row.locator(".ig-bs-row-name .truncate").first().innerText()).trim();
  const before = Number((await row.locator(".ig-bs-row-level").innerText()).trim().split("/")[0]);
  const gold = await readGold(page);
  await page.mouse.move(2, 2);
  await page.keyboard.press("1");
  await poll(async () => (await readGold(page)) < gold, `key 1 to buy ${name} (gold below ${gold})`);
  check(true, `key 1 bought ${name} (${id}) at level ${before}: gold ${gold} → ${await readGold(page)}`);
  return { id, name, level: before + 1 };
}

/** T opens the Opening Tree (the bought node shows its new level) and T closes it again. */
async function openAndCloseTree(page, bought) {
  const tree = page.getByTestId("tree-screen");
  await page.mouse.move(2, 2);
  await page.keyboard.press("t");
  await tree.waitFor();
  check(await tree.isVisible(), "T opens the Opening Tree");
  const node = tree.getByRole("button", { name: new RegExp(`^${bought.name}, level ${bought.level} of \\d+`) });
  checkEqual(await node.count(), 1, `${bought.name} in the tree at level ${bought.level} (it went up by one)`);
  await page.keyboard.press("t");
  await tree.waitFor({ state: "detached" });
  check(await board(page).isVisible(), "T closes the Opening Tree again");
}

/** The board's hit layer over the 64 squares (board/BoardHitLayer.tsx). */
function board(page) {
  return page.getByTestId("board-hit");
}

async function readCount(page, testId) {
  const text = await page.getByTestId(testId).innerText();
  return Number(text.replace(/[^0-9.]/g, ""));
}

/** Gold on the top bar as shown (formatAmount: "5.4", "1,234"; small numbers in the first minutes). */
async function readGold(page) {
  return readCount(page, "gold-value");
}

/** A value once it has stopped changing (the gold counter rolls up after a reward). */
async function readSettled(page, testId) {
  let last = await readCount(page, testId);
  return poll(async () => {
    await page.waitForTimeout(700);
    const now = await readCount(page, testId);
    const settled = now === last;
    last = now;
    return settled ? { value: now } : null;
  }, `the ${testId} counter to settle`).then((r) => r.value);
}

/** A press on a square of the board (a1 = 0): a hit (SPEC §15.3). */
async function hitSquare(page, square) {
  await board(page).click({ position: { x: (square % 8) * 72 + 36, y: (7 - Math.floor(square / 8)) * 72 + 36 } });
}

/** The black pieces on the board: their squares and kinds. */
function blackPieces(page) {
  return page.$$eval('[data-testid="arena-piece"][data-color="black"]', (els) => els.map((e) => ({ square: Number(e.dataset.square), kind: e.dataset.kind })));
}

/**
 * Hits the black pieces (the guards first, then the king) until `target` checkmates are on the
 * counter. Checks once that a capture paid gold.
 */
async function makeCheckmates(page, target, { checkGold = false } = {}) {
  const goldBefore = await readGold(page);
  let goldSeen = !checkGold;
  let lastBlack = 0;
  await poll(
    async () => {
      if (!goldSeen && (await readGold(page)) > goldBefore) {
        goldSeen = true;
        check(true, `a capture paid gold: ${goldBefore} → ${await readGold(page)}`);
      }
      if ((await readCount(page, "mates-value")) >= target && goldSeen) return true;
      const black = await blackPieces(page);
      lastBlack = black.length;
      const guard = black.find((b) => b.kind !== "king");
      const next = guard ?? black[0];
      if (next) await hitSquare(page, next.square);
      await page.waitForTimeout(90);
      return false;
    },
    `${target} checkmate(s) from hitting the black pieces`,
    60_000,
    () => `black pieces on the board: ${lastBlack}`,
  );
  check(true, `hit the black pieces: ${await readCount(page, "mates-value")} checkmate(s) on the counter`);
}

async function closeWindowAndWait(app, exited) {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  return Promise.race([exited, new Promise((_, reject) => setTimeout(() => reject(new Error("expected the app to exit within 15 s after its window was closed; it is still running")), 15_000))]);
}

async function main() {
  const { _electron: electron } = requirePlaywright();
  if (!packaged && !fs.existsSync(path.join(ROOT, "out", "index.html"))) {
    throw new Error("out/index.html is missing: run `npm run desktop:build` first.");
  }
  if (packaged && !fs.existsSync(executablePath)) {
    const dir = path.dirname(executablePath);
    const there = fs.existsSync(dir) ? `${dir} holds: ${fs.readdirSync(dir).join(", ")}` : `${dir} does not exist either`;
    throw new Error(`No executable at ${executablePath} (${there})`);
  }
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-smoke-"));
  const saveFile = path.join(userData, "saves", "save.json");
  const v2UserData = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-smoke-v2-"));
  log(`${packaged ? `packaged app ${executablePath}` : "electron on out/"}, user data ${userData}`);
  log(`${process.platform} ${process.arch}, node ${process.version}, sandbox ${noSandboxReason() ? `off (--no-sandbox: ${noSandboxReason()})` : "on"}`);

  let session = null;
  try {
    // ---------------------------------------------------------------- first run
    session = await launch(electron, userData, {
      enter: "New game",
      intro: "walk",
      tutorial: true,
      onTitle: async (title) => {
        check(await title.getByText(TAGLINE, { exact: true }).isVisible(), `title screen shows "${TAGLINE}"`);
        checkEqual(await title.getByRole("button", { name: "Continue", exact: true }).count(), 0, "Continue buttons for a fresh save");
        checkEqual(await title.getByTestId("title-legacy").count(), 0, "old-save lines for a fresh save");
      },
    });
    let { page } = session;
    checkEqual(page.url(), "app://game/", "the game is served from");
    checkEqual(await page.title(), "Idle Gambit", "window title");
    check(await page.getByTestId("boss-card").isVisible(), `New game reaches the board: "${(await page.getByTestId("boss-progress").innerText()).trim()}"`);

    await makeCheckmates(page, MATES_TO_MAKE, { checkGold: true });
    const bought = await buyWithKey1(page);
    await openAndCloseTree(page, bought);

    const bridge = await page.evaluate(async () => {
      const b = window.idleGambit;
      return {
        platform: b.platform,
        version: b.version,
        steam: await b.steamAvailable(),
        keys: Object.keys(b).sort().join(","),
        node: typeof window.require !== "undefined" || typeof window.process !== "undefined",
      };
    });
    checkEqual(bridge.platform, expectedPlatform, "bridge platform");
    checkEqual(bridge.version, expectedVersion, "bridge version (package.json)");
    checkEqual(bridge.steam, false, "steamAvailable() without Steam");
    checkEqual(bridge.node, false, "Node.js globals in the page");
    checkEqual(
      bridge.keys,
      "backupSave,isFullscreen,loadSave,onFullscreenChange,platform,quit,setFullscreen,steamAvailable,unlockAchievements,version,writeSave,writeSaveSync",
      "bridge keys (exactly the contract)",
    );

    // Virtual resolution (SPEC §11): the page is zoomed so the window behaves like a 1280×720
    // stage that grows with it. Checked at the start size, at 1920×1080 and back at 1280×720. A
    // display can refuse a size (a 1024×768 CI screen, a menu bar and dock on macOS): the zoom rule
    // is then checked at the size the window really got, and the no-scroll check only where the
    // content is at least the 1024×640 layout minimum (otherwise it is skipped with the reason).
    const display = await session.app.evaluate(({ BrowserWindow, screen }) => {
      const d = screen.getDisplayMatching(BrowserWindow.getAllWindows()[0].getBounds());
      return { size: [d.size.width, d.size.height], workArea: [d.workArea.width, d.workArea.height], scale: d.scaleFactor };
    });
    log(`display ${display.size.join("×")}, work area ${display.workArea.join("×")}, scale factor ${display.scale}`);
    const zoomState = () =>
      session.app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        return { content: win.getContentSize(), zoom: win.webContents.getZoomFactor() };
      });
    const expectedZoom = ([w, h]) => Math.min(4, Math.max(1, Math.min(w / 1280, h / 720)));
    for (const size of [null, [1920, 1080], [1280, 720]]) {
      if (size) {
        await session.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), size);
        // Let the window manager settle the size (it may shrink the window to the display).
        await page.waitForTimeout(300);
      }
      // The zoom factor matches the window, and the page has laid out at the zoomed size.
      let z = null;
      let view = null;
      await poll(
        async () => {
          z = await zoomState();
          view = await page.evaluate(() => ({
            inner: [window.innerWidth, window.innerHeight],
            scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
          }));
          const laidOut = Math.abs(view.inner[0] * z.zoom - z.content[0]) <= 2 && Math.abs(view.inner[1] * z.zoom - z.content[1]) <= 2;
          return Math.abs(z.zoom - expectedZoom(z.content)) < 1e-6 && laidOut;
        },
        `the zoom factor to follow the window size${size ? ` after asking for ${size.join("×")}` : ""}`,
        10_000,
        () =>
          `content ${z.content.join("×")}, zoom ${z.zoom} (expected ${expectedZoom(z.content)}), ` +
          `page ${view.inner.join("×")} (expected about ${z.content.map((c) => Math.round(c / z.zoom)).join("×")})`,
      );
      const sizeText = `${z.content.join("×")} window zoomed ×${+z.zoom.toFixed(3)} to a ${view.inner.join("×")} page`;
      log(`ok - zoom follows the window: ${sizeText}`);
      if (size && (z.content[0] !== size[0] || z.content[1] !== size[1])) {
        log(`note - asked for ${size.join("×")}, the display (work area ${display.workArea.join("×")}) gave ${z.content.join("×")}`);
      }
      if (z.content[0] < LAYOUT_MIN[0] || z.content[1] < LAYOUT_MIN[1]) {
        log(
          `skipped - no-scroll check for the ${sizeText}: smaller than the ${LAYOUT_MIN.join("×")} layout minimum ` +
            `(display work area ${display.workArea.join("×")})`,
        );
        continue;
      }
      check(
        view.scroll[0] <= view.inner[0] && view.scroll[1] <= view.inner[1],
        `no scrolling in a ${sizeText}: expected a scroll size within ${view.inner.join("×")}, found ${view.scroll.join("×")}`,
      );
    }

    if (screenshotPath) {
      fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
      // capturePage: the window content in device pixels (Playwright's screenshot crops under zoom).
      const png = await session.app.evaluate(async ({ BrowserWindow }) =>
        (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString("base64"),
      );
      fs.writeFileSync(screenshotPath, Buffer.from(png, "base64"));
      const size = await session.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize());
      log(`screenshot of the ${size.join("×")} window: ${screenshotPath}`);
    }

    // Fullscreen: every step waits for the page to hear the change before the next one, so a
    // slow transition (macOS animates into its own Space) cannot overlap the next toggle.
    await page.evaluate(() => {
      window.__smokeFullscreen = [];
      window.idleGambit.onFullscreenChange((on) => window.__smokeFullscreen.push(on));
    });
    const fullscreenState = () =>
      page.evaluate(async () => ({ on: await window.idleGambit.isFullscreen(), heard: window.__smokeFullscreen.join(",") }));
    const waitFullscreen = async (on, heard, what) => {
      let last = null;
      await poll(
        async () => {
          last = await fullscreenState();
          return last.on === on && last.heard === heard;
        },
        what,
        FULLSCREEN_TIMEOUT_MS,
        () => `expected isFullscreen() ${on} and changes heard "${heard}", found ${last ? `${last.on} and "${last.heard}"` : "nothing"}`,
      );
    };
    await page.evaluate(() => window.idleGambit.setFullscreen(true));
    await waitFullscreen(true, "true", "fullscreen on through setFullscreen(true)");
    await page.evaluate(() => window.idleGambit.setFullscreen(false));
    await waitFullscreen(false, "true,false", "fullscreen off through setFullscreen(false)");
    check(true, "setFullscreen(true/false) through the bridge, onFullscreenChange fired");
    // Keys go through webContents.sendInputEvent: Playwright's keyboard (CDP) skips the
    // browser-side handling where the shell's before-input-event shortcuts live.
    const pressKey = (keyCode, modifiers = []) =>
      session.app.evaluate(
        ({ BrowserWindow }, key) => {
          const { webContents } = BrowserWindow.getAllWindows()[0];
          webContents.sendInputEvent({ type: "keyDown", keyCode: key.keyCode, modifiers: key.modifiers });
          webContents.sendInputEvent({ type: "keyUp", keyCode: key.keyCode, modifiers: key.modifiers });
        },
        { keyCode, modifiers },
      );
    await pressKey("F11");
    await waitFullscreen(true, "true,false,true", "fullscreen on after F11");
    await pressKey("Enter", ["alt"]);
    await waitFullscreen(false, "true,false,true,false", "fullscreen off after Alt+Enter");
    check(true, "F11 and Alt+Enter toggle fullscreen; the page heard every change");

    const matesAtClose = await readSettled(page, "mates-value");
    const goldAtClose = await readSettled(page, "gold-value");
    // Without an army nothing plays while the game is closed: gold and checkmates come back exactly.
    const idleArmy = /Army 0\/s/.test(await page.getByTestId("board-power").innerText());
    log(`at close: ${matesAtClose} checkmate(s), ${goldAtClose} gold, ${idleArmy ? "no army" : "an army that plays on"}`);
    const savedBeforeClose = fs.existsSync(saveFile);
    log(`save.json before closing: ${savedBeforeClose ? "present (autosave)" : "absent"}`);
    const exit = await closeWindowAndWait(session.app, session.exited);
    session = null;
    checkEqual(exit.code, 0, "exit code after the window was closed");

    check(fs.existsSync(saveFile), `saves/save.json exists after closing (${saveFile})`);
    const saved = JSON.parse(fs.readFileSync(saveFile, "utf8"));
    checkEqual(saved !== null && typeof saved === "object" ? saved.version : saved, SAVE_VERSION, "save.json version");
    check(saved.mates >= matesAtClose, `save.json holds the checkmates shown at close: expected at least ${matesAtClose}, found ${saved.mates}`);
    check(saved.gold >= goldAtClose, `save.json holds the gold shown at close: expected at least ${goldAtClose}, found ${saved.gold}`);
    check(fs.existsSync(path.join(userData, "window.json")), "window.json written");
    check(!fs.existsSync(path.join(userData, "saves", "save.unreadable.json")), "no old-save backup for a fresh game");

    // ---------------------------------------------------------------- second run
    session = await launch(electron, userData, {
      enter: "Continue",
      onTitle: async (title) => {
        const summary = (await title.getByTestId("title-summary").innerText()).trim();
        check(/^1 checkmate · /.test(summary), `title screen shows the progress: "${summary}"`);
      },
    });
    page = session.page;
    const matesAgain = await readSettled(page, "mates-value");
    const goldAgain = await readSettled(page, "gold-value");
    if (idleArmy) {
      checkEqual(matesAgain, matesAtClose, "checkmates after relaunch (the same as at close)");
      checkEqual(goldAgain, goldAtClose, "gold after relaunch (the same as at close)");
    } else {
      check(matesAgain >= matesAtClose, `checkmates after relaunch: expected at least ${matesAtClose}, found ${matesAgain}`);
      check(goldAgain >= goldAtClose, `gold after relaunch: expected at least ${goldAtClose}, found ${goldAgain}`);
    }
    await page.evaluate(() => window.idleGambit.quit());
    const quit = await Promise.race([
      session.exited,
      new Promise((_, reject) => setTimeout(() => reject(new Error("expected the app to exit within 15 s after quit(); it is still running")), 15_000)),
    ]);
    session = null;
    checkEqual(quit.code, 0, "exit code after quit() through the bridge");
    const afterQuit = JSON.parse(fs.readFileSync(saveFile, "utf8"));
    check(afterQuit.version === SAVE_VERSION && afterQuit.mates >= matesAtClose, "save still there after quit()");

    // ---------------------------------------------------------------- a version 2 save on disk
    const v2Saves = path.join(v2UserData, "saves");
    fs.mkdirSync(v2Saves, { recursive: true });
    const v2Raw = JSON.stringify({ ...V2_SAVE, lastSeen: Date.now() });
    fs.writeFileSync(path.join(v2Saves, "save.json"), v2Raw);
    session = await launch(electron, v2UserData, {
      enter: "New game",
      intro: "skip",
      onTitle: async (title) => {
        const line = (await title.getByTestId("title-legacy").innerText()).trim();
        checkEqual(line, LEGACY_LINE, "title screen line for a version 2 save");
        checkEqual(await title.getByRole("button", { name: "Continue", exact: true }).count(), 0, "Continue buttons over a version 2 save");
      },
    });
    page = session.page;
    const unreadable = path.join(v2Saves, "save.unreadable.json");
    check(fs.existsSync(unreadable), "the version 2 save is kept as saves/save.unreadable.json");
    check(fs.readFileSync(unreadable, "utf8") === v2Raw, "the kept copy is the version 2 save, byte for byte");
    checkEqual(await readCount(page, "mates-value"), 0, "checkmates of the new game started over a version 2 save");
    await makeCheckmates(page, 1);
    await page.evaluate(() => window.idleGambit.quit());
    const v2Quit = await Promise.race([
      session.exited,
      new Promise((_, reject) => setTimeout(() => reject(new Error("expected the app to exit within 15 s after quit(); it is still running")), 15_000)),
    ]);
    session = null;
    checkEqual(v2Quit.code, 0, "exit code after quit() over the version 2 save");
    checkEqual(JSON.parse(fs.readFileSync(path.join(v2Saves, "save.json"), "utf8")).version, SAVE_VERSION, "the new game is written as version");
    check(fs.readFileSync(unreadable, "utf8") === v2Raw, "the kept copy is unchanged after the new game was saved");

    if (problems.length > 0) throw new Error(`Console or page errors:\n  ${problems.join("\n  ")}`);
    log("PASSED");
  } finally {
    if (session) await session.app.close().catch(() => {});
    // Windows may hold files of a process that just exited for a moment; never mask the result.
    for (const dir of [userData, v2UserData]) {
      try {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
      } catch (err) {
        log(`note - could not remove ${dir}: ${err && err.message}`);
      }
    }
  }
}

main().catch((err) => {
  console.error(`[smoke] FAILED: ${err && err.stack ? err.stack : err}`);
  if (problems.length > 0) console.error(`[smoke] console/page errors:\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
});
