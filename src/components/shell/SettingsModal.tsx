"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { getDesktop } from "@/lib/desktop";
import { exportSave, importSave, type GameAction, type GameState } from "@/lib/game";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Switch } from "@/components/ui/Switch";

export interface SettingsModalProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  onClose: () => void;
  /** Loads an imported save (Game dispatches `load` and `applyOffline`). */
  onImport: (state: GameState) => void;
  /** Erases the save and starts over. */
  onHardReset: () => void;
}

function fullscreenElement(): Element | null {
  try {
    return typeof document !== "undefined" ? document.fullscreenElement : null;
  } catch {
    return null;
  }
}

/** Desktop shell: the window's fullscreen through the bridge. Browser: the Fullscreen API. */
async function toggleFullscreen(): Promise<void> {
  try {
    const desktop = getDesktop();
    if (desktop) await desktop.setFullscreen(!(await desktop.isFullscreen()));
    else if (fullscreenElement()) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // Not allowed or not supported (e.g. iOS Safari): nothing to do.
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line py-4 first:pt-0 last:border-b-0 last:pb-0">
      <h3 className="mb-3 font-serif text-base text-text">{title}</h3>
      {children}
    </section>
  );
}

/** Sound, timers, motion, display (fullscreen), export/import and hard reset. */
export function SettingsModal({ state, dispatch, onClose, onImport, onHardReset }: SettingsModalProps) {
  const { settings } = state;
  const volumeId = useId();
  const importId = useId();
  // The export string is taken once when the modal opens; the game keeps ticking meanwhile.
  const [exported] = useState(() => exportSave(state));
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => fullscreenElement() !== null);
  // The desktop shell toggles fullscreen with F11 / Alt+Enter as well.
  const [onDesktop] = useState(() => getDesktop() !== null);

  useEffect(() => {
    const desktop = getDesktop();
    if (desktop) {
      // The window's state, also when F11 / Alt+Enter change it while the modal is open.
      let live = true;
      desktop
        .isFullscreen()
        .then((on) => {
          if (live) setIsFullscreen(on);
        })
        .catch(() => {});
      const unsubscribe = desktop.onFullscreenChange((on) => setIsFullscreen(on));
      return () => {
        live = false;
        unsubscribe();
      };
    }
    const onChange = () => setIsFullscreen(fullscreenElement() !== null);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exported);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  const doImport = () => {
    const imported = importSave(importText, Date.now());
    if (!imported) {
      setImportError("That is not a valid Idle Gambit save. Paste the full export string.");
      return;
    }
    setImportError(null);
    onImport(imported);
  };

  return (
    <Modal title="Settings" onClose={onClose}>
      <Section title="Sound">
        <div className="flex flex-wrap items-center gap-4">
          <label htmlFor={volumeId} className="text-sm text-muted">
            Volume
          </label>
          <input
            id={volumeId}
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(settings.volume * 100)}
            onChange={(e) => dispatch({ type: "setSetting", key: "volume", value: Number(e.target.value) / 100 })}
            className="w-40 accent-brass"
          />
          <span className="w-10 text-sm text-text">{Math.round(settings.volume * 100)} %</span>
          <Switch
            label="Mute"
            checked={settings.muted}
            onChange={(v) => dispatch({ type: "setSetting", key: "muted", value: v })}
          />
        </div>
      </Section>

      <Section title="Gameplay">
        <div className="flex flex-col items-start gap-3">
          <div>
            <Switch
              label="Relaxed timers"
              checked={settings.relaxedTimers}
              onChange={(v) => dispatch({ type: "setSetting", key: "relaxedTimers", value: v })}
            />
            <p className="mt-1 text-xs text-muted">Rival matches give 60 s per exercise instead of 20 s.</p>
          </div>
          <Switch
            label="Reduced motion"
            checked={settings.reducedMotion}
            onChange={(v) => dispatch({ type: "setSetting", key: "reducedMotion", value: v })}
          />
        </div>
      </Section>

      <Section title="Display">
        <Switch label="Fullscreen" checked={isFullscreen} onChange={() => void toggleFullscreen()} />
        {onDesktop ? <p className="mt-1 text-xs text-muted">F11 or Alt+Enter</p> : null}
      </Section>

      <Section title="Export save">
        <textarea
          readOnly
          aria-label="Export string"
          value={exported}
          onFocus={(e) => e.currentTarget.select()}
          rows={3}
          className="w-full resize-none rounded-[8px] border border-line bg-raised p-2 font-mono text-xs break-all text-muted"
        />
        <div className="mt-2 flex items-center gap-3">
          <Button size="sm" onClick={() => void copy()}>
            Copy
          </Button>
          {copied === "done" ? <span className="text-xs text-good">Copied to the clipboard.</span> : null}
          {copied === "failed" ? (
            <span className="text-xs text-bad">Copy failed. Select the text and copy it by hand.</span>
          ) : null}
        </div>
      </Section>

      <Section title="Import save">
        <label htmlFor={importId} className="sr-only">
          Save to import
        </label>
        <textarea
          id={importId}
          value={importText}
          onChange={(e) => {
            setImportText(e.target.value);
            setImportError(null);
          }}
          rows={3}
          placeholder="Paste an export string"
          className="w-full resize-none rounded-[8px] border border-line bg-raised p-2 font-mono text-xs break-all text-text placeholder:text-muted"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button size="sm" onClick={doImport} disabled={importText.trim().length === 0}>
            Import
          </Button>
          <span className="text-xs text-muted">Replaces your current progress.</span>
        </div>
        {importError ? (
          <p role="alert" className="mt-2 text-sm text-bad">
            {importError}
          </p>
        ) : null}
      </Section>

      <Section title="Hard reset">
        <p className="mb-3 text-xs text-muted">Erases everything: progress, Crowns, achievements. Settings stay.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="danger" size="sm" onClick={() => (confirmReset ? onHardReset() : setConfirmReset(true))}>
            {confirmReset ? "Click again to erase everything" : "Hard reset"}
          </Button>
          {confirmReset ? (
            <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
          ) : null}
        </div>
      </Section>
    </Modal>
  );
}
