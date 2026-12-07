"use client";

// Client root of version 3, the Checkmate Factory (SPEC §13): owns the game state (`reduce` from
// @/lib/factory through `rootReduce`), the 100 ms tick, autosave, the keyboard (Space carves,
// 1–8 attack, Esc pauses), the title screen, the pause menu, settings, credits, toasts, the
// offline report and the first-minutes coach. Lays out the 1280×720 stage: top bar, the workshop
// (left), the hall (centre), the side tabs (right). The drama layer (boss arena, incidents,
// ceremonies) is mounted at all times above the screen and below the dialogs.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  benchView,
  blitzView,
  clearSave,
  counterView,
  createInitialState,
  formatDuration,
  gateStatus,
  leagueInfo,
  loadGameAsync,
  reduce,
  saveGameAsync,
  saveGameOnExit,
  sideTabAlerts,
  tutorialView,
  workshopRows,
  type BuyAmount,
  type FactoryAction,
  type FactoryState,
  type PieceId,
  type UpgradeId,
} from "@/lib/factory";
import { getDesktop } from "@/lib/desktop";
import type { SfxName } from "@/lib/sfx";
import { PieceSprite } from "@/components/art";
import { CrtOverlay, FxProvider } from "@/components/fx";
import { CreditsModal } from "@/components/shell/CreditsModal";
import { BossArena, FactoryCeremonies, IncidentLayer } from "@/components/factory/drama";
import { FactoryCoach } from "./coach/FactoryCoach";
import { Hall } from "./hall/Hall";
import { CoachesTab } from "./panels/CoachesTab";
import { RecordsTab } from "./panels/RecordsTab";
import { UpgradesTab } from "./panels/UpgradesTab";
import { initRoot, rootReduce, type RootAction } from "./root";
import { FactoryOffline } from "./shell/FactoryOffline";
import { FactoryPauseMenu } from "./shell/FactoryPauseMenu";
import { FactorySettings } from "./shell/FactorySettings";
import { FactorySidePanel, type FactoryTabId } from "./shell/FactorySidePanel";
import { FactoryTitleScreen, type FactoryTitleProgress } from "./shell/FactoryTitleScreen";
import { FactoryToasts } from "./shell/FactoryToasts";
import { FactoryTopBar } from "./shell/FactoryTopBar";
import { playThrottled, formatWhole } from "./view";
import { BenchPanel, REPEAT_MS } from "./workshop/BenchPanel";
import { WorkshopRows } from "./workshop/WorkshopRows";

export const TICK_MS = 100;
export const AUTOSAVE_MS = 30_000;

type ModalId = "settings" | "pause" | "credits";

/** Purchases: "buy" when they go through, "wrong" when not. */
const PURCHASES = new Set<FactoryAction["type"]>(["buyWorkshop", "buyBoard", "buyUpgrade", "hireCoach"]);

/**
 * The game clock: wall time minus the time spent paused (title screen, pause menu, settings,
 * offline report). While paused it stands still, so nothing runs: no production, no attacks, no
 * boss fuse, no incident timers. Ticks and actions share it.
 */
interface PauseClock {
  /** Total time paused so far, ms. */
  offset: number;
  /** Wall time the current pause began, null while running. */
  since: number | null;
}

function readClock(p: PauseClock): number {
  return (p.since ?? Date.now()) - p.offset;
}

function setPaused(p: PauseClock, paused: boolean): void {
  if (paused && p.since === null) p.since = Date.now();
  else if (!paused && p.since !== null) {
    p.offset += Date.now() - p.since;
    p.since = null;
  }
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function makeRoot() {
  // A placeholder until the save is read on mount (no clock or storage access during render).
  return initRoot(createInitialState(0, 1));
}

function LoadingShell() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3" aria-busy="true">
      <div className="flex items-center gap-2">
        <PieceSprite type="n" color="w" scale={2} />
        <span className="ig-heading text-2xl uppercase">Idle Gambit</span>
      </div>
      <p className="text-[15px] text-muted">Opening the workshop…</p>
    </div>
  );
}

function soundFor(before: FactoryState, after: FactoryState, action: FactoryAction): SfxName | null {
  const changed = after !== before;
  if (PURCHASES.has(action.type)) return changed ? "buy" : "wrong";
  switch (action.type) {
    case "carve":
    case "breakFreeze":
      return changed ? "click" : null;
    case "attack":
      return changed ? "click" : "wrong";
    default:
      return null;
  }
}

export function FactoryGame() {
  const [root, dispatchRoot] = useReducer(rootReduce, undefined, makeRoot);
  const { game: state, loaded, loadStatus, events } = root;
  const dispatch: (action: FactoryAction) => void = dispatchRoot;
  const [tab, setTab] = useState<FactoryTabId>("upgrades");
  const [modal, setModal] = useState<ModalId | null>(null);
  const [modalReturn, setModalReturn] = useState<ModalId | null>(null);
  const [titleOpen, setTitleOpen] = useState(true);

  const stateRef = useRef<FactoryState>(state);
  const loadedRef = useRef(false);
  // The title screen is up on mount: the clock starts paused (see `readClock`).
  const pauseRef = useRef<PauseClock>({ offset: 0, since: null });
  const clock = useCallback(() => readClock(pauseRef.current), []);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // ---------------------------------------------------------------- load, tick, autosave
  useEffect(() => {
    let cancelled = false;
    setPaused(pauseRef.current, true);
    const now = clock();
    void loadGameAsync(now).then(({ state: save, status }) => {
      if (cancelled) return;
      dispatchRoot({ type: "boot", save, status, now } satisfies RootAction);
      loadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [clock]);

  useEffect(() => {
    if (!loaded) return;
    const id = setInterval(() => {
      if (pauseRef.current.since === null) dispatchRoot({ type: "tick", now: clock() });
    }, TICK_MS);
    return () => clearInterval(id);
  }, [loaded, clock]);

  useEffect(() => {
    if (!loaded) return;
    const save = () => {
      if (loadedRef.current) void saveGameAsync(stateRef.current);
    };
    const saveNow = () => {
      if (loadedRef.current) saveGameOnExit(stateRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
    };
    const onClose = getDesktop() !== null ? saveNow : null;
    const id = setInterval(save, AUTOSAVE_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", saveNow);
    if (onClose) window.addEventListener("beforeunload", onClose);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", saveNow);
      if (onClose) window.removeEventListener("beforeunload", onClose);
    };
  }, [loaded]);

  const achievementKey = state.achievements.join(",");
  useEffect(() => {
    if (!loaded || achievementKey === "") return;
    getDesktop()?.unlockAchievements(achievementKey.split(","));
  }, [loaded, achievementKey]);

  const { reducedMotion } = state.settings;
  useEffect(() => {
    document.documentElement.classList.toggle("reduced-motion", reducedMotion);
  }, [reducedMotion]);

  // ---------------------------------------------------------------- actions
  /** Dispatch with the action's sound (purchases, clicks, refusals). */
  const act = useCallback((action: FactoryAction) => {
    const before = stateRef.current;
    const sound = soundFor(before, reduce(before, action), action);
    if (sound) playThrottled(sound, before.settings, sound === "click" ? 40 : 90);
    dispatchRoot(action);
  }, []);

  const carve = useCallback(() => act({ type: "carve", now: clock() }), [act, clock]);
  const selectBench = useCallback((piece: PieceId) => act({ type: "selectBench", piece }), [act]);
  const buyWorkshop = useCallback((piece: PieceId, amount: BuyAmount) => act({ type: "buyWorkshop", piece, amount }), [act]);
  const breakFreeze = useCallback(() => act({ type: "breakFreeze", now: clock() }), [act, clock]);
  const attack = useCallback((board: number) => act({ type: "attack", board, now: clock() }), [act, clock]);
  const openBrilliancy = useCallback(() => act({ type: "brilliancyOpen", now: clock() }), [act, clock]);
  const benchCoach = useCallback((board: number, benched: boolean) => act({ type: "setCoachBenched", board, benched }), [act]);
  const challenge = useCallback(() => act({ type: "bossStart", now: clock() }), [act, clock]);
  const buyBoard = useCallback(() => act({ type: "buyBoard" }), [act]);
  const buyUpgrade = useCallback((id: UpgradeId) => act({ type: "buyUpgrade", id }), [act]);
  const hireCoach = useCallback((board: number) => act({ type: "hireCoach", board }), [act]);
  const setForeman = useCallback((on: boolean) => act({ type: "setForeman", on }), [act]);
  const skipTutorial = useCallback(() => act({ type: "tutorialSkip" }), [act]);

  const toggleMute = useCallback(() => {
    dispatchRoot({ type: "setSetting", key: "muted", value: !stateRef.current.settings.muted });
  }, []);
  const openSettings = useCallback(() => {
    setModalReturn(null);
    setModal("settings");
  }, []);
  const openCredits = useCallback(() => {
    setModalReturn(null);
    setModal("credits");
  }, []);
  const closeModal = useCallback(() => setModal(null), []);
  const closeSubModal = useCallback(() => {
    setModal(modalReturn);
    setModalReturn(null);
  }, [modalReturn]);
  const pauseTo = useCallback((next: ModalId) => {
    setModalReturn("pause");
    setModal(next);
  }, []);
  const backToTitle = useCallback(() => {
    setModal(null);
    setModalReturn(null);
    setTitleOpen(true);
  }, []);
  const dismissTitle = useCallback(() => setTitleOpen(false), []);
  const quit = useCallback(() => {
    const desktop = getDesktop();
    if (!desktop) return;
    if (loadedRef.current) saveGameOnExit(stateRef.current);
    desktop.quit();
  }, []);
  const newGame = useCallback(() => {
    clearSave();
    dispatchRoot({ type: "reset", now: clock() });
    setTab("upgrades");
  }, [clock]);
  const hardReset = useCallback(() => {
    newGame();
    setModal(null);
    setModalReturn(null);
  }, [newGame]);
  const importState = useCallback((imported: FactoryState) => {
    dispatchRoot({ type: "load", save: imported, now: clock() });
    setModal(null);
    setModalReturn(null);
  }, [clock]);
  const dismissOffline = useCallback(() => dispatchRoot({ type: "dismissOffline" }), []);

  // ---------------------------------------------------------------- what is open
  const offlineOpen = !titleOpen && state.offline !== null;
  const anyOverlay = titleOpen || modal !== null || offlineOpen;
  const fight = state.boss.fight !== null;
  // The boards' "+N" and coins are drawn on the FX canvas above every layer: keep them back while
  // something covers the hall (a fight, a ceremony or the victory card, an open Brilliancy).
  const active = state.incidents.active;
  const hallCovered =
    anyOverlay || fight || state.ceremonies.length > 0 || (active !== null && active.kind === "brilliancy" && active.phase === "open");

  // Pausing stops the game clock (and with it every timer of the game); resuming starts it again.
  useEffect(() => {
    setPaused(pauseRef.current, anyOverlay);
  }, [anyOverlay]);

  // ---------------------------------------------------------------- keyboard
  const blockRef = useRef(true);
  const blockedByOverlay = useRef(true);
  useEffect(() => {
    blockRef.current = anyOverlay || fight;
    blockedByOverlay.current = anyOverlay;
  }, [anyOverlay, fight]);
  const lastRepeat = useRef(0);

  useEffect(() => {
    if (!loaded) return;
    const blocked = (e: KeyboardEvent) =>
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      isTyping(e.target) ||
      blockRef.current ||
      stateRef.current.boss.fight !== null ||
      document.querySelector('[aria-modal="true"]') !== null;
    const onKey = (e: KeyboardEvent) => {
      // Esc pauses during a boss fight too (the fuse stops), but not over another dialog.
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !blockedByOverlay.current &&
        stateRef.current.boss.fight !== null &&
        document.querySelector('[aria-modal="true"]:not([data-testid="boss-arena"])') === null
      ) {
        setModalReturn(null);
        setModal("pause");
        return;
      }
      if (blocked(e)) return;
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        if (e.repeat) {
          const t = performance.now();
          if (t - lastRepeat.current < REPEAT_MS) return;
          lastRepeat.current = t;
        }
        carve();
        return;
      }
      if (e.key === "Escape") {
        setModalReturn(null);
        setModal("pause");
        return;
      }
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= 8 && !e.repeat) {
        const s = stateRef.current;
        if (n > s.boards.length) return;
        const a = s.incidents.active;
        if (a?.kind === "brilliancy" && a.phase === "offered" && a.board === n - 1) openBrilliancy();
        else attack(n - 1);
      }
    };
    // Space on a focused button would click it on key up: the bench owns Space.
    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.key === " " || e.code === "Space") && !blocked(e)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [loaded, carve, attack, openBrilliancy]);

  // ---------------------------------------------------------------- derived view data
  const now = state.lastSeen;
  const counter = counterView(state);
  const info = leagueInfo(state);
  const gate = gateStatus(state);
  const blitz = blitzView(state);
  const bench = benchView(state);
  const rows = workshopRows(state);
  const alerts = sideTabAlerts(state);
  const tabAlerts = useMemo(() => ({ upgrades: alerts.upgrades, coaches: alerts.coaches }), [alerts.upgrades, alerts.coaches]);
  const coach = tutorialView(state);
  const paused = anyOverlay;

  if (!loaded) return <LoadingShell />;

  const desktop = getDesktop();
  const version = desktop?.version ?? null;
  const onQuit = desktop ? quit : null;
  const leagueLine = info.hallOfFame
    ? "No gates: play on"
    : info.atGate
      ? `${gate.bossShortName ?? "The boss"} blocks the way`
      : `Boss in ${formatWhole(info.matesToGate)}`;
  const hasProgress = state.mates > 0 || state.stats.clicks > 0 || state.stats.timePlayedMs > 60_000;
  const titleProgress: FactoryTitleProgress | null = hasProgress
    ? { mates: formatWhole(state.mates), leagueName: info.name, played: formatDuration(state.stats.timePlayedMs) }
    : null;

  return (
    <FxProvider>
      <div data-fx-stage className="flex h-dvh flex-col overflow-hidden" data-testid="factory-stage">
        <div className="contents" inert={titleOpen}>
          <FactoryTopBar
            gold={state.gold}
            goldRate={counter.goldRate}
            mates={counter.mates}
            target={counter.target}
            fraction={counter.fraction}
            mateRate={counter.rate}
            league={state.league}
            leagueName={info.name}
            leagueLine={leagueLine}
            atGate={info.atGate}
            blitzMs={blitz.msLeft}
            muted={state.settings.muted}
            onToggleMute={toggleMute}
            onOpenSettings={openSettings}
          />
          <main className="grid min-h-0 flex-1 grid-cols-[380px_minmax(0,1fr)_320px] gap-2 px-2 pt-2 pb-2">
            <div className="flex min-h-0 min-w-0 flex-col gap-2" aria-label="Workshop">
              <BenchPanel
                bench={bench}
                hitKey={events.benchHits}
                finishedKey={events.benchFinished}
                finishedText={events.finishedText}
                onCarve={carve}
                onSelect={selectBench}
              />
              <WorkshopRows rows={rows} onBuy={buyWorkshop} onBreakFreeze={breakFreeze} />
            </div>
            <Hall
              state={state}
              boardMates={events.boardMates}
              boardLastMates={events.boardLastMates}
              onAttack={attack}
              onBrilliancy={openBrilliancy}
              onBench={benchCoach}
              onChallenge={challenge}
              onBuyBoard={buyBoard}
              quiet={hallCovered}
            />
            <FactorySidePanel active={tab} alerts={tabAlerts} onChange={setTab}>
              {tab === "upgrades" ? (
                <UpgradesTab state={state} onBuy={buyUpgrade} />
              ) : tab === "coaches" ? (
                <CoachesTab
                  state={state}
                  foremanBuy={events.foreman}
                  onHire={hireCoach}
                  onBench={benchCoach}
                  onForeman={setForeman}
                  onBuyUpgrade={buyUpgrade}
                />
              ) : (
                <RecordsTab state={state} />
              )}
            </FactorySidePanel>
          </main>
        </div>

        {titleOpen ? null : <FactoryToasts toasts={state.toasts} settings={state.settings} dispatch={dispatch} />}

        {/* The drama layer: above the screen, below the dialogs. Each part decides from the state whether it shows. */}
        <IncidentLayer state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />
        <BossArena state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />
        <FactoryCeremonies state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />

        <FactoryCoach view={coach} hidden={anyOverlay || fight} onSkip={skipTutorial} />

        {titleOpen ? (
          <FactoryTitleScreen
            progress={titleProgress}
            legacy={loadStatus === "legacy"}
            version={version}
            covered={modal !== null}
            reducedMotion={state.settings.reducedMotion}
            onContinue={dismissTitle}
            onNewGame={newGame}
            onSettings={openSettings}
            onCredits={openCredits}
            onQuit={onQuit}
          />
        ) : null}

        {modal === "settings" ? (
          <FactorySettings state={state} dispatch={dispatch} onClose={closeSubModal} onImport={importState} onReset={hardReset} />
        ) : modal === "credits" ? (
          <CreditsModal version={version} onClose={closeSubModal} />
        ) : modal === "pause" ? (
          <FactoryPauseMenu
            onResume={closeModal}
            onSettings={() => pauseTo("settings")}
            onCredits={() => pauseTo("credits")}
            onBackToTitle={backToTitle}
            onQuit={onQuit}
          />
        ) : offlineOpen && state.offline ? (
          <FactoryOffline report={state.offline} bossName={state.offline.stoppedAtGate ? info.bossName : null} onClose={dismissOffline} />
        ) : null}
      </div>
      <CrtOverlay enabled={state.settings.crt} />
    </FxProvider>
  );
}
