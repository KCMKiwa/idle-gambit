"use strict";
// Store screenshots for the Steam page (steam/README.md, section 9). Not part of npm run check.
//
//   npm run desktop:build        # writes out/ (once; the script stops if out/index.html is missing)
//   xvfb-run -a -s "-screen 0 1920x1080x24" node steam/scripts/screenshots.cjs
//   ... node steam/scripts/screenshots.cjs 03 05   # only the scenes whose file name starts with these
//
// Needs Playwright with its Electron support (`require("playwright")`, global install; not a
// project dependency). --no-sandbox is added automatically when running as root on Linux.
//
// How: one fresh game is launched and closed to get the save a new game writes. Each scene then
// patches that JSON (progress, lessons, upgrades, `lastSeen` = now, every lesson intro seen),
// writes it to `<temp user data>/saves/save.json`, launches the app on it with the window content
// at exactly 1920×1080, plays its way to the scene, waits until no toast is on screen and no
// finite animation is running, and saves `steam/store/screenshots/<scene>.png`.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, electronArgs, requirePlaywright } = require("../../desktop/scripts/shared.cjs");

const OUT_DIR = path.join(ROOT, "steam", "store", "screenshots");
const WIDTH = 1920;
const HEIGHT = 1080;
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

/** Window content exactly WIDTH × HEIGHT (window.json already asks for it; this makes sure). */
async function sizeWindow(app, page) {
  await app.evaluate(({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win.isFullScreen()) win.setFullScreen(false);
    if (win.isMaximized()) win.unmaximize();
    win.setContentSize(size.width, size.height);
    win.setPosition(0, 0);
  }, { width: WIDTH, height: HEIGHT });
  const exact = async () => {
    const content = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize());
    const inner = await page.evaluate(() => [window.innerWidth, window.innerHeight]);
    return content[0] === WIDTH && content[1] === HEIGHT && inner[0] === WIDTH && inner[1] === HEIGHT ? true : { content, inner };
  };
  try {
    // The X server may shrink the window again right after the resize: it has to stay put.
    await poll(async () => (await exact()) === true && (await sleep(800), await exact()) === true, `a ${WIDTH}×${HEIGHT} window`, 4_000);
    return "window";
  } catch {
    // On an X screen of exactly 1920×1080 without a window manager, Electron keeps the window
    // one pixel short in each direction. The page is then rendered at 1920×1080 through
    // Chromium's device-metrics override instead (same layout, same pixels in the PNG).
    await page.setViewportSize({ width: WIDTH, height: HEIGHT });
    await poll(async () => {
      const v = await page.evaluate(() => [window.innerWidth, window.innerHeight]);
      return v[0] === WIDTH && v[1] === HEIGHT ? true : v;
    }, `a ${WIDTH}×${HEIGHT} viewport`);
    return "viewport override";
  }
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
  await page.getByRole("navigation", { name: "Lessons" }).getByRole("button", { name, exact: true }).click();
  await poll(
    async () =>
      (await page.getByRole("navigation", { name: "Lessons" }).getByRole("button", { name, exact: true }).getAttribute("aria-current")) === "true",
    `lesson ${name} on the board`,
  );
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
 * No finite CSS animation or transition is running. Infinite ones (a hint pulse) and the
 * tick-driven progress bar transitions are not waited for.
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

async function settle(page, seenToasts) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await waitForNoToasts(page, seenToasts);
  await parkMouse(page);
  await waitForStill(page);
}

/**
 * With the Analysis Engine owned, a move is demonstrated every 4 s (0.9 s reveal, then the next
 * exercise, while "+N" floats up for 0.9 s; that float is a new span each time). Waits for the
 * badge, then for the next engine move,
 * then for the next exercise, so the capture lands in the quiet part of the 4 s cycle.
 */
async function waitBetweenEngineMoves(page) {
  await page.getByText("Analysis Engine demonstrating", { exact: true }).waitFor();
  await page.evaluate(
    (timeout) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          observer.disconnect();
          reject(new Error("no Analysis Engine move within the timeout"));
        }, timeout);
        const observer = new MutationObserver((records) => {
          const added = records.some((r) =>
            [...r.addedNodes].some((n) => n instanceof Element && n.matches("span.left-full.pointer-events-none")),
          );
          if (added) {
            clearTimeout(timer);
            observer.disconnect();
            resolve(true);
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }),
    STEP_TIMEOUT_MS,
  );
  await sleep(1_300);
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

const SCENES = [
  {
    file: "01-title.png",
    title: "title screen with progress",
    save: (now) => ({
      insight: 4.1e9,
      runInsight: 2.4e10,
      combo: 4,
      titles: 4,
      bestTitle: 4,
      lessons: MID_LESSONS,
      upgrades: { sharperFocus: 4, deepFocus: 2, comboTraining: 2 },
      achievements: ACH.mid,
      stats: statsFor(MID_LESSONS, {
        totalInsight: 2.4e10,
        hintedSolves: 41,
        mistakes: 63,
        bestCombo: 31,
        matchesWon: 4,
        matchesLost: 2,
        perfectMatches: 2,
        timePlayedMs: 2 * HOUR + 47 * MINUTE,
      }),
      lastSeen: now,
    }),
    async run(page) {
      await page.getByRole("button", { name: "Continue", exact: true }).waitFor();
      await page.getByTestId("title-summary").waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
      await parkMouse(page);
      await waitForStill(page);
      await checkDialogs(page, []);
    },
  },
  {
    file: "02-first-lessons.png",
    title: "early game, Academy tab",
    save: (now) => {
      const lessons = { pawn: lesson(12, 24), rook: lesson(3, 8) };
      return {
        insight: 47,
        runInsight: 980,
        combo: 7,
        lessons,
        upgrades: { sharperFocus: 1 },
        achievements: ACH.early,
        stats: statsFor(lessons, { totalInsight: 980, hintedSolves: 3, mistakes: 4, bestCombo: 12, timePlayedMs: 7 * MINUTE }),
        lastSeen: now,
      };
    },
    async run(page, seenToasts) {
      await enterGame(page);
      await openTab(page, "Academy");
      await pickLesson(page, "The Rook");
      await settle(page, seenToasts);
      await checkDialogs(page, []);
    },
  },
  {
    file: "03-tactics.png",
    title: "Checkmate in One, Insight in the billions",
    save: (now) => ({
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
    }),
    async run(page, seenToasts) {
      await enterGame(page);
      await openTab(page, "Academy");
      await pickLesson(page, "Checkmate in One");
      await settle(page, seenToasts);
      await checkDialogs(page, []);
    },
  },
  {
    file: "04-rival-match.png",
    title: "rival match in progress",
    save: (now) => ({
      // Queenie Gambit (rival 5, 1800 Elo): run Insight 6e10 is 1821 Elo.
      insight: 9.2e9,
      runInsight: 6e10,
      titles: 4,
      bestTitle: 4,
      lessons: MID_LESSONS,
      upgrades: { sharperFocus: 4, deepFocus: 2, comboTraining: 2 },
      achievements: ACH.mid,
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
      lastSeen: now,
    }),
    async run(page, seenToasts) {
      await enterGame(page);
      await settle(page, seenToasts);
      await openTab(page, "Rivals");
      await page.getByRole("button", { name: "Play match", exact: true }).click();
      await page.getByRole("button", { name: "Start match", exact: true }).click();
      const timer = page.getByRole("progressbar", { name: "Time left" });
      await timer.waitFor();
      // A few seconds into the first question: the bar has visibly moved.
      await poll(async () => Number(await timer.getAttribute("aria-valuenow")) <= 17, "the match timer to run");
      await parkMouse(page);
      await waitForStill(page);
      await checkDialogs(page, ["Queenie Gambit"]);
    },
  },
  {
    file: "05-academy-automation.png",
    title: "Upgrades tab, coaches and Analysis Engine",
    save: (now) => ({
      // Title 6 (Master), 2245 Elo; Academy Manager and coaches spend what the students earn.
      insight: 2.2e12,
      runInsight: 4e13,
      combo: 0,
      titles: 6,
      bestTitle: 6,
      lessons: LATE_LESSONS,
      upgrades: { sharperFocus: 6, deepFocus: 3, comboTraining: 2, academyManager: 1, analysisEngine: 1 },
      achievements: ACH.late,
      stats: statsFor(LATE_LESSONS, {
        totalInsight: 4e13,
        hintedSolves: 88,
        mistakes: 140,
        bestCombo: 44,
        engineSolves: 2600,
        matchesWon: 6,
        matchesLost: 3,
        perfectMatches: 3,
        timePlayedMs: 6 * HOUR + 12 * MINUTE,
      }),
      lastSeen: now,
    }),
    async run(page, seenToasts) {
      await enterGame(page);
      await openTab(page, "Upgrades");
      await pickLesson(page, "Forks");
      await settle(page, seenToasts);
      await waitBetweenEngineMoves(page);
      await checkDialogs(page, []);
    },
  },
  {
    file: "06-promotion.png",
    title: "Promotion tab with Crowns",
    save: (now) => ({
      // Fourth run: 34 Crowns earned, 19 spent on five upgrades; the run would promote for 26.
      insight: 6.5e12,
      runInsight: 3.4e13,
      titles: 6,
      bestTitle: 7,
      lessons: LATE_LESSONS,
      upgrades: { sharperFocus: 6, deepFocus: 3, comboTraining: 2, academyManager: 1, analysisEngine: 1 },
      crowns: 15,
      crownsEarned: 34,
      crownUpgrades: {
        openingPreparation: true,
        reputation: true,
        endgameTablebase: true,
        coachingTradition: true,
        grandmastersIntuition: true,
      },
      autoPromote: true,
      achievements: [...ACH.late, "title-7", "first-promotion", "crowns-10"],
      stats: statsFor(LATE_LESSONS, {
        totalInsight: 2.1e15,
        hintedSolves: 120,
        mistakes: 190,
        bestCombo: 52,
        engineSolves: 5400,
        matchesWon: 19,
        matchesLost: 5,
        perfectMatches: 7,
        promotions: 3,
        timePlayedMs: 11 * HOUR + 38 * MINUTE,
      }),
      lastSeen: now,
    }),
    async run(page, seenToasts) {
      await enterGame(page);
      await openTab(page, "Promotion");
      await pickLesson(page, "Special Moves");
      await settle(page, seenToasts);
      await waitBetweenEngineMoves(page);
      await checkDialogs(page, []);
    },
  },
];

// ---------------------------------------------------------------------------------- main

async function shoot(electron, base, scene) {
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
    const work = (async () => {
      const launched = await launch(electron, userData, problems);
      app = launched.app;
      sizing = await sizeWindow(app, launched.page);
      await scene.run(launched.page, seenToasts);
      const file = path.join(OUT_DIR, scene.file);
      await launched.page.screenshot({ path: file });
      return file;
    })();
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${SCENE_TIMEOUT_MS / 1000} s`)), SCENE_TIMEOUT_MS);
    });
    const file = await Promise.race([work, timeout]).finally(() => clearTimeout(timer));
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
  const base = await freshSave(electron);
  log(`fresh save read (version ${base.version}); ${scenes.length} scene(s) → ${path.relative(ROOT, OUT_DIR)}/`);
  for (const scene of scenes) await shoot(electron, base, scene);
  log("done");
}

main().catch((err) => {
  console.error(`[screenshots] FAILED: ${err && err.message ? err.message : err}`);
  process.exitCode = 1;
});
