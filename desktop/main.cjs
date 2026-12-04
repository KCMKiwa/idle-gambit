"use strict";
// Electron main process of Idle Gambit (SPEC §11). Serves the static export (`out/`, built by
// `npm run desktop:build`) through the privileged protocol `app://game/`, opens the one game
// window, remembers its size and fullscreen state, and answers the bridge `window.idleGambit`
// (desktop/preload.cjs, typed in src/lib/desktop.ts): disk saves, fullscreen, quit, Steam.
//
// Environment:
//   IDLE_GAMBIT_DEV=1           load http://localhost:3000 (next dev) instead of app://game/
//   IDLE_GAMBIT_USER_DATA=<dir> use <dir> instead of the per-user data folder (tests)
//   STEAM_APP_ID=<id>           Steam app id to start the Steam API with (see steam.cjs, steam/README.md)
const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, screen, session } = require("electron");
const steam = require("./steam.cjs");
const { CHANNELS, bridgePlatform, parseAchievementIds } = require("./lib/ipc.cjs");
const { createSaveStore, isSaveText } = require("./lib/save-store.cjs");
const { lookupStaticFile, mimeTypeFor } = require("./lib/static-files.cjs");
const { MIN_SIZE, readWindowState, writeWindowState } = require("./lib/window-state.cjs");
const { zoomForContentSize } = require("./lib/window-zoom.cjs");

const APP_NAME = "Idle Gambit";
const BACKGROUND = "#1a1423";
const SCHEME = "app";
const HOST = "game";
const APP_URL = `${SCHEME}://${HOST}/`;
const DEV = process.env.IDLE_GAMBIT_DEV === "1";
const DEV_URL = "http://localhost:3000/";
const START_URL = DEV ? DEV_URL : APP_URL;
const OUT_DIR = path.join(__dirname, "..", "out");
// Read from package.json, not app.getVersion(): that one depends on how Electron was started.
const VERSION = require("../package.json").version;
const WINDOW_STATE_DELAY_MS = 500;

/** Served with every HTML page. Next's static export needs inline scripts and styles. */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

/** Permissions the game may use: clipboard write (Settings → Copy) and HTML fullscreen. */
const ALLOWED_PERMISSIONS = new Set(["clipboard-sanitized-write", "fullscreen"]);

// ---------------------------------------------------------------- before ready
app.setName(APP_NAME);
const userDataOverride = process.env.IDLE_GAMBIT_USER_DATA;
app.setPath("userData", userDataOverride ? path.resolve(userDataOverride) : path.join(app.getPath("appData"), APP_NAME));

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } },
]);

/** webContents ids of the game window(s); only they may use the bridge. */
const trustedContents = new Set();
let mainWindow = null;

function isAppUrl(url) {
  try {
    const u = new URL(url);
    if (DEV) return u.origin === new URL(DEV_URL).origin;
    return u.protocol === `${SCHEME}:` && u.host === HOST;
  } catch {
    return false;
  }
}

function isTrusted(event) {
  if (!event || !event.sender || !trustedContents.has(event.sender.id)) return false;
  let url = "";
  try {
    url = event.senderFrame ? event.senderFrame.url : event.sender.getURL();
  } catch {
    url = event.sender.getURL();
  }
  return isAppUrl(url);
}

function windowFor(event) {
  return isTrusted(event) ? BrowserWindow.fromWebContents(event.sender) : null;
}

function focusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/** No navigation away from the game, no new windows, no webviews (also for any future contents). */
function hardenContents(contents) {
  const block = (event, legacyUrl) => {
    const url = typeof event.url === "string" ? event.url : legacyUrl;
    if (!isAppUrl(url)) event.preventDefault();
  };
  contents.on("will-navigate", block);
  contents.on("will-redirect", block);
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
}

function restrictPermissions(ses) {
  ses.setPermissionRequestHandler((_contents, permission, callback, details) => {
    callback(ALLOWED_PERMISSIONS.has(permission) && isAppUrl(details && details.requestingUrl));
  });
  ses.setPermissionCheckHandler((_contents, permission, requestingOrigin) => {
    return ALLOWED_PERMISSIONS.has(permission) && isAppUrl(requestingOrigin);
  });
}

// ---------------------------------------------------------------- app://game/
function textResponse(status, text) {
  return new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
}

async function serveApp(request) {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return textResponse(400, "Bad request");
  }
  if (url.host !== HOST) return textResponse(404, "Not found");
  if (request.method !== "GET" && request.method !== "HEAD") return textResponse(405, "Method not allowed");
  const { file, status } = lookupStaticFile(OUT_DIR, url.pathname);
  if (file === null) return textResponse(404, "Not found");
  try {
    const body = await fs.promises.readFile(file);
    const type = mimeTypeFor(file);
    const headers = { "content-type": type, "x-content-type-options": "nosniff" };
    if (type.startsWith("text/html")) headers["content-security-policy"] = CSP;
    return new Response(request.method === "HEAD" ? null : body, { status, headers });
  } catch {
    return textResponse(500, "Could not read the file");
  }
}

// ---------------------------------------------------------------- bridge
function registerIpc(saves) {
  ipcMain.on(CHANNELS.info, (event) => {
    event.returnValue = isTrusted(event) ? { platform: bridgePlatform(process.platform), version: VERSION } : null;
  });

  ipcMain.handle(CHANNELS.loadSave, (event) => (isTrusted(event) ? saves.read() : null));
  ipcMain.handle(CHANNELS.writeSave, (event, raw) => isTrusted(event) && isSaveText(raw) && saves.write(raw));
  // Synchronous: the renderer blocks in pagehide/beforeunload until the file is on disk.
  ipcMain.on(CHANNELS.writeSaveSync, (event, raw) => {
    event.returnValue = isTrusted(event) && isSaveText(raw) && saves.write(raw);
  });
  ipcMain.handle(CHANNELS.backupSave, (event, raw) => isTrusted(event) && isSaveText(raw) && saves.backupUnreadable(raw));

  ipcMain.handle(CHANNELS.isFullscreen, (event) => {
    const win = windowFor(event);
    return win ? win.isFullScreen() : false;
  });
  ipcMain.handle(CHANNELS.setFullscreen, (event, on) => {
    const win = windowFor(event);
    if (win && typeof on === "boolean") win.setFullScreen(on);
  });

  ipcMain.on(CHANNELS.quit, (event) => {
    if (isTrusted(event)) app.quit();
  });

  ipcMain.handle(CHANNELS.steamAvailable, (event) => isTrusted(event) && steam.isAvailable() === true);
  ipcMain.on(CHANNELS.unlockAchievements, (event, ids) => {
    if (!isTrusted(event)) return;
    const valid = parseAchievementIds(ids);
    if (!valid || valid.length === 0) return;
    try {
      steam.unlock(valid);
    } catch (err) {
      console.error("Steam achievement unlock failed:", err);
    }
  });
}

// ---------------------------------------------------------------- window
function windowIcon() {
  if (process.platform === "darwin") return undefined; // the app bundle's icon is used
  const file = app.isPackaged ? path.join(process.resourcesPath, "icon.png") : path.join(__dirname, "..", "build", "icon.png");
  return fs.existsSync(file) ? file : undefined;
}

function createWindow() {
  const stateFile = path.join(app.getPath("userData"), "window.json");
  const saved = readWindowState(
    stateFile,
    screen.getAllDisplays().map((d) => d.workArea),
  );
  const options = {
    title: APP_NAME,
    width: saved.width,
    height: saved.height,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    backgroundColor: BACKGROUND,
    show: false,
    fullscreen: saved.fullscreen,
    fullscreenable: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      // A first guess for the virtual resolution (the saved size is the outer size); applyZoom
      // below sets the exact factor as soon as the page loads.
      zoomFactor: zoomForContentSize(saved.width, saved.height),
    },
  };
  if (saved.x !== undefined && saved.y !== undefined) {
    options.x = saved.x;
    options.y = saved.y;
  }
  const icon = windowIcon();
  if (icon) options.icon = icon;

  const win = new BrowserWindow(options);
  mainWindow = win;
  trustedContents.add(win.webContents.id);

  // Virtual resolution (SPEC §11): the window content behaves like a 1280×720 stage that grows
  // with the window (zoom = min(width / 1280, height / 720), at least 1, lib/window-zoom.cjs), so
  // text and sprites grow on a big display instead of staying small. The browser build is unzoomed.
  const applyZoom = () => {
    if (win.isDestroyed()) return;
    const [width, height] = win.getContentSize();
    const zoom = zoomForContentSize(width, height);
    const contents = win.webContents;
    if (Math.abs(contents.getZoomFactor() - zoom) > 1e-6) contents.setZoomFactor(zoom);
  };
  // Fullscreen and display changes can report the new content size a moment after their event.
  let zoomTimer = null;
  const applyZoomSoon = () => {
    applyZoom();
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(applyZoom, 150);
  };
  win.webContents.on("did-finish-load", applyZoom);
  win.webContents.on("dom-ready", applyZoom);
  for (const name of ["resize", "maximize", "unmaximize", "move", "moved"]) win.on(name, applyZoom);
  win.on("enter-full-screen", applyZoomSoon);
  win.on("leave-full-screen", applyZoomSoon);
  // Moving to a display with another scale factor (or changing it) can change the content size.
  screen.on("display-metrics-changed", applyZoomSoon);

  win.once("ready-to-show", () => {
    if (saved.maximized && !saved.fullscreen) win.maximize();
    applyZoom();
    win.show();
  });

  // F11 and Alt+Enter toggle fullscreen before the page sees the key.
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const toggle = input.key === "F11" || (input.key === "Enter" && input.alt && !input.control && !input.meta && !input.shift);
    if (toggle) {
      event.preventDefault();
      if (!input.isAutoRepeat) win.setFullScreen(!win.isFullScreen());
    } else if (DEV && input.key === "F12") {
      event.preventDefault();
      win.webContents.toggleDevTools();
    }
  });

  let stateTimer = null;
  const saveState = () => {
    clearTimeout(stateTimer);
    stateTimer = null;
    if (win.isDestroyed()) return;
    writeWindowState(stateFile, { ...win.getNormalBounds(), fullscreen: win.isFullScreen(), maximized: win.isMaximized() });
  };
  const scheduleStateSave = () => {
    clearTimeout(stateTimer);
    stateTimer = setTimeout(saveState, WINDOW_STATE_DELAY_MS);
  };
  for (const name of ["resize", "move", "maximize", "unmaximize"]) win.on(name, scheduleStateSave);

  const notifyFullscreen = (on) => {
    if (!win.isDestroyed()) win.webContents.send(CHANNELS.fullscreenChanged, on);
    scheduleStateSave();
  };
  win.on("enter-full-screen", () => notifyFullscreen(true));
  win.on("leave-full-screen", () => notifyFullscreen(false));

  win.on("close", saveState);
  win.on("closed", () => {
    clearTimeout(stateTimer);
    clearTimeout(zoomTimer);
    screen.removeListener("display-metrics-changed", applyZoomSoon);
    if (mainWindow === win) mainWindow = null;
  });

  win.webContents.on("render-process-gone", (_event, details) => {
    console.error(`Game renderer stopped: ${details.reason} (exit code ${details.exitCode})`);
  });

  win.loadURL(START_URL).catch((err) => {
    console.error(`Could not load ${START_URL}: ${err && err.message}`);
  });
}

// ---------------------------------------------------------------- lifecycle
function onReady() {
  if (process.platform === "darwin") {
    // macOS always shows a menu bar; keep Quit and the clipboard shortcuts working.
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }]));
  } else {
    Menu.setApplicationMenu(null);
  }
  if (!DEV) {
    if (!fs.existsSync(path.join(OUT_DIR, "index.html"))) {
      dialog.showErrorBox(APP_NAME, "The game files are missing (out/index.html). Run `npm run desktop:build` first.");
      app.quit();
      return;
    }
    protocol.handle(SCHEME, serveApp);
  }
  restrictPermissions(session.defaultSession);
  registerIpc(createSaveStore(path.join(app.getPath("userData"), "saves")));
  createWindow();
}

if (steam.relaunchThroughSteam()) {
  // Opt-in release guard (desktop/steam-config.cjs): the game was started outside Steam and the
  // Steam client is starting it again. Nothing has been opened yet.
  app.exit(0);
} else if (!app.requestSingleInstanceLock()) {
  // Another copy is running; it focuses its window (second-instance below).
  app.quit();
} else {
  // Steam starts before `ready`: the overlay's Chromium switches (steamworks.js
  // electronEnableSteamOverlay) only take effect when appended before the app is ready, and the
  // Steam API must be running before the window's graphics are created. Never throws.
  steam.init();
  app.on("second-instance", focusWindow);
  app.on("web-contents-created", (_event, contents) => hardenContents(contents));
  // A game: closing the window quits, on macOS too.
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", () => {
    try {
      steam.shutdown();
    } catch (err) {
      console.error("Steam shutdown failed:", err);
    }
  });
  app
    .whenReady()
    .then(onReady)
    .catch((err) => {
      console.error(err);
      app.exit(1);
    });
}
