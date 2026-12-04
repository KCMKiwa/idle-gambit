"use strict";
// Store screenshots for the Steam page (steam/README.md, section 9). Not part of npm run check.
//
//   npm run desktop:build        # writes out/ (once; the script stops if out/index.html is missing)
//   xvfb-run -a -s "-screen 0 1920x1080x24" node steam/scripts/screenshots.cjs
//   ... node steam/scripts/screenshots.cjs 02 05   # only the scenes whose file name starts with these
//
// Needs Playwright with its Electron support (`require("playwright")`, global install; not a
// project dependency) and the dev dependency `typescript` (to load the rules engine from
// src/lib/chess for the checkmate scene). --no-sandbox is added automatically when running as
// root on Linux.
//
// How: one fresh game is launched and closed to get the save a new game writes. Each scene then
// patches that JSON (progress, lessons, upgrades, `lastSeen` = now, every lesson intro seen),
// writes it to `<temp user data>/saves/save.json`, launches the app on it with the window content
// at exactly 1920×1080 (the shell zooms the 1280×720 stage ×1.5, SPEC §11), plays its way to the
// scene and saves `steam/store/screenshots/<scene>.png`. Still scenes wait until no toast is on
// screen and no finite animation runs; action scenes (a checkmate, the Golden Knight, Promotion)
// are captured at a fixed moment of their animation. Captures come from the window itself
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
/** Toasts stay 4 s each, at most three at a time; a seeded save should raise none. */
const TOAST_WAIT_MS = 30_000;

const HOUR = 3_600_000;
const MINUTE = 60_000;
const ALL_LESSONS = ["pawn", "rook", "bishop", "knight", "queen", "king", "capture", "check", "escape", "values", "mate1", "special", "fork"];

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

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Deep merge of plain objects; arrays and primitives in `patch` replace. */
function merge(base, patch) {
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    out[key] = isObject(value) && isObject(base[key]) ? merge(base[key], value) : value;
  }
  return out;
}

/** The width and height stored in a PNG's IHDR chunk. */
function pngSize(file) {
  const buf = fs.readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

/** The pure rules engine (src/lib/chess, TypeScript) through a transpile-on-require hook. */
function loadChess() {
  const ts = require("typescript");
  const previous = require.extensions[".ts"];
  require.extensions[".ts"] = (module, filename) => {
    const source = fs.readFileSync(filename, "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    module._compile(outputText, filename);
  };
  try {
    return require(path.join(ROOT, "src", "lib", "chess", "index.ts"));
  } finally {
    if (previous) require.extensions[".ts"] = previous;
    else delete require.extensions[".ts"];
  }
}

// ---------------------------------------------------------------------------------- the app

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
  await page.locator('[data-testid="insight-value"]').waitFor();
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

/**
 * Clicks `target` (a Playwright locator) from inside the page and captures the window `delayMs`
 * later; the delay is timed in the main process, right next to the click.
 */
async function clickAndCapture(app, target, delayMs, file) {
  await target.evaluate((el) => el.setAttribute("data-shot-target", ""));
  const selector = "[data-shot-target]";
  const png = await app.evaluate(
    async ({ BrowserWindow }, { selector, delayMs, rect }) => {
      const contents = BrowserWindow.getAllWindows()[0].webContents;
      const clicked = await contents.executeJavaScript(
        `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`,
      );
      if (!clicked) throw new Error(`nothing to click at ${selector}`);
      await new Promise((r) => setTimeout(r, delayMs));
      return (await contents.capturePage(rect)).toPNG().toString("base64");
    },
    { selector, delayMs, rect: CAPTURE_RECT },
  );
  fs.writeFileSync(file, Buffer.from(png, "base64"));
}

async function closeApp(app) {
  const exited = new Promise((resolve) => app.process().once("exit", resolve));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close()).catch(() => {});
  await Promise.race([exited, sleep(15_000)]);
  await app.close().catch(() => {});
}

/** The save a brand-new game writes when its window is closed. */
async function freshSave(electron) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-shots-"));
  try {
    const { app, page } = await launch(electron, userData, []);
    await page.getByRole("button", { name: "Start", exact: true }).waitFor();
    await closeApp(app);
    const file = path.join(userData, "saves", "save.json");
    if (!fs.existsSync(file)) throw new Error("a fresh game wrote no saves/save.json on close");
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------- page helpers

async function enterGame(page) {
  const enter = page.getByRole("button", { name: /^(Start|Continue)$/ });
  await enter.click();
  await enter.waitFor({ state: "detached" });
}

async function openTab(page, label) {
  // An alert dot adds " (something to do)" to the accessible name.
  const tab = page.getByRole("tab", { name: new RegExp(`^${label}\\b`) });
  await tab.click();
  await poll(async () => (await tab.getAttribute("aria-selected")) === "true", `the ${label} tab`);
}

async function pickLesson(page, name) {
  const button = () => page.getByRole("navigation", { name: "Lessons" }).getByRole("button", { name, exact: true });
  await button().click();
  await poll(async () => (await button().getAttribute("aria-current")) === "true", `lesson ${name} on the board`);
}

/** Mouse parked on the empty top-left corner of the title, so no hover state shows. */
async function parkMouse(page) {
  await page.mouse.move(2, 2);
}

/** No toast on screen for a moment; lists any that appeared (a seeded save should raise none). */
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
 * No finite CSS animation or transition is running. Infinite ones (a hint pulse, blinking eyes,
 * working students) and the tick-driven progress bar transitions are not waited for.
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

// ---------------------------------------------------------------------------------- scenes

/** Lesson patch: students, mastery (manual solves) and an optional coach. */
function lesson(students, mastery, coach = false) {
  return { unlocked: true, students, mastery, coach, coachEnabled: coach };
}

function sum(values) {
  return values.reduce((a, b) => a + b, 0);
}

/** stats.manualSolves etc. consistent with the lessons' mastery points. */
function statsFor(lessons, extra) {
  const solves = sum(Object.values(lessons).map((l) => l.mastery));
  const students = sum(Object.values(lessons).map((l) => l.students));
  return { manualSolves: solves, studentsHired: students, ...extra };
}

// Coached lessons hire whenever a student is affordable, so every coached lesson's next student
// costs more than the seeded Insight (~2e10 and up): the balance stays in the billions.
const MID_LESSONS = {
  pawn: lesson(150, 140, true),
  rook: lesson(140, 120, true),
  bishop: lesson(120, 95, true),
  knight: lesson(105, 90, true),
  queen: lesson(88, 75, true),
  king: lesson(72, 60, true),
  capture: lesson(52, 52, true),
  check: lesson(32, 40, true),
  escape: lesson(13, 30, true),
  values: lesson(4, 22),
  mate1: lesson(2, 9),
};

const LATE_LESSONS = {
  pawn: lesson(150, 230, true),
  rook: lesson(150, 210, true),
  bishop: lesson(130, 180, true),
  knight: lesson(120, 170, true),
  queen: lesson(110, 150, true),
  king: lesson(100, 140, true),
  capture: lesson(90, 120, true),
  check: lesson(75, 100, true),
  escape: lesson(60, 85, true),
  values: lesson(50, 70, true),
  mate1: lesson(40, 60, true),
  special: lesson(25, 40, true),
  fork: lesson(10, 18, true),
};

const ACH = {
  early: ["first-solve", "solves-10", "combo-10", "first-student"],
  mid: ["first-solve", "solves-10", "solves-100", "combo-10", "combo-25", "first-student", "students-100", "title-1", "title-2", "title-3", "title-4", "perfect-match"],
};
ACH.late = [...ACH.mid, "solves-1000", "students-1000", "title-5", "title-6"];

/** Title 4 (Expert): coaches everywhere, Insight in the billions. */
function midSave(now, extra = {}) {
  return {
    insight: 3.6e9,
    runInsight: 2.6e10,
    combo: 18,
    titles: 4,
    bestTitle: 4,
    lessons: MID_LESSONS,
    upgrades: { sharperFocus: 4, deepFocus: 2, comboTraining: 2 },
    achievements: ACH.mid,
    stats: statsFor(MID_LESSONS, {
      totalInsight: 2.6e10,
      hintedSolves: 41,
      mistakes: 63,
      bestCombo: 31,
      matchesWon: 4,
      matchesLost: 2,
      perfectMatches: 2,
      timePlayedMs: 2 * HOUR + 47 * MINUTE,
    }),
    lastSeen: now,
    ...extra,
  };
}

/**
 * Second run, title 6 (Master), 2245 Elo; Academy Manager and coaches spend what the students
 * earn; 8 Crowns from the first Promotion.
 */
function lateSave(now, extra = {}) {
  return {
    insight: 2.2e12,
    runInsight: 4e13,
    combo: 0,
    titles: 6,
    bestTitle: 6,
    crowns: 8,
    crownsEarned: 8,
    lessons: LATE_LESSONS,
    upgrades: { sharperFocus: 6, deepFocus: 3, comboTraining: 2, academyManager: 1 },
    achievements: [...ACH.late, "first-promotion"],
    stats: statsFor(LATE_LESSONS, {
      totalInsight: 9e13,
      promotions: 1,
      hintedSolves: 88,
      mistakes: 140,
      bestCombo: 44,
      matchesWon: 6,
      matchesLost: 3,
      perfectMatches: 3,
      timePlayedMs: 6 * HOUR + 12 * MINUTE,
    }),
    lastSeen: now,
    ...extra,
  };
}

/** Fourth run: 34 Crowns earned, 19 spent on five upgrades; the run would promote for 26. */
function promotionSave(now) {
  return {
    insight: 6.5e12,
    runInsight: 3.4e13,
    titles: 6,
    bestTitle: 7,
    lessons: LATE_LESSONS,
    upgrades: { sharperFocus: 6, deepFocus: 3, comboTraining: 2, academyManager: 1 },
    crowns: 15,
    crownsEarned: 34,
    crownUpgrades: {
      openingPreparation: true,
      reputation: true,
      endgameTablebase: true,
      coachingTradition: true,
      grandmastersIntuition: true,
    },
    achievements: [...ACH.late, "title-7", "first-promotion", "crowns-10"],
    stats: statsFor(LATE_LESSONS, {
      totalInsight: 2.1e15,
      hintedSolves: 120,
      mistakes: 190,
      bestCombo: 52,
      matchesWon: 19,
      matchesLost: 5,
      perfectMatches: 7,
      promotions: 3,
      timePlayedMs: 11 * HOUR + 38 * MINUTE,
    }),
    lastSeen: now,
  };
}

const SCENES = [
  {
    file: "01-title.png",
    title: "title screen with progress",
    save: (now) => midSave(now, { insight: 4.1e9, runInsight: 2.4e10, combo: 4 }),
    async run({ app, page, file }) {
      await page.getByRole("button", { name: "Continue", exact: true }).waitFor();
      await page.getByTestId("title-summary").waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      await parkMouse(page);
      await waitForStill(page);
      await checkDialogs(page, []);
      // The knight that runs along the floor (a 9 s loop of 0.75 s hops) is held at the top of a
      // hop, between two pieces, instead of wherever the loop happens to be.
      const held = await page.evaluate(() => {
        const names = [];
        for (const a of document.getAnimations()) {
          names.push(a.animationName ?? "");
          if (a.animationName === "ig-run") a.currentTime = 9000 * 0.43;
          else if (a.animationName === "ig-hop") a.currentTime = 375;
          else continue;
          a.pause();
        }
        return names;
      });
      if (!held.includes("ig-run")) throw new Error("the running knight's animation is missing");
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await sleep(150);
      await capture(app, file);
    },
  },
  {
    file: "02-checkmate.png",
    title: "Checkmate in One solved in a flash: BRILLIANT !! and CHECKMATE! stamps, coins flying",
    save: (now) => midSave(now),
    async run({ app, page, file, seenToasts, chess }) {
      await enterGame(page);
      await openTab(page, "Academy");
      await pickLesson(page, "Checkmate in One");
      await settle(page, seenToasts);
      await checkDialogs(page, []);
      // The mate in one, found with the rules engine; the target square's button.
      const findMate = async () => {
        const position = await readBoard(page, chess);
        const mate = chess.legalMoves(position).find((m) => chess.isCheckmate(chess.applyMove(position, m)));
        if (!mate) throw new Error("no mate in one on the board");
        const from = chess.squareName(mate.from);
        const to = chess.squareName(mate.to);
        const fromButton = page.locator(`button[aria-label*=" on ${from}"]`).first();
        if (!((await fromButton.getAttribute("aria-label")) ?? "").includes("selected")) await fromButton.click();
        const target = page.locator(`button[aria-label^="black "][aria-label*=" on ${to}"], button[aria-label^="empty ${to}"]`).first();
        return { from, to, target };
      };
      // The exercise on screen has waited too long for a speed grade: solve it, then play the
      // next one at once (within 2 s: Brilliant).
      const first = await findMate();
      await first.target.click();
      await page.getByTestId("ring-good").waitFor();
      await page.getByTestId("ring-good").waitFor({ state: "detached" });
      const { from, to, target } = await findMate();
      await parkMouse(page);
      // ~0.55 s after the move: BRILLIANT !! and CHECKMATE! have slammed in on the rim and the
      // coins are on their way to the Insight counter (the next exercise comes at 0.9 s).
      await clickAndCapture(app, target, 550, file);
      const stamps = await page.locator('[data-fx="stamp"]').allInnerTexts();
      log(`  ${from}→${to}; stamps after the capture: ${stamps.join(", ") || "none"}`);
    },
  },
  {
    file: "03-academy.png",
    title: "late game Academy: students at their desks, coaches, Insight in the trillions",
    save: (now) => lateSave(now),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await openTab(page, "Academy");
      await pickLesson(page, "Forks");
      await settle(page, seenToasts);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "04-rival-duel.png",
    title: "rival duel: the first question answered, the rival reacts",
    attempts: 5,
    save: (now) =>
      // Queenie Gambit (rival 5, 1800 Elo): run Insight 6e10 is 1821 Elo.
      midSave(now, {
        insight: 9.2e9,
        runInsight: 6e10,
        combo: 0,
        stats: statsFor(MID_LESSONS, {
          totalInsight: 6e10,
          hintedSolves: 41,
          mistakes: 63,
          bestCombo: 31,
          matchesWon: 4,
          matchesLost: 2,
          perfectMatches: 2,
          timePlayedMs: 3 * HOUR + 5 * MINUTE,
        }),
      }),
    async run({ app, page, file, seenToasts, chess, lastAttempt }) {
      await enterGame(page);
      await settle(page, seenToasts);
      await openTab(page, "Rivals");
      await page.getByRole("button", { name: "Play match", exact: true }).click();
      await page.getByRole("button", { name: "Start match", exact: true }).click();
      const timer = page.getByRole("progressbar", { name: "Time left" });
      await timer.waitFor();
      // A few seconds into the first question: the fuse has visibly burnt down.
      await poll(async () => Number(await timer.getAttribute("aria-valuenow")) <= 17, "the match timer to run");
      await parkMouse(page);
      await waitForStill(page);
      await checkDialogs(page, ["Queenie Gambit"]);
      // A ★ question is answered (the rival reacts, the first pip fills); any other question is
      // shown as it stands.
      const duel = page.getByRole("dialog");
      const position = await readBoard(duel, chess);
      const targets = await duel
        .locator('button[aria-label*=", target"]')
        .evaluateAll((els) => els.map((el) => (el.getAttribute("aria-label") ?? "").match(/([a-h][1-8]), target/)?.[1]).filter(Boolean));
      const move = chess.legalMoves(position).find((m) => targets.includes(chess.squareName(m.to)));
      if (!move) {
        // The questions are random: try another match a few times before settling for this one.
        if (!lastAttempt) throw new RetryScene("the first question has no ★");
        await capture(app, file);
        log("  no ★ question first: the duel as it stands");
        return;
      }
      const from = duel.locator(`button[aria-label*=" on ${chess.squareName(move.from)}"]`).first();
      if (!((await from.getAttribute("aria-label")) ?? "").includes("selected")) await from.click();
      await parkMouse(page);
      const target = duel.locator(`button[aria-label*="${chess.squareName(move.to)}, target"]`).first();
      await clickAndCapture(app, target, 650, file);
      await duel.getByTestId("ring-good").waitFor({ timeout: 1_000 });
      log(`  answered ${chess.squareName(move.from)}→${chess.squareName(move.to)}: ${await page.getByTestId("duel-speech").first().innerText()}`);
    },
  },
  {
    file: "05-golden-knight.png",
    title: "the Golden Knight hopping across the window",
    // The first knight comes after 90 s of play.
    timeoutMs: 150_000,
    save: (now) => midSave(now, { combo: 0 }),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await openTab(page, "Academy");
      await pickLesson(page, "Check");
      await settle(page, seenToasts);
      await checkDialogs(page, []);
      const knight = page.getByTestId("golden-knight");
      await knight.waitFor({ timeout: 120_000 });
      // Captured once it has landed on the board (or, if its route misses the board, a few hops
      // in); a hop takes 0.52 s of the ~0.96 s each jump lasts.
      const field = await page.locator("[data-board-field]").first().boundingBox();
      const onBoard = (b) => b && b.x > field.x && b.x + b.width < field.x + field.width && b.y > field.y && b.y + b.height < field.y + field.height;
      let box = null;
      for (let seen = -1; ; ) {
        await poll(async () => Number(await knight.getAttribute("data-hop")) > seen, "the next hop", 3_000);
        seen = Number(await knight.getAttribute("data-hop"));
        await sleep(560);
        box = await knight.boundingBox();
        if (onBoard(box) || seen >= 8) break;
      }
      if (!box || box.x < 0 || box.y < 0 || box.x + box.width > STAGE.width || box.y + box.height > STAGE.height) {
        throw new Error(`the knight is not inside the window: ${JSON.stringify(box)}`);
      }
      await capture(app, file);
      log(`  knight at hop ${await knight.getAttribute("data-hop")}, ${Math.round(box.x)},${Math.round(box.y)} (stage px)`);
    },
  },
  {
    file: "06-promotion.png",
    title: "Promotion tab with Crowns and Crown upgrades",
    save: (now) => promotionSave(now),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await openTab(page, "Promotion");
      await pickLesson(page, "Special Moves");
      await settle(page, seenToasts);
      await checkDialogs(page, []);
      await capture(app, file);
    },
  },
  {
    file: "07-promotion-ceremony.png",
    title: "Promotion ceremony: the pawn is crowned, Crowns rain",
    // Without Reputation: no rival concedes (and raises a toast) when the new run starts.
    save: (now) => merge(promotionSave(now), { crownUpgrades: { reputation: false }, crowns: 19 }),
    async run({ app, page, file, seenToasts }) {
      await enterGame(page);
      await openTab(page, "Promotion");
      await settle(page, seenToasts);
      await page.getByRole("region", { name: "Promote" }).getByRole("button", { name: /Promote/ }).click();
      const confirm = page.getByRole("button", { name: /^Promote for \d+ Crowns?$/ });
      await confirm.waitFor();
      await parkMouse(page);
      // The pawn is crowned at ~1.35 s, when the Crowns start to rain over the window.
      await clickAndCapture(app, confirm, 2200, file);
      await poll(async () => (await page.getByTestId("ceremony").count()) === 1, "the ceremony", 2_000);
    },
  },
];

// ---------------------------------------------------------------------------------- main

/** Thrown by a scene that wants another try (a random situation did not fit). */
class RetryScene extends Error {}

async function shoot(electron, base, scene, chess, lastAttempt) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-shots-"));
  const problems = [];
  const seenToasts = new Set();
  let app = null;
  let sizing = "";
  try {
    fs.mkdirSync(path.join(userData, "saves"), { recursive: true });
    const save = merge(base, { introSeen: ALL_LESSONS, ...scene.save(Date.now()) });
    fs.writeFileSync(path.join(userData, "saves", "save.json"), JSON.stringify(save));
    fs.writeFileSync(
      path.join(userData, "window.json"),
      JSON.stringify({ x: 0, y: 0, width: WIDTH, height: HEIGHT, fullscreen: false, maximized: false }),
    );
    const file = path.join(OUT_DIR, scene.file);
    const work = (async () => {
      const launched = await launch(electron, userData, problems);
      app = launched.app;
      sizing = await sizeWindow(app, launched.page);
      await scene.run({ app, page: launched.page, file, seenToasts, chess, lastAttempt });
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
    if (err instanceof RetryScene) throw err;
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
  const chess = loadChess();
  const base = await freshSave(electron);
  log(`fresh save read (version ${base.version}); ${scenes.length} scene(s) → ${path.relative(ROOT, OUT_DIR)}/`);
  for (const scene of scenes) {
    const attempts = scene.attempts ?? 1;
    for (let i = 1; i <= attempts; i++) {
      try {
        await shoot(electron, base, scene, chess, i === attempts);
        break;
      } catch (err) {
        if (!(err instanceof RetryScene)) throw err;
        log(`  ${scene.file}: ${err.message}; again (${i + 1}/${attempts})`);
      }
    }
  }
  log("done");
}

main().catch((err) => {
  console.error(`[screenshots] FAILED: ${err && err.message ? err.message : err}`);
  process.exitCode = 1;
});
