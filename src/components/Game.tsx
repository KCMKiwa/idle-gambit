"use client";

// Client root: owns the game state (reducer from @/lib/game), the tick loop, autosave, keyboard
// shortcuts and which panel / modal is open. Everything on screen is derived from `state`.
// Saves go through the storage adapter in @/lib/game (disk in the desktop shell, localStorage in
// a browser); the desktop shell is reached only through @/lib/desktop.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  blitzRemainingMs,
  clearSave,
  createInitialState,
  crownsOnPromote,
  currentTitle,
  elo,
  eloProgress,
  goldenLumpAmount,
  goldenRewards,
  hasProgress,
  loadGameAsync,
  nextGoal,
  reduce,
  saveGameAsync,
  saveGameOnExit,
  showCrowns,
  tabAlerts,
  totalProduction,
  type GameAction,
  type GameState,
  type LessonId,
  type RivalId,
} from "@/lib/game";
import { getDesktop } from "@/lib/desktop";
import { playSfx } from "@/lib/sfx";
import { CrtOverlay, FxProvider } from "@/components/fx";
import { BlitzChip } from "@/components/scene/BlitzChip";
import { CeremonyLayer } from "@/components/scene/CeremonyLayer";
import { GoldenKnight } from "@/components/scene/GoldenKnight";
import { MatchModal } from "@/components/training/MatchModal";
import { TrainingPanel } from "@/components/training/TrainingPanel";
import { AcademyTab } from "@/components/panels/AcademyTab";
import { PromotionTab } from "@/components/panels/PromotionTab";
import { RecordsTab } from "@/components/panels/RecordsTab";
import { RivalsTab } from "@/components/panels/RivalsTab";
import { UpgradesTab } from "@/components/panels/UpgradesTab";
import { CreditsModal } from "@/components/shell/CreditsModal";
import { GoalBanner } from "@/components/shell/GoalBanner";
import { OfflineModal } from "@/components/shell/OfflineModal";
import { PauseMenu } from "@/components/shell/PauseMenu";
import { PromoteModal } from "@/components/shell/PromoteModal";
import { SettingsModal } from "@/components/shell/SettingsModal";
import { SIDE_TABS, SidePanel, type SideTabAlerts, type SideTabId } from "@/components/shell/SidePanel";
import { TitleScreen, type TitleProgress } from "@/components/shell/TitleScreen";
import { Toasts } from "@/components/shell/Toasts";
import { TopBar } from "@/components/shell/TopBar";
import { VictoryModal } from "@/components/shell/VictoryModal";
import { KNIGHT } from "@/components/ui/glyph";

export const TICK_MS = 100;
export const AUTOSAVE_MS = 15_000;

type ModalId = "settings" | "promote" | "pause" | "credits";

interface Root {
  game: GameState;
  /** The save has been read and offline progress applied. */
  loaded: boolean;
}

type RootAction = GameAction | { type: "boot"; save: GameState; now: number };

/** `reduce` plus the one-off boot step (load the save, then credit offline progress). */
function rootReduce(root: Root, action: RootAction): Root {
  if (action.type === "boot") {
    const loadedState = reduce(root.game, { type: "load", state: action.save });
    return { game: reduce(loadedState, { type: "applyOffline", now: action.now }), loaded: true };
  }
  const game = reduce(root.game, action);
  return game === root.game ? root : { ...root, game };
}

function initRoot(): Root {
  return { game: createInitialState(0), loaded: false };
}

/** Purchases play the "buy" sound when they go through. */
const PURCHASES = new Set<GameAction["type"]>(["hire", "unlockLesson", "buyUpgrade", "buyCoach", "buyCrownUpgrade"]);

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

/**
 * Development only: `?golden=5` brings the first Golden Knight after 5 s of play instead of 90 s
 * (for looking at it by hand or from a browser script). Ignored in production builds.
 */
function goldenFirstDelayOverride(): number | undefined {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return undefined;
  const raw = new URLSearchParams(window.location.search).get("golden");
  const seconds = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
}

function LoadingShell() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3" aria-busy="true">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="font-chess text-3xl leading-none text-brass">
          {KNIGHT}
        </span>
        <span className="font-serif text-2xl text-text">Idle Gambit</span>
      </div>
      <p className="text-sm text-muted">Setting up the board…</p>
    </div>
  );
}

export function Game() {
  // The initial state is a placeholder until the save is read on mount (no clock or storage
  // access during render, so server and client markup match).
  const [root, dispatch] = useReducer(rootReduce, undefined, initRoot);
  const { game: state, loaded } = root;
  const [activeLessonPick, setActiveLesson] = useState<LessonId>("pawn");
  const [activeMatch, setActiveMatch] = useState<RivalId | null>(null);
  const [tab, setTab] = useState<SideTabId>("academy");
  const [modal, setModal] = useState<ModalId | null>(null);
  /** Where closing settings / credits returns to: the pause menu when opened from it. */
  const [modalReturn, setModalReturn] = useState<ModalId | null>(null);
  /** The title screen: shown once per launch after the save has loaded, and via "Back to title". */
  const [titleOpen, setTitleOpen] = useState(true);
  const [victoryOpen, setVictoryOpen] = useState(false);

  const stateRef = useRef<GameState>(state);
  const loadedRef = useRef(false);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // ---------------------------------------------------------------- load, tick, autosave
  useEffect(() => {
    // The save is read asynchronously (from disk in the desktop shell); the loading shell shows
    // meanwhile. `cancelled` drops a result that arrives after unmount (React Strict Mode).
    let cancelled = false;
    const now = Date.now();
    void loadGameAsync(now).then(({ state: save }) => {
      if (cancelled) return;
      dispatch({ type: "boot", save, now });
      loadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const id = setInterval(() => dispatch({ type: "tick", now: Date.now() }), TICK_MS);
    return () => clearInterval(id);
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    const save = () => {
      if (loadedRef.current) void saveGameAsync(stateRef.current);
    };
    // Synchronous: the page may be gone right after these events.
    const saveNow = () => {
      if (loadedRef.current) saveGameOnExit(stateRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
    };
    // Closing the desktop window fires beforeunload first; a browser keeps its pagehide-only path.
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

  // Earned achievements go to the desktop shell (Steam) once after load and whenever they change.
  const achievementKey = state.achievements.join(",");
  useEffect(() => {
    if (!loaded || achievementKey === "") return;
    getDesktop()?.unlockAchievements(achievementKey.split(","));
  }, [loaded, achievementKey]);

  // ---------------------------------------------------------------- settings side effects
  const { reducedMotion } = state.settings;
  useEffect(() => {
    document.documentElement.classList.toggle("reduced-motion", reducedMotion);
  }, [reducedMotion]);

  // ---------------------------------------------------------------- actions
  /** Dispatch for the panels: purchases that go through play the "buy" sound. */
  const act = useCallback((action: GameAction) => {
    const before = stateRef.current;
    if (PURCHASES.has(action.type) && reduce(before, action) !== before) playSfx("buy", before.settings);
    dispatch(action);
  }, []);

  const toggleMute = useCallback(() => {
    dispatch({ type: "setSetting", key: "muted", value: !stateRef.current.settings.muted });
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
  /** Settings and credits close back to the pause menu when they were opened from it. */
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
  /** Desktop only: save synchronously, then ask the shell to quit. */
  const quit = useCallback(() => {
    const desktop = getDesktop();
    if (!desktop) return;
    if (loadedRef.current) saveGameOnExit(stateRef.current);
    desktop.quit();
  }, []);
  const openVictory = useCallback(() => setVictoryOpen(true), []);
  const closeVictory = useCallback(() => setVictoryOpen(false), []);
  const dismissOffline = useCallback(() => dispatch({ type: "dismissOffline" }), []);
  const selectLesson = useCallback((id: LessonId) => setActiveLesson(id), []);

  const importState = useCallback((imported: GameState) => {
    const now = Date.now();
    dispatch({ type: "load", state: imported });
    dispatch({ type: "applyOffline", now });
    setActiveMatch(null);
    setModal(null);
    setModalReturn(null);
  }, []);

  const hardReset = useCallback(() => {
    clearSave();
    dispatch({ type: "hardReset", now: Date.now() });
    setActiveLesson("pawn");
    setActiveMatch(null);
    setVictoryOpen(false);
    setModal(null);
    setModalReturn(null);
    setTab("academy");
  }, []);

  const confirmPromote = useCallback(() => {
    dispatch({ type: "promote" });
    setModal(null);
  }, []);

  // ---------------------------------------------------------------- what is open
  // The offline report and toasts wait until the title screen is gone.
  const offlineOpen = !titleOpen && state.offline !== null;
  const anyOverlay = titleOpen || activeMatch !== null || modal !== null || victoryOpen || offlineOpen;

  // ---------------------------------------------------------------- keyboard
  const overlayRef = useRef(anyOverlay);
  useEffect(() => {
    overlayRef.current = anyOverlay;
  }, [anyOverlay]);

  useEffect(() => {
    if (!loaded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      // The title screen, the game's own overlays and any open modal block the shortcuts. Esc
      // closes an open modal (Modal handles it), so here it only ever opens the pause menu.
      if (isTyping(e.target) || overlayRef.current) return;
      // Dialogs opened by other components (e.g. the lesson intro) also block the shortcuts.
      if (document.querySelector('[aria-modal="true"]')) return;
      const n = Number(e.key);
      if (e.key === "Escape") {
        setModalReturn(null);
        setModal("pause");
      } else if (Number.isInteger(n) && n >= 1 && n <= SIDE_TABS.length) {
        setTab(SIDE_TABS[n - 1].id);
      } else if (e.key === "m" || e.key === "M") {
        toggleMute();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loaded, toggleMute]);

  // ---------------------------------------------------------------- derived view data
  const now = state.lastSeen;
  const activeLesson: LessonId = state.lessons[activeLessonPick]?.unlocked ? activeLessonPick : "pawn";
  const goal = nextGoal(state, now);
  const rawAlerts = tabAlerts(state, now);
  const { academy, upgrades, rivals, promotion } = rawAlerts;
  const alerts = useMemo<SideTabAlerts>(
    () => ({ academy, upgrades, rivals, promotion }),
    [academy, upgrades, rivals, promotion],
  );
  const progress = eloProgress(state);
  const blitzLeft = blitzRemainingMs(state, now);

  if (!loaded) return <LoadingShell />;

  // Client-only from here on (the loading shell is what the server renders).
  const desktop = getDesktop();
  const version = desktop?.version ?? null;
  const onQuit = desktop ? quit : null;
  const titleProgress: TitleProgress | null = hasProgress(state)
    ? { elo: elo(state), title: currentTitle(state).name, playedMs: state.stats.timePlayedMs }
    : null;

  // FxProvider: the effects layer (canvas + text) every component reaches through `useFx()`.
  // `data-fx-stage` marks what `fx.shake()` moves.
  return (
    <FxProvider>
      <div data-fx-stage className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
        {/* Inert under the title screen: no focus or clicks reach the game, which keeps ticking. */}
        <div className="contents" inert={titleOpen}>
          <TopBar
            insight={state.insight}
            perSecond={totalProduction(state)}
            elo={progress.elo}
            titleName={progress.title.name}
            eloFraction={progress.fraction}
            nextRivalName={progress.nextRival?.name ?? null}
            nextRivalElo={progress.toElo}
            showCrowns={showCrowns(state)}
            crowns={state.crowns}
            extra={blitzLeft > 0 ? <BlitzChip remainingMs={blitzLeft} /> : null}
            muted={state.settings.muted}
            onToggleMute={toggleMute}
            onOpenSettings={openSettings}
          />

          <main className="grid flex-1 grid-cols-1 gap-4 p-4 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_460px]">
            <div className="flex min-w-0 flex-col gap-4 lg:min-h-0">
              <GoalBanner text={goal.text} extra={goal.extra} />
              <div className="ig-panel p-4 lg:min-h-0 lg:flex-1 lg:overflow-auto">
                <TrainingPanel
                  state={state}
                  dispatch={dispatch}
                  activeLesson={activeLesson}
                  onSelectLesson={selectLesson}
                  paused={anyOverlay}
                />
              </div>
            </div>

            <SidePanel active={tab} alerts={alerts} onChange={setTab}>
              {tab === "academy" ? (
                <AcademyTab state={state} act={act} activeLesson={activeLesson} onSelectLesson={selectLesson} />
              ) : tab === "upgrades" ? (
                <UpgradesTab state={state} act={act} />
              ) : tab === "rivals" ? (
                <RivalsTab state={state} now={now} onPlayMatch={setActiveMatch} />
              ) : tab === "promotion" ? (
                <PromotionTab state={state} act={act} onPromote={() => setModal("promote")} />
              ) : (
                <RecordsTab state={state} />
              )}
            </SidePanel>
          </main>
        </div>

        {titleOpen ? null : (
          <Toasts toasts={state.toasts} settings={state.settings} dispatch={dispatch} onVictory={openVictory} />
        )}

        {/* Above the UI, below the modals; only while playing with nothing open. */}
        <GoldenKnight
          active={!anyOverlay}
          settings={state.settings}
          lumpAmount={goldenLumpAmount(state)}
          rewards={goldenRewards(state)}
          dispatch={dispatch}
          firstDelayMs={goldenFirstDelayOverride()}
        />

        {/* One celebration at a time for titles, achievements, Promotion and the World Champion.
            Held while a match is open (its result screen celebrates on its own): the title
            ceremony plays when the player leaves it. The victory modal waits for the queue too,
            so the World Champion goes: result screen, champion ceremony, victory modal. */}
        <CeremonyLayer
          toasts={state.toasts}
          nextToastId={state.nextToastId}
          settings={state.settings}
          enabled={!titleOpen}
          hold={activeMatch !== null}
          whenIdle={
            victoryOpen && !titleOpen && activeMatch === null && modal === null ? (
              <VictoryModal stats={state.stats} onClose={closeVictory} />
            ) : null
          }
        />

        {titleOpen ? (
          <TitleScreen
            progress={titleProgress}
            version={version}
            covered={modal !== null}
            reducedMotion={state.settings.reducedMotion}
            onContinue={dismissTitle}
            onSettings={openSettings}
            onCredits={openCredits}
            onNewGame={hardReset}
            onQuit={onQuit}
          />
        ) : null}

        {activeMatch !== null ? (
          <MatchModal state={state} rivalId={activeMatch} dispatch={dispatch} onClose={() => setActiveMatch(null)} />
        ) : modal === "settings" ? (
          <SettingsModal
            state={state}
            dispatch={dispatch}
            onClose={closeSubModal}
            onImport={importState}
            onHardReset={hardReset}
          />
        ) : modal === "promote" ? (
          <PromoteModal
            crownsGain={crownsOnPromote(state)}
            onConfirm={confirmPromote}
            onClose={closeModal}
          />
        ) : modal === "credits" ? (
          <CreditsModal version={version} onClose={closeSubModal} />
        ) : modal === "pause" ? (
          <PauseMenu
            onResume={closeModal}
            onSettings={() => pauseTo("settings")}
            onCredits={() => pauseTo("credits")}
            onBackToTitle={backToTitle}
            onQuit={onQuit}
          />
        ) : victoryOpen ? null : offlineOpen && state.offline !== null ? (
          <OfflineModal report={state.offline} onClose={dismissOffline} />
        ) : null}
      </div>
      {/* The CRT filter over everything (scanlines and vignette); never takes the pointer. */}
      <CrtOverlay enabled={state.settings.crt} />
    </FxProvider>
  );
}
