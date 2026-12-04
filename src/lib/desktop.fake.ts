// Test helper (not used by the app): an in-memory desktop bridge whose functions are Vitest mocks.
// `installFakeDesktop` puts it on `window.idleGambit`; remove it again with `uninstallFakeDesktop`.
import { vi } from "vitest";
import type { DesktopBridge } from "./desktop";

export interface FakeDesktop extends DesktopBridge {
  /** The save "on disk" (null = no save). */
  disk: string | null;
  /** Fires the listeners registered through `onFullscreenChange`. */
  emitFullscreen(on: boolean): void;
}

export function fakeDesktop(disk: string | null = null): FakeDesktop {
  const listeners = new Set<(on: boolean) => void>();
  let fullscreen = false;
  const fake: FakeDesktop = {
    disk,
    platform: "linux",
    version: "0.1.0",
    loadSave: vi.fn(async () => fake.disk),
    writeSave: vi.fn(async (raw: string) => {
      fake.disk = raw;
      return true;
    }),
    writeSaveSync: vi.fn((raw: string) => {
      fake.disk = raw;
      return true;
    }),
    backupSave: vi.fn(async () => true),
    isFullscreen: vi.fn(async () => fullscreen),
    setFullscreen: vi.fn(async (on: boolean) => {
      fullscreen = on;
      fake.emitFullscreen(on);
    }),
    onFullscreenChange: vi.fn((cb: (on: boolean) => void) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    }),
    quit: vi.fn(),
    steamAvailable: vi.fn(async () => false),
    unlockAchievements: vi.fn(),
    emitFullscreen(on: boolean) {
      fullscreen = on;
      for (const cb of listeners) cb(on);
    },
  };
  return fake;
}

export function installFakeDesktop(disk: string | null = null): FakeDesktop {
  const fake = fakeDesktop(disk);
  window.idleGambit = fake;
  return fake;
}

export function uninstallFakeDesktop(): void {
  delete window.idleGambit;
}
