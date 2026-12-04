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
// What it does, with a fresh user-data folder (IDLE_GAMBIT_USER_DATA): check the version 2 title
// screen, skip the intro, close the lesson card, solve pawn exercises by clicking the ★ target square the pawn can reach, check Insight > 0,
// check the bridge (platform, version, steamAvailable() false, no Node in the page), check the
// virtual resolution (zoom factor follows the window size, no page scroll), toggle fullscreen
// through the bridge and with F11, close the window, check saves/save.json (written on
// close), relaunch and find the same Insight (read once the counter has stopped rolling), then
// quit through the bridge. Then a version 1 save file is put on disk in a second fresh folder: it
// must load (its title on the title screen, its Insight in the game) without the intro or the
// tutorial. Any console error or page error fails the run. Exit code 0 = passed.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, electronArgs, noSandboxReason, requirePlaywright } = require("./shared.cjs");

const STEP_TIMEOUT_MS = 30_000;
// macOS animates fullscreen into its own Space; give every transition time.
const FULLSCREEN_TIMEOUT_MS = 20_000;
const EXERCISES_TO_SOLVE = 2;
/** Below this content size the layout reflows (SPEC §11 window minimum); no-scroll is not promised. */
const LAYOUT_MIN = [1024, 640];
/** The title screen's tagline since version 2. */
const TAGLINE = "Learn chess. Teach it. Become Club Champion.";
/** What the game writes into saves/save.json (SAVE_VERSION in src/lib/game/constants.ts). */
const SAVE_VERSION = 2;
/**
 * A save as version 1 wrote it: no `chapters`, `play`, `tutorial` or `stats.checkmates`. Title 3
 * (Sir Knightley beaten) is "Hobby Player" in version 2.
 */
const V1_SAVE = {
  version: 1,
  insight: 12345,
  runInsight: 5e6,
  combo: 0,
  stats: { totalInsight: 9e7, manualSolves: 420, mistakes: 17, bestCombo: 31, matchesWon: 3, studentsHired: 60, timePlayedMs: 7_200_000 },
  lessons: {
    pawn: { unlocked: true, students: 30, mastery: 120 },
    rook: { unlocked: true, students: 20, mastery: 90 },
    bishop: { unlocked: true, students: 10, mastery: 40 },
  },
  titles: 3,
  bestTitle: 3,
  achievements: ["first-solve", "solves-10", "solves-100", "first-student", "title-1", "title-2", "title-3"],
  introSeen: ["pawn", "rook", "bishop"],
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

/** `onTitle(page)` runs on the title screen, before Start or Continue is clicked. */
async function launch(electron, userData, onTitle = null) {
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
  await page.locator('[data-testid="insight-value"]').waitFor();
  // Every launch opens on the title screen: "Start" for a fresh save, "Continue" otherwise.
  const enter = page.getByRole("button", { name: /^(Start|Continue)$/ });
  await enter.waitFor();
  if (onTitle) await onTitle(page);
  await enter.click();
  await enter.waitFor({ state: "detached" });
  return { app, page, exited };
}

async function readInsight(page) {
  const text = await page.locator('[data-testid="insight-value"]').innerText();
  return Number(text.replace(/[^0-9.]/g, ""));
}

/**
 * The Insight counter once it has stopped rolling: after a reward it rolls up for about half a
 * second (useRollingNumber), so a single read can catch an in-between value.
 */
async function readSettledInsight(page) {
  let last = await readInsight(page);
  return poll(async () => {
    await page.waitForTimeout(700);
    const now = await readInsight(page);
    const settled = now === last;
    last = now;
    return settled ? { value: now } : null;
  }, "the Insight counter to stop rolling").then((r) => r.value);
}

/** Squares a white pawn on `square` (e.g. "b6") can move to, from the board's aria labels. */
function pawnMoves(square, labels) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]);
  const at = (f, r) => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? `${String.fromCharCode(97 + f)}${r}` : null);
  const occupant = (sq) => labels.find((l) => new RegExp(`^(white|black) \\w+ on ${sq}(,|$)`).test(l)) ?? null;
  const moves = [];
  const one = at(file, rank + 1);
  if (one && !occupant(one)) {
    moves.push(one);
    const two = at(file, rank + 2);
    if (rank === 2 && two && !occupant(two)) moves.push(two);
  }
  for (const df of [-1, 1]) {
    const diag = at(file + df, rank + 1);
    if (diag && occupant(diag)?.startsWith("black")) moves.push(diag);
  }
  return moves;
}

async function solvePawnExercise(page) {
  const labels = await page
    .locator("button[aria-label]")
    .evaluateAll((els) =>
      els.map((el) => el.getAttribute("aria-label") ?? "").filter((l) => /^(empty [a-h][1-8]|(white|black) \w+ on [a-h][1-8])/.test(l)),
    );
  if (labels.length !== 64) throw new Error(`Expected 64 board squares, found ${labels.length}`);
  const pawnLabel = labels.find((l) => /^white pawn on [a-h][1-8]/.test(l));
  if (!pawnLabel) throw new Error(`No white pawn on the board: ${labels.join(" | ")}`);
  const pawn = pawnLabel.slice("white pawn on ".length, "white pawn on ".length + 2);
  const targets = labels.filter((l) => l.includes(", target")).map((l) => l.match(/([a-h][1-8]), target/)[1]);
  const goal = pawnMoves(pawn, labels).find((sq) => targets.includes(sq));
  if (!goal) throw new Error(`No ★ the pawn on ${pawn} can reach (targets: ${targets.join(", ")})`);
  const before = await readInsight(page);
  if (!pawnLabel.includes("selected")) await page.getByRole("button", { name: pawnLabel, exact: true }).click();
  await page.locator(`button[aria-label*="${goal}, target"]`).first().click();
  await poll(async () => (await readInsight(page)) > before, "Insight to grow after the move");
  const feedback = page.locator('[aria-live="polite"]').first();
  const tone = (await feedback.getAttribute("class")) ?? "";
  check(tone.includes("text-good"), `pawn ${pawn} → ${goal} (★) is accepted: "${(await feedback.innerText()).trim()}"`);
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
  const v1UserData = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-smoke-v1-"));
  log(`${packaged ? `packaged app ${executablePath}` : "electron on out/"}, user data ${userData}`);
  log(`${process.platform} ${process.arch}, node ${process.version}, sandbox ${noSandboxReason() ? `off (--no-sandbox: ${noSandboxReason()})` : "on"}`);

  let session = null;
  try {
    // ---------------------------------------------------------------- first run
    session = await launch(electron, userData, async (title) => {
      check(await title.getByText(TAGLINE, { exact: true }).isVisible(), `title screen shows "${TAGLINE}"`);
      check(await title.getByRole("button", { name: "Start", exact: true }).isVisible(), "title screen offers Start for a fresh save");
    });
    let { page } = session;
    checkEqual(page.url(), "app://game/", "the game is served from");
    checkEqual(await page.title(), "Idle Gambit", "window title");

    // A new player gets the intro first (SPEC §12.5); the smoke test skips it.
    const intro = page.getByTestId("intro-overlay");
    await intro.waitFor();
    await intro.getByRole("button", { name: "Skip", exact: true }).click();
    await intro.waitFor({ state: "detached" });
    log("intro skipped");
    await page.getByRole("button", { name: "Start training" }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    log("lesson intro closed");

    for (let i = 0; i < EXERCISES_TO_SOLVE; i++) {
      if (i > 0) await page.waitForTimeout(1_500); // the next exercise follows after ~0.9 s (a click would skip it)
      await solvePawnExercise(page);
    }
    const insight = await poll(() => readInsight(page), "Insight above 0");
    check(insight > 0, `Insight is ${insight}`);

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

    const insightAtClose = await readSettledInsight(page);
    const savedBeforeClose = fs.existsSync(saveFile);
    log(`save.json before closing: ${savedBeforeClose ? "present (autosave)" : "absent"}`);
    const exit = await closeWindowAndWait(session.app, session.exited);
    session = null;
    checkEqual(exit.code, 0, "exit code after the window was closed");

    check(fs.existsSync(saveFile), `saves/save.json exists after closing (${saveFile})`);
    const saved = JSON.parse(fs.readFileSync(saveFile, "utf8"));
    checkEqual(saved !== null && typeof saved === "object" ? saved.version : saved, SAVE_VERSION, "save.json version");
    // The top bar rounds (2.111 shows as "2.1").
    const closeEnough = Math.abs(saved.insight - insightAtClose) <= Math.max(0.05, insightAtClose * 0.005);
    check(closeEnough, `save.json holds the Insight shown at close: expected about ${insightAtClose}, found ${saved.insight}`);
    check(fs.existsSync(path.join(userData, "window.json")), "window.json written");

    // ---------------------------------------------------------------- second run
    session = await launch(electron, userData);
    page = session.page;
    await poll(async () => (await readInsight(page)) > 0, "Insight after relaunch");
    const insightAgain = await readSettledInsight(page);
    check(insightAgain >= insightAtClose, `Insight after relaunch: expected at least ${insightAtClose}, found ${insightAgain}`);
    await page.evaluate(() => window.idleGambit.quit());
    const quit = await Promise.race([
      session.exited,
      new Promise((_, reject) => setTimeout(() => reject(new Error("expected the app to exit within 15 s after quit(); it is still running")), 15_000)),
    ]);
    session = null;
    checkEqual(quit.code, 0, "exit code after quit() through the bridge");
    check(JSON.parse(fs.readFileSync(saveFile, "utf8")).insight >= insightAtClose, "save still there after quit()");

    // ---------------------------------------------------------------- a version 1 save on disk
    const v1Saves = path.join(v1UserData, "saves");
    fs.mkdirSync(v1Saves, { recursive: true });
    fs.writeFileSync(path.join(v1Saves, "save.json"), JSON.stringify({ ...V1_SAVE, lastSeen: Date.now() }));
    session = await launch(electron, v1UserData, async (title) => {
      const summary = (await title.getByTestId("title-summary").innerText()).trim();
      check(summary.includes("Hobby Player"), `title screen shows the version 1 progress: "${summary}"`);
      check(await title.getByRole("button", { name: "Continue", exact: true }).isVisible(), "title screen offers Continue");
    });
    page = session.page;
    const v1Insight = await poll(async () => {
      const value = await readInsight(page);
      return value >= V1_SAVE.insight ? value : null;
    }, `Insight of at least ${V1_SAVE.insight} from the version 1 save`);
    check(true, `version 1 save loaded with ${v1Insight} Insight`);
    await page.waitForTimeout(1_500);
    checkEqual(await page.getByTestId("intro-overlay").count(), 0, "intro overlays for the version 1 save");
    checkEqual(await page.getByTestId("tutorial-coach").count(), 0, "tutorial bubbles for the version 1 save");
    checkEqual(await page.getByRole("dialog").count(), 0, "dialogs open over the version 1 save");
    await page.evaluate(() => window.idleGambit.quit());
    const v1Quit = await Promise.race([
      session.exited,
      new Promise((_, reject) => setTimeout(() => reject(new Error("expected the app to exit within 15 s after quit(); it is still running")), 15_000)),
    ]);
    session = null;
    checkEqual(v1Quit.code, 0, "exit code after quit() with the version 1 save");
    checkEqual(JSON.parse(fs.readFileSync(path.join(v1Saves, "save.json"), "utf8")).version, SAVE_VERSION, "the version 1 save is written back as version");

    if (problems.length > 0) throw new Error(`Console or page errors:\n  ${problems.join("\n  ")}`);
    log("PASSED");
  } finally {
    if (session) await session.app.close().catch(() => {});
    // Windows may hold files of a process that just exited for a moment; never mask the result.
    for (const dir of [userData, v1UserData]) {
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
