"use client";

// Client root of version 4, the Board (SPEC §15): owns the game state (`reduce` from
// @/lib/factory through `rootReduce`), the 100 ms tick, autosave, the keyboard (Space parries a
// CHECK! in a boss fight, T opens the Opening Tree, Esc pauses), the title screen, the intro, the
// pause menu, settings, credits, the season dialog, Records, toasts, the offline report and the
// first-minutes coach. Lays out the 1280×720 stage (centred in the window, SPEC §16.2): the felt
// (`StageFelt`) and the three columns of `board/BoardScreen.tsx` (the run, the board, the shop); no
// top bar, no side tabs. The stage root carries `data-league` ("0".."7" | "hall"), `data-fight`
// (a boss fight runs) and `data-fire` (Tempo is on fire) for the felt and anything else that
// reacts to them. Keys: Space parries, C challenges the boss, 1–4 buy the Up next rows, T opens the
// Opening Tree, Esc pauses. The drama layer (the Brilliancy puzzle, ceremonies) is mounted at all
// times above the screen and below the dialogs; the Opening Tree overlays the stage while the game
// runs on.
import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import {
  canStartBoss,
  clearSave,
  counterView,
  createInitialState,
  feltVars,
  formatDuration,
  introView,
  keptOldSave,
  leagueColors,
  leagueInfo,
  loadGameAsync,
  reduce,
  saveGameAsync,
  saveGameOnExit,
  stageLeagueKey,
  tempoView,
  toastView,
  tutorialView,
  type FactoryAction,
  type FactoryState,
  type NodeId,
} from "@/lib/factory";
import { getDesktop } from "@/lib/desktop";
import type { SfxName } from "@/lib/sfx";
import { PieceSprite } from "@/components/art";
import { CrtOverlay, FxProvider } from "@/components/fx";
import { StageFelt } from "./art";
import { CreditsModal } from "@/components/shell/CreditsModal";
import { FactoryCeremonies, IncidentLayer, NewGameChapter, StageDrama } from "@/components/factory/drama";
import { BoardFxStore } from "./board/boardFx";
import { BoardScreen } from "./board/BoardScreen";
import { BoardFxContext } from "./board/useBoardFx";
import { upNextRows } from "./board/UpNextPanel";
import { FactoryCoach, treeHintView } from "./coach/FactoryCoach";
import { SeasonDialog } from "./hall/SeasonDialog";
import { RecordsModal } from "./panels/RecordsModal";
import { initRoot, rootReduce, type RootAction } from "./root";
import { FactoryIntro } from "./shell/FactoryIntro";
import { FactoryOffline } from "./shell/FactoryOffline";
import { FactoryPauseMenu } from "./shell/FactoryPauseMenu";
import { FactorySettings } from "./shell/FactorySettings";
import { FactoryTitleScreen, type FactoryTitleProgress } from "./shell/FactoryTitleScreen";
import { playThrottled, formatWhole } from "./view";
import { TreeScreen } from "./tree/TreeScreen";
import type { TreeCamera } from "./tree/treeLayout";

export const TICK_MS = 100;
export const AUTOSAVE_MS = 30_000;

type ModalId = "settings" | "pause" | "credits" | "season" | "records";

/** Purchases: "buy" when they go through, "wrong" when not. */
const PURCHASES = new Set<FactoryAction["type"]>(["buyNode"]);

/** Why the Opening Tree cannot open now (it closes when one of these starts), null when it can. */
function treeBlockReason(state: FactoryState): string | null {
  if (state.boss.fight !== null) return "Not during a boss fight";
  if (state.ceremonies.length > 0) return "Not during a celebration";
  const a = state.incidents.active;
  if (a !== null && a.kind === "brilliancy" && a.phase === "open") return "Not during a Brilliancy puzzle";
  return null;
}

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
        <span className="ig-heading text-[24px] uppercase">Idle Gambit</span>
      </div>
      <p className="text-[18px] text-muted">Setting up the board…</p>
    </div>
  );
}

/** The sound of an action the player took (the board's own sounds come from its flashes). */
function soundFor(before: FactoryState, after: FactoryState, action: FactoryAction): SfxName | null {
  const changed = after !== before;
  if (PURCHASES.has(action.type)) return changed ? "buy" : "wrong";
  return null;
}

/** The hint of the moment under the board: the parry key in a fight, else the one-time tree hint. */
function boardHint(state: FactoryState, treeHint: boolean): string | null {
  if (state.boss.fight) return "Space parries a CHECK!";
  if (treeHint) return "New: the Opening Tree. Press T.";
  return null;
}

export function FactoryGame() {
  const [root, dispatchRoot] = useReducer(rootReduce, undefined, makeRoot);
  const { game: state, loaded, loadStatus } = root;
  const dispatch: (action: FactoryAction) => void = dispatchRoot;
  const [modal, setModal] = useState<ModalId | null>(null);
  const [modalReturn, setModalReturn] = useState<ModalId | null>(null);
  const [titleOpen, setTitleOpen] = useState(true);
  // The Opening Tree overlay and its pan / zoom, kept across reopening (null: centred on the king).
  const [treeOpen, setTreeOpen] = useState(false);
  const [treeCamera, setTreeCamera] = useState<TreeCamera | null>(null);
  // The intro replayed from the settings (a new game shows it from `introView`).
  const [introReplay, setIntroReplay] = useState(false);
  // The board's effects, shared with the stage-level drama (SPEC §16.4).
  const [fxStore] = useState(() => new BoardFxStore());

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

  const parry = useCallback(() => act({ type: "parry", now: clock() }), [act, clock]);
  const buyNode = useCallback((id: NodeId, amount: 1 | "max") => act({ type: "buyNode", id, amount }), [act]);
  const buyOne = useCallback((id: NodeId) => act({ type: "buyNode", id, amount: 1 }), [act]);
  const challenge = useCallback(() => {
    if (canStartBoss(stateRef.current, clock())) act({ type: "challengeBoss", now: clock() });
  }, [act, clock]);
  const openRecords = useCallback(() => {
    setModalReturn(null);
    setModal("records");
  }, []);
  const closeTree = useCallback(() => setTreeOpen(false), []);
  // Opening the tree (button or T) also retires the coach's one-time "New: the Opening Tree" hint.
  const openTree = useCallback(() => {
    setTreeOpen(true);
    if (!stateRef.current.hints.includes("tree")) dispatchRoot({ type: "hintSeen", id: "tree" });
  }, []);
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
    setTreeOpen(false);
    setTreeCamera(null);
    setIntroReplay(false);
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
  const replayIntro = useCallback(() => {
    setModal(null);
    setModalReturn(null);
    setIntroReplay(true);
  }, []);
  const finishIntro = useCallback(() => {
    setIntroReplay(false);
    if (introView(stateRef.current).show) dispatchRoot({ type: "introDone" });
  }, []);
  const askSeason = useCallback(() => {
    setModalReturn(null);
    setModal("season");
  }, []);
  const startSeason = useCallback(() => {
    setModal(null);
    act({ type: "startSeason", now: clock() });
  }, [act, clock]);

  // ---------------------------------------------------------------- what is open
  const offlineOpen = !titleOpen && state.offline !== null;
  const introOpen = !titleOpen && !offlineOpen && (introReplay || introView(state).show);
  const anyOverlay = titleOpen || modal !== null || offlineOpen || introOpen;
  // The Opening Tree: not over a fight, a ceremony or an open puzzle (one that starts closes it),
  // nor under a dialog. The game keeps running behind it.
  const treeBlocked = treeBlockReason(state);
  if (treeOpen && treeBlocked !== null) setTreeOpen(false);
  const treeShown = treeOpen && treeBlocked === null && !anyOverlay;
  // The coach's bubble (first minutes, the tree hint) waits while anything covers the stage: a
  // dialog, the intro, a fight, a ceremony, an open Brilliancy puzzle or the tree.
  const coachCovered = anyOverlay || treeBlocked !== null || treeShown;

  // Pausing stops the game clock (and with it every timer of the game); resuming starts it again.
  useEffect(() => {
    setPaused(pauseRef.current, anyOverlay);
  }, [anyOverlay]);

  // ---------------------------------------------------------------- keyboard
  const blockRef = useRef(true);
  const treeBlockRef = useRef<string | null>(null);
  useEffect(() => {
    blockRef.current = anyOverlay;
    treeBlockRef.current = treeBlocked;
  }, [anyOverlay, treeBlocked]);

  useEffect(() => {
    if (!loaded) return;
    const blocked = (e: KeyboardEvent) =>
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      isTyping(e.target) ||
      blockRef.current ||
      document.querySelector('[aria-modal="true"]') !== null;
    const onKey = (e: KeyboardEvent) => {
      if (blocked(e)) return;
      if (e.key === " " || e.code === "Space") {
        // Space parries a CHECK! in a boss fight (and never clicks a focused button).
        e.preventDefault();
        if (!e.repeat && stateRef.current.boss.fight !== null) parry();
        return;
      }
      if ((e.key === "t" || e.key === "T") && !e.repeat) {
        if (treeBlockRef.current === null) openTree();
        return;
      }
      if ((e.key === "c" || e.key === "C") && !e.repeat) {
        challenge();
        return;
      }
      if (/^[1-4]$/.test(e.key) && !e.repeat) {
        // The Up next rows, top to bottom.
        const row = upNextRows(stateRef.current)[Number(e.key) - 1];
        if (row && row.kind === "buy") buyOne(row.node.id);
        return;
      }
      if (e.key === "Escape") {
        setModalReturn(null);
        setModal("pause");
      }
    };
    // Space on a focused button would click it on key up: Space belongs to the parry.
    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.key === " " || e.code === "Space") && !blocked(e)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [loaded, parry, openTree, challenge, buyOne]);

  // ---------------------------------------------------------------- derived view data
  const now = state.lastSeen;
  const counter = counterView(state);
  const info = leagueInfo(state);
  const coach = tutorialView(state);
  const treeHint = treeHintView(state, coach.active);
  const fight = state.boss.fight !== null;
  const onFire = tempoView(state, now).onFire;
  const paused = anyOverlay;
  const leagueKey = stageLeagueKey(state);

  if (!loaded) return <LoadingShell />;

  const desktop = getDesktop();
  const version = desktop?.version ?? null;
  const onQuit = desktop ? quit : null;
  const hasProgress = state.mates > 0 || state.stats.hits > 0 || state.stats.timePlayedMs > 60_000;
  const titleProgress: FactoryTitleProgress | null = hasProgress
    ? { mates: formatWhole(state.mates), leagueName: info.name, played: formatDuration(state.stats.timePlayedMs) }
    : null;

  return (
    <FxProvider>
      <BoardFxContext.Provider value={fxStore}>
      <div className="ig-bs-viewport">
        <div
          data-fx-stage
          data-board-stage
          className="ig-bs-stage ig-st-stage"
          data-testid="factory-stage"
          data-league={leagueKey}
          style={feltVars(leagueColors(leagueKey), fight) as CSSProperties}
          data-fight={fight ? "" : undefined}
          data-fire={onFire && !fight ? "" : undefined}
        >
          <StageFelt speed={fight ? 2 : onFire ? 1.5 : 1} />
          <div className="contents" inert={titleOpen}>
            <BoardScreen
              state={state}
              events={root.events}
              clock={clock}
              dispatch={act}
              dispatchQuiet={dispatch}
              paused={paused}
              onBuy={buyOne}
              onOpenTree={openTree}
              treeBlocked={treeBlocked}
              onStartSeason={askSeason}
              onOpenRecords={openRecords}
              onToggleMute={toggleMute}
              onOpenSettings={openSettings}
              toast={titleOpen ? null : toastView(state)}
              tutorial={coach.active && !coachCovered ? coach : null}
              onSkipTutorial={skipTutorial}
              hint={boardHint(state, treeHint.active)}
            />
          </div>

          {coach.active ? <FactoryCoach view={coach} hidden={coachCovered} /> : null}

          {titleOpen ? null : <StageDrama state={state} epoch={root.events.epoch} paused={paused} />}
        </div>

        {treeShown ? (
          <TreeScreen state={state} goldRate={counter.goldRate} camera={treeCamera} onCamera={setTreeCamera} onBuy={buyNode} onClose={closeTree} />
        ) : null}

        {/* The drama layer: above the screen, below the dialogs. Each part decides from the state whether it shows. */}
        <IncidentLayer state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />
        <FactoryCeremonies state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />
        <NewGameChapter state={state} epoch={root.events.epoch} paused={paused} />

        {titleOpen ? (
          <FactoryTitleScreen
            progress={titleProgress}
            legacy={loadStatus !== null && keptOldSave(loadStatus)}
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
          <FactorySettings
            state={state}
            dispatch={dispatch}
            onClose={closeSubModal}
            onImport={importState}
            onReset={hardReset}
            onReplayIntro={replayIntro}
          />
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
        ) : modal === "season" ? (
          <SeasonDialog state={state} onConfirm={startSeason} onClose={closeModal} />
        ) : modal === "records" ? (
          <RecordsModal state={state} onClose={closeModal} />
        ) : offlineOpen && state.offline ? (
          <FactoryOffline report={state.offline} bossName={state.offline.stoppedAtGate ? info.bossName : null} onClose={dismissOffline} />
        ) : introOpen ? (
          <FactoryIntro panels={introView(state).panels} onDone={finishIntro} />
        ) : null}
      </div>
      </BoardFxContext.Provider>
      <CrtOverlay enabled={state.settings.crt} />
    </FxProvider>
  );
}
