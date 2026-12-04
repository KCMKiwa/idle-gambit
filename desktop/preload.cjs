"use strict";
// Preload for the game window: exposes `window.idleGambit`, the bridge typed in
// `src/lib/desktop.ts`. It runs sandboxed (contextIsolation + sandbox), so it may only require
// "electron": the channel names below repeat `desktop/lib/ipc.cjs` (`ipc.test.ts` checks them).
// Every function takes and returns plain data only; the main process validates again.
const { contextBridge, ipcRenderer } = require("electron");

const CHANNELS = {
  info: "idle-gambit:info",
  loadSave: "idle-gambit:save-load",
  writeSave: "idle-gambit:save-write",
  writeSaveSync: "idle-gambit:save-write-sync",
  backupSave: "idle-gambit:save-backup",
  isFullscreen: "idle-gambit:fullscreen-get",
  setFullscreen: "idle-gambit:fullscreen-set",
  fullscreenChanged: "idle-gambit:fullscreen-changed",
  quit: "idle-gambit:quit",
  steamAvailable: "idle-gambit:steam-available",
  unlockAchievements: "idle-gambit:achievements-unlock",
};

const info = ipcRenderer.sendSync(CHANNELS.info) || {};

const bridge = {
  platform: info.platform === "win32" || info.platform === "darwin" ? info.platform : "linux",
  version: typeof info.version === "string" ? info.version : "0.0.0",

  loadSave: () => ipcRenderer.invoke(CHANNELS.loadSave),
  writeSave: (raw) => (typeof raw === "string" ? ipcRenderer.invoke(CHANNELS.writeSave, raw) : Promise.resolve(false)),
  writeSaveSync: (raw) => typeof raw === "string" && ipcRenderer.sendSync(CHANNELS.writeSaveSync, raw) === true,
  backupSave: (raw) => (typeof raw === "string" ? ipcRenderer.invoke(CHANNELS.backupSave, raw) : Promise.resolve(false)),

  isFullscreen: () => ipcRenderer.invoke(CHANNELS.isFullscreen),
  setFullscreen: (on) => ipcRenderer.invoke(CHANNELS.setFullscreen, on === true),
  onFullscreenChange: (cb) => {
    if (typeof cb !== "function") return () => {};
    // The IPC event object stays in the preload; the game only gets the boolean.
    const listener = (_event, on) => cb(on === true);
    ipcRenderer.on(CHANNELS.fullscreenChanged, listener);
    return () => {
      ipcRenderer.removeListener(CHANNELS.fullscreenChanged, listener);
    };
  },

  quit: () => {
    ipcRenderer.send(CHANNELS.quit);
  },

  steamAvailable: () => ipcRenderer.invoke(CHANNELS.steamAvailable),
  unlockAchievements: (ids) => {
    if (!Array.isArray(ids)) return;
    ipcRenderer.send(
      CHANNELS.unlockAchievements,
      ids.filter((id) => typeof id === "string"),
    );
  },
};

contextBridge.exposeInMainWorld("idleGambit", bridge);
