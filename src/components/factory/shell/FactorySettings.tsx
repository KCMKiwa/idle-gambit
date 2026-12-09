"use client";

// Settings of version 3 (adapted from the version 2 `SettingsModal`, typed against the version 2
// state): sound, reduced motion, replay the first-minutes coach, fullscreen, CRT filter,
// export / import of the save, and a reset with confirmation.
import { useEffect, useId, useState, type ReactNode } from "react";
import { getDesktop } from "@/lib/desktop";
import { exportSave, importSave, type FactoryAction, type FactoryState } from "@/lib/factory";
import { Icon, type IconName } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Switch } from "@/components/ui/Switch";

export interface FactorySettingsProps {
  state: FactoryState;
  dispatch: (action: FactoryAction) => void;
  onClose: () => void;
  /** Loads an imported save (the root replays the time away). */
  onImport: (state: FactoryState) => void;
  /** Erases the save and starts a new game. */
  onReset: () => void;
  /** Shows the three-panel intro again (the root closes the settings and opens it). */
  onReplayIntro: () => void;
}

function fullscreenElement(): Element | null {
  try {
    return typeof document !== "undefined" ? document.fullscreenElement : null;
  } catch {
    return null;
  }
}

async function toggleFullscreen(): Promise<void> {
  try {
    const desktop = getDesktop();
    if (desktop) await desktop.setFullscreen(!(await desktop.isFullscreen()));
    else if (fullscreenElement()) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // Not allowed or not supported: nothing to do.
  }
}

function Section({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return (
    <section className="ig-card mb-3 bg-panel! p-3 last:mb-1">
      <h3 className="mb-3 flex items-center gap-2 text-[20px]">
        <Icon name={icon} scale={2} />
        <span className="ig-heading text-text">{title}</span>
      </h3>
      {children}
    </section>
  );
}

const HINT = "mt-1 text-[18px] text-muted";

export function FactorySettings({ state, dispatch, onClose, onImport, onReset, onReplayIntro }: FactorySettingsProps) {
  const { settings } = state;
  const volumeId = useId();
  const importId = useId();
  const [exported] = useState(() => exportSave(state));
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => fullscreenElement() !== null);
  const [onDesktop] = useState(() => getDesktop() !== null);

  useEffect(() => {
    const desktop = getDesktop();
    if (desktop) {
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
      setImportError("That is not a valid Idle Gambit save of version 3. Paste the full export string.");
      return;
    }
    setImportError(null);
    onImport(imported);
  };

  return (
    <Modal title="Settings" tone="plain" onClose={onClose} icon={<Icon name="cog" scale={3} />}>
      <Section title="Sound" icon={settings.muted ? "speakerMuted" : "speaker"}>
        <div className="flex flex-wrap items-center gap-4">
          <label htmlFor={volumeId} className="text-[20px] text-text">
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
            className="ig-range w-44"
          />
          <span className="w-14 text-[20px] text-text">{Math.round(settings.volume * 100)} %</span>
          <Switch label="Mute" checked={settings.muted} onChange={(v) => dispatch({ type: "setSetting", key: "muted", value: v })} />
        </div>
      </Section>

      <Section title="Gameplay" icon="hourglass">
        <div className="flex flex-col items-start gap-3">
          <div>
            <Switch
              label="Reduced motion"
              checked={settings.reducedMotion}
              onChange={(v) => dispatch({ type: "setSetting", key: "reducedMotion", value: v })}
            />
            <p className={HINT}>Effects become instant; nothing hops, slides or shakes.</p>
          </div>
          <div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => {
                  dispatch({ type: "tutorialRestart" });
                  onClose();
                }}
              >
                Replay tutorial
              </Button>
              <Button size="sm" onClick={onReplayIntro}>
                Replay the intro
              </Button>
            </div>
            <p className={HINT}>The knight shows the first steps again; the intro tells the story of the bench.</p>
          </div>
        </div>
      </Section>

      <Section title="Display" icon="star">
        <div className="flex flex-col items-start gap-3">
          <div>
            <Switch label="Fullscreen" checked={isFullscreen} onChange={() => void toggleFullscreen()} />
            {onDesktop ? <p className={HINT}>F11 or Alt+Enter</p> : null}
          </div>
          <div>
            <Switch label="CRT filter" checked={settings.crt} onChange={(v) => dispatch({ type: "setSetting", key: "crt", value: v })} />
            <p className={HINT}>Scanlines and a soft vignette on the background, never over text.</p>
          </div>
        </div>
      </Section>

      <Section title="Export save" icon="check">
        <textarea
          readOnly
          aria-label="Export string"
          value={exported}
          onFocus={(e) => e.currentTarget.select()}
          rows={3}
          className="ig-inset w-full resize-none p-2 font-mono text-[18px] break-all text-muted"
        />
        <div className="mt-2 flex items-center gap-3">
          <Button size="sm" onClick={() => void copy()}>
            Copy
          </Button>
          {copied === "done" ? <span className="text-[18px] text-good">Copied to the clipboard.</span> : null}
          {copied === "failed" ? <span className="text-[18px] text-bad">Copy failed. Select the text and copy it by hand.</span> : null}
        </div>
      </Section>

      <Section title="Import save" icon="coin">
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
          className="ig-inset w-full resize-none p-2 font-mono text-[18px] break-all text-text placeholder:text-muted"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            onClick={doImport}
            disabled={importText.trim().length === 0}
            title={importText.trim().length === 0 ? "Paste an export string first" : "Load this save"}
          >
            Import
          </Button>
          <span className="text-[18px] text-muted">Replaces your current factory.</span>
        </div>
        {importError ? (
          <p role="alert" className="mt-2 text-[18px] text-bad">
            {importError}
          </p>
        ) : null}
      </Section>

      <Section title="Reset game" icon="heartBroken">
        <p className="mb-3 text-[18px] text-muted">Erases everything: factory, checkmates, achievements. Settings stay.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="danger" size="sm" onClick={() => (confirmReset ? onReset() : setConfirmReset(true))}>
            {confirmReset ? "Click again to erase everything" : "Reset game"}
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
