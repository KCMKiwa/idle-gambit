// The contract between the desktop shell and the game (SPEC §11). In the Electron build,
// `desktop/preload.cjs` exposes `window.idleGambit`; in a browser and during prerender there is
// no bridge and `getDesktop()` returns null. The game reaches the shell only through this file.

export type DesktopPlatform = "win32" | "darwin" | "linux";

export interface DesktopBridge {
  platform: DesktopPlatform;
  /** App version from package.json. */
  version: string;
  loadSave(): Promise<string | null>;
  writeSave(raw: string): Promise<boolean>;
  /** Synchronous write for shutdown (pagehide / beforeunload). */
  writeSaveSync(raw: string): boolean;
  /** Keeps a copy of an unreadable save next to the real one. */
  backupSave(raw: string): Promise<boolean>;
  isFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): Promise<void>;
  /** Fires when fullscreen changes from outside (F11, Alt+Enter). Returns an unsubscribe function. */
  onFullscreenChange(cb: (on: boolean) => void): () => void;
  quit(): void;
  steamAvailable(): Promise<boolean>;
  /** Earned achievement ids (game ids such as "first-solve"); unknown ids are ignored. */
  unlockAchievements(ids: string[]): void;
}

declare global {
  interface Window {
    /** Set by the Electron preload; absent in a browser. */
    idleGambit?: DesktopBridge;
  }
}

/** The desktop bridge, or null in a browser and during prerender. */
export function getDesktop(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  try {
    const bridge: unknown = window.idleGambit;
    if (bridge === null || typeof bridge !== "object") return null;
    return typeof (bridge as DesktopBridge).loadSave === "function" ? (bridge as DesktopBridge) : null;
  } catch {
    return null;
  }
}
