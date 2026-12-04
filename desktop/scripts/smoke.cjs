"use strict";
// End-to-end smoke test of the desktop game (npm run desktop:smoke; not part of npm run check).
//
//   npm run desktop:build                       # writes out/ (once)
//   npm run desktop:smoke                       # Electron from node_modules on out/
//   npm run desktop:smoke -- <executable>       # a packaged build, e.g. release/linux-unpacked/idle-gambit
//   npm run desktop:smoke -- --screenshot=<png> # also saves a screenshot of the window
//
// Headless Linux (CI, containers): xvfb-run -a npm run desktop:smoke
// --no-sandbox is added automatically when running as root on Linux. Needs Playwright with its
// Electron support (`require("playwright")`); it is not a project dependency.
//
// What it does, with a fresh user-data folder (IDLE_GAMBIT_USER_DATA): close the lesson intro,
// solve pawn exercises by clicking the ★ target square the pawn can reach, check Insight > 0,
// check the bridge (platform, version, steamAvailable() false, no Node in the page), check the
// virtual resolution (zoom factor follows the window size, no page scroll), toggle fullscreen
// through the bridge and with F11, close the window, check saves/save.json (written on
// close), relaunch and find the same Insight (read once the counter has stopped rolling), then
// quit through the bridge. Any console error or page error fails the run. Exit code 0 = passed.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, electronArgs, requirePlaywright } = require("./shared.cjs");

const STEP_TIMEOUT_MS = 30_000;
const EXERCISES_TO_SOLVE = 2;

const argv = process.argv.slice(2);
const screenshotArg = argv.find((a) => a.startsWith("--screenshot="));
const screenshotPath = screenshotArg ? path.resolve(screenshotArg.slice("--screenshot=".length)) : null;
const executableArg = argv.find((a) => !a.startsWith("--"));
const packaged = executableArg !== undefined;
const executablePath = packaged ? path.resolve(executableArg) : require("electron");
const expectedVersion = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const expectedPlatform = process.platform === "win32" || process.platform === "darwin" ? process.platform : "linux";

const problems = [];

function log(message) {
  console.log(`[smoke] ${message}`);
}

function check(condition, message) {
  if (!condition) throw new Error(`Check failed: ${message}`);
  log(`ok - ${message}`);
}

async function poll(fn, what, timeout = 10_000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what} (last value: ${JSON.stringify(last)})`);
}

async function launch(electron, userData) {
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
  return Promise.race([exited, new Promise((_, reject) => setTimeout(() => reject(new Error("app did not exit after closing its window")), 15_000))]);
}

async function main() {
  const { _electron: electron } = requirePlaywright();
  if (!packaged && !fs.existsSync(path.join(ROOT, "out", "index.html"))) {
    throw new Error("out/index.html is missing: run `npm run desktop:build` first.");
  }
  if (packaged && !fs.existsSync(executablePath)) throw new Error(`No executable at ${executablePath}`);
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-smoke-"));
  const saveFile = path.join(userData, "saves", "save.json");
  log(`${packaged ? `packaged app ${executablePath}` : "electron on out/"}, user data ${userData}`);

  let session = null;
  try {
    // ---------------------------------------------------------------- first run
    session = await launch(electron, userData);
    let { page } = session;
    check(page.url() === "app://game/", `the game is served from app://game/ (${page.url()})`);
    check((await page.title()) === "Idle Gambit", "window title is Idle Gambit");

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
    check(bridge.platform === expectedPlatform, `bridge platform is ${bridge.platform}`);
    check(bridge.version === expectedVersion, `bridge version is ${bridge.version}`);
    check(bridge.steam === false, "steamAvailable() is false without Steam");
    check(!bridge.node, "no Node.js globals in the page");
    check(
      bridge.keys ===
        "backupSave,isFullscreen,loadSave,onFullscreenChange,platform,quit,setFullscreen,steamAvailable,unlockAchievements,version,writeSave,writeSaveSync",
      "bridge exposes exactly the contract",
    );

    // Virtual resolution (SPEC §11): the page is zoomed so the window behaves like a 1280×720
    // stage that grows with it. Checked at the current size and at 1920×1080 where the screen
    // allows it (an X screen smaller than that keeps the window smaller: the rule still holds).
    const zoomState = () =>
      session.app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        return { content: win.getContentSize(), zoom: win.webContents.getZoomFactor() };
      });
    const expectedZoom = ([w, h]) => Math.min(4, Math.max(1, Math.min(w / 1280, h / 720)));
    for (const size of [null, [1920, 1080], [1280, 720]]) {
      if (size) {
        await session.app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), size);
      }
      // The zoom factor matches the window, and the page has laid out at the zoomed size.
      let view = null;
      const zoomed = await poll(async () => {
        const z = await zoomState();
        view = await page.evaluate(() => ({
          inner: [window.innerWidth, window.innerHeight],
          scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        }));
        const laidOut = Math.abs(view.inner[0] * z.zoom - z.content[0]) <= 2 && Math.abs(view.inner[1] * z.zoom - z.content[1]) <= 2;
        return Math.abs(z.zoom - expectedZoom(z.content)) < 1e-6 && laidOut ? z : null;
      }, "the zoom factor to follow the window size");
      check(
        view.scroll[0] <= view.inner[0] && view.scroll[1] <= view.inner[1],
        `a ${zoomed.content.join("×")} window is zoomed ×${+zoomed.zoom.toFixed(3)} to a ${view.inner.join("×")} page without scrolling`,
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

    await page.evaluate(() => {
      window.__smokeFullscreen = [];
      window.idleGambit.onFullscreenChange((on) => window.__smokeFullscreen.push(on));
    });
    await page.evaluate(() => window.idleGambit.setFullscreen(true));
    await poll(() => page.evaluate(() => window.idleGambit.isFullscreen()), "fullscreen on");
    await poll(() => page.evaluate(() => window.__smokeFullscreen.includes(true)), "onFullscreenChange(true)");
    await page.evaluate(() => window.idleGambit.setFullscreen(false));
    await poll(async () => !(await page.evaluate(() => window.idleGambit.isFullscreen())), "fullscreen off");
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
    await poll(() => page.evaluate(() => window.idleGambit.isFullscreen()), "fullscreen on after F11");
    await pressKey("Enter", ["alt"]);
    await poll(async () => !(await page.evaluate(() => window.idleGambit.isFullscreen())), "fullscreen off after Alt+Enter");
    check(await page.evaluate(() => window.__smokeFullscreen.join(",") === "true,false,true,false"), "F11 and Alt+Enter toggle fullscreen; the page heard every change");

    const insightAtClose = await readSettledInsight(page);
    const savedBeforeClose = fs.existsSync(saveFile);
    log(`save.json before closing: ${savedBeforeClose ? "present (autosave)" : "absent"}`);
    const exit = await closeWindowAndWait(session.app, session.exited);
    session = null;
    check(exit.code === 0, `app exited with code ${exit.code} after the window was closed`);

    check(fs.existsSync(saveFile), "saves/save.json exists after closing");
    const saved = JSON.parse(fs.readFileSync(saveFile, "utf8"));
    check(saved !== null && typeof saved === "object" && saved.version === 1, "save.json parses as a version 1 save");
    // The top bar rounds (2.111 shows as "2.1").
    const closeEnough = Math.abs(saved.insight - insightAtClose) <= Math.max(0.05, insightAtClose * 0.005);
    check(closeEnough, `save.json holds the Insight shown at close (${saved.insight} ≈ ${insightAtClose})`);
    check(fs.existsSync(path.join(userData, "window.json")), "window.json written");

    // ---------------------------------------------------------------- second run
    session = await launch(electron, userData);
    page = session.page;
    await poll(async () => (await readInsight(page)) > 0, "Insight after relaunch");
    const insightAgain = await readSettledInsight(page);
    check(insightAgain >= insightAtClose, `Insight after relaunch is ${insightAgain} (was ${insightAtClose})`);
    await page.evaluate(() => window.idleGambit.quit());
    const quit = await Promise.race([
      session.exited,
      new Promise((_, reject) => setTimeout(() => reject(new Error("app did not exit after quit()")), 15_000)),
    ]);
    session = null;
    check(quit.code === 0, `quit() through the bridge exits with code ${quit.code}`);
    check(JSON.parse(fs.readFileSync(saveFile, "utf8")).insight >= insightAtClose, "save still there after quit()");

    if (problems.length > 0) throw new Error(`Console or page errors:\n  ${problems.join("\n  ")}`);
    log("PASSED");
  } finally {
    if (session) await session.app.close().catch(() => {});
    fs.rmSync(userData, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(`[smoke] FAILED: ${err && err.stack ? err.stack : err}`);
  if (problems.length > 0) console.error(`[smoke] console/page errors:\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
});
