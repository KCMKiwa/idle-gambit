"use client";

// Client root of version 3, the Checkmate Factory (SPEC §13): owns the game state (`reduce` from
// @/lib/factory through `rootReduce`), the 100 ms tick, autosave, the keyboard (Space carves,
// 1–8 attack, T opens the Opening Tree, Esc pauses), the title screen, the intro, the pause menu,
// settings, credits, the season dialog, toasts, the offline report and the first-minutes coach.
// Lays out the 1280×720 stage: top bar, the workshop (left), the hall (centre), the side tabs
// (right). The drama layer (boss arena, incidents, ceremonies) is mounted at all times above the
// screen and below the dialogs; the Opening Tree overlays the stage while the game runs on.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  benchView,
  blitzView,
  clearSave,
  counterView,
  createInitialState,
  formatDuration,
  gateStatus,
  introView,
  leagueInfo,
  loadGameAsync,
  reduce,
  saveGameAsync,
  saveGameOnExit,
  sideTabAlerts,
  tempoView,
  treeBadge,
  trophyView,
  tutorialView,
  workshopRows,
  type BuyAmount,
  type FactoryAction,
  type FactoryState,
  type NodeId,
  type PieceId,
  type UpgradeId,
} from "@/lib/factory";
import { getDesktop } from "@/lib/desktop";
import type { SfxName } from "@/lib/sfx";
import { PieceSprite } from "@/components/art";
import { CrtOverlay, FxProvider } from "@/components/fx";
import { CreditsModal } from "@/components/shell/CreditsModal";
import { BossArena, FactoryCeremonies, IncidentLayer } from "@/components/factory/drama";
import { FactoryCoach, treeHintView } from "./coach/FactoryCoach";
import { Hall } from "./hall/Hall";
import { SeasonDialog } from "./hall/SeasonDialog";
import { CoachesTab } from "./panels/CoachesTab";
import { RecordsTab } from "./panels/RecordsTab";
import { TreeTab } from "./panels/TreeTab";
import { initRoot, rootReduce, type RootAction } from "./root";
import { FactoryIntro } from "./shell/FactoryIntro";
import { FactoryOffline } from "./shell/FactoryOffline";
import { FactoryPauseMenu } from "./shell/FactoryPauseMenu";
import { FactorySettings } from "./shell/FactorySettings";
import { FactorySidePanel, type FactoryTabId } from "./shell/FactorySidePanel";
import { FactoryTitleScreen, type FactoryTitleProgress } from "./shell/FactoryTitleScreen";
import { FactoryToasts } from "./shell/FactoryToasts";
import { FactoryTopBar } from "./shell/FactoryTopBar";
import { playThrottled, formatWhole } from "./view";
import { TreeScreen } from "./tree/TreeScreen";
import type { TreeCamera } from "./tree/treeLayout";
import { BenchPanel, holdInterval } from "./workshop/BenchPanel";
import { WorkshopRows } from "./workshop/WorkshopRows";

export const TICK_MS = 100;
export const AUTOSAVE_MS = 30_000;

type ModalId = "settings" | "pause" | "credits" | "season";

/** Purchases: "buy" when they go through, "wrong" when not. */
const PURCHASES = new Set<FactoryAction["type"]>(["buyWorkshop", "buyBoard", "buyUpgrade", "buyNode", "hireCoach"]);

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
      <p className="text-[18px] text-muted">Opening the workshop…</p>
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
  const [tab, setTab] = useState<FactoryTabId>("tree");
  const [modal, setModal] = useState<ModalId | null>(null);
  const [modalReturn, setModalReturn] = useState<ModalId | null>(null);
  const [titleOpen, setTitleOpen] = useState(true);
  // The Opening Tree overlay and its pan / zoom, kept across reopening (null: centred on the king).
  const [treeOpen, setTreeOpen] = useState(false);
  const [treeCamera, setTreeCamera] = useState<TreeCamera | null>(null);
  // The intro replayed from the settings (a new game shows it from `introView`).
  const [introReplay, setIntroReplay] = useState(false);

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
  const buyNode = useCallback((id: NodeId, amount: 1 | "max") => act({ type: "buyNode", id, amount }), [act]);
  const closeTree = useCallback(() => setTreeOpen(false), []);
  // Opening the tree (button or T) also retires the coach's one-time "New: the Opening Tree" hint.
  const openTree = useCallback(() => {
    setTreeOpen(true);
    if (!stateRef.current.hints.includes("tree")) dispatchRoot({ type: "hintSeen", id: "tree" });
  }, []);
  const dismissTreeHint = useCallback(() => dispatchRoot({ type: "hintSeen", id: "tree" }), []);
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
    setTab("tree");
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
  const fight = state.boss.fight !== null;
  // The Opening Tree: not over a fight, a ceremony or an open puzzle (one that starts closes it),
  // nor under a dialog. The game keeps running behind it.
  const treeBlocked = treeBlockReason(state);
  if (treeOpen && treeBlocked !== null) setTreeOpen(false);
  const treeShown = treeOpen && treeBlocked === null && !anyOverlay;
  // The boards' "+N" and coins are drawn on the FX canvas above every layer: keep them back while
  // something covers the hall (a fight, a ceremony or the victory card, an open Brilliancy, the tree).
  const hallCovered = anyOverlay || treeBlocked !== null || treeShown;
  // The coach's bubble (first minutes, the tree hint) waits while anything covers the stage: a
  // dialog, the intro, a fight, a ceremony, an open Brilliancy puzzle or the tree.
  const coachCovered = hallCovered || fight;

  // Pausing stops the game clock (and with it every timer of the game); resuming starts it again.
  useEffect(() => {
    setPaused(pauseRef.current, anyOverlay);
  }, [anyOverlay]);

  // ---------------------------------------------------------------- keyboard
  const blockRef = useRef(true);
  const blockedByOverlay = useRef(true);
  const treeBlockRef = useRef<string | null>(null);
  useEffect(() => {
    blockRef.current = anyOverlay || fight;
    blockedByOverlay.current = anyOverlay;
    treeBlockRef.current = treeBlocked;
  }, [anyOverlay, fight, treeBlocked]);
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
          // Holding Space carves only with hold-to-carve (Steady Hands), at its rate.
          const every = holdInterval(benchView(stateRef.current).holdRate);
          const t = performance.now();
          if (every === 0 || t - lastRepeat.current < every) return;
          lastRepeat.current = t;
        }
        carve();
        return;
      }
      if ((e.key === "t" || e.key === "T") && !e.repeat) {
        if (treeBlockRef.current === null) openTree();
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
  }, [loaded, carve, attack, openBrilliancy, openTree]);

  // ---------------------------------------------------------------- derived view data
  const now = state.lastSeen;
  const counter = counterView(state);
  const info = leagueInfo(state);
  const gate = gateStatus(state);
  const blitz = blitzView(state);
  const bench = benchView(state);
  const rows = workshopRows(state);
  const alerts = sideTabAlerts(state);
  const treeAlert = treeBadge(state) > 0;
  const tabAlerts = useMemo(() => ({ tree: treeAlert, coaches: alerts.coaches }), [treeAlert, alerts.coaches]);
  const coach = tutorialView(state);
  const treeHint = treeHintView(state, coach.active);
  const tempo = tempoView(state, now);
  const trophies = trophyView(state);
  const everHadTrophy = trophies.trophies > 0 || trophies.earned > 0;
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
            blitzTotalMs={blitz.totalMs}
            blitzFactor={blitz.factor}
            trophies={everHadTrophy ? trophies.trophies : null}
            tempo={tempo.unlocked ? { value: tempo.value, multiplier: tempo.goldMult, onFire: tempo.onFire } : null}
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
                perfectCutKey={events.perfectCut}
                perfectCutText={events.perfectCutText}
                onFire={tempo.unlocked && tempo.onFire}
                paused={paused}
                settings={state.settings}
                onCarve={carve}
                onSelect={selectBench}
              />
              <WorkshopRows rows={rows} onBuy={buyWorkshop} onBreakFreeze={breakFreeze} />
            </div>
            <Hall
              state={state}
              boardMates={events.boardMates}
              boardLastMates={events.boardLastMates}
              boardBrilliant={events.boardBrilliant}
              boardImmortal={events.boardImmortal}
              immortalKey={events.immortal}
              onAttack={attack}
              onBrilliancy={openBrilliancy}
              onBench={benchCoach}
              onChallenge={challenge}
              onBuyBoard={buyBoard}
              onStartSeason={askSeason}
              quiet={hallCovered}
            />
            <FactorySidePanel active={tab} alerts={tabAlerts} onChange={setTab}>
              {tab === "tree" ? (
                <TreeTab state={state} onBuy={buyNode} onOpenTree={openTree} treeBlocked={treeBlocked} />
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

        {treeShown ? (
          <TreeScreen state={state} goldRate={counter.goldRate} camera={treeCamera} onCamera={setTreeCamera} onBuy={buyNode} onClose={closeTree} />
        ) : null}

        {titleOpen ? null : <FactoryToasts toasts={state.toasts} settings={state.settings} dispatch={dispatch} />}

        {/* The drama layer: above the screen, below the dialogs. Each part decides from the state whether it shows. */}
        <IncidentLayer state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />
        <BossArena state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />
        <FactoryCeremonies state={state} dispatch={dispatch} now={now} clock={clock} paused={paused} />

        {coach.active ? (
          <FactoryCoach view={coach} hidden={coachCovered} onSkip={skipTutorial} />
        ) : (
          <FactoryCoach view={treeHint} hidden={coachCovered} onSkip={dismissTreeHint} skipLabel="Got it" />
        )}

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
        ) : offlineOpen && state.offline ? (
          <FactoryOffline report={state.offline} bossName={state.offline.stoppedAtGate ? info.bossName : null} onClose={dismissOffline} />
        ) : introOpen ? (
          <FactoryIntro panels={introView(state).panels} onDone={finishIntro} />
        ) : null}
      </div>
      <CrtOverlay enabled={state.settings.crt} />
    </FxProvider>
  );
}
