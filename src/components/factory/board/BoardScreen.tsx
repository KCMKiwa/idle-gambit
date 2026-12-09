"use client";

// The Stage of version 4.1 (SPEC §16.2): three columns, one job each, no top bar. The run column
// (x 16, 256 px: the opponent card, checkmates, power and Tempo, gold and Trophies, the league
// ladder, the footer buttons), the board column (x 288, 592 px: the line above the board, the board
// (`BoardArena`), the boss's speech bubble over its top edge, and the message strip under it), and
// the shop column (x 896, 368 px: the shop with Up next, Your set, the coaches). Flashes of the lib
// become effects and sounds here (`useBoardFx`); coins fly over the whole stage to the gold card.
// No game maths: view models in, actions out.
import { memo, useCallback, useMemo, useSyncExternalStore } from "react";
import {
  armyRosterView,
  blitzView,
  boardView,
  bossCardView,
  canStartSeason,
  coachBoardsView,
  counterView,
  ladderView,
  tempoView,
  trophyView,
  type FactoryAction,
  type FactoryState,
  type NodeId,
  type Toast,
  type TutorialView,
} from "@/lib/factory";
import { Icon } from "@/components/art";
import { CoinFly } from "../art";
import type { ScreenEvents } from "../root";
import { ArmyRoster } from "./ArmyRoster";
import { BoardArena } from "./BoardArena";
import type { BoardFxStore } from "./boardFx";
import { BossSpeech, speechLine } from "./BossSpeech";
import { CoachStrip } from "./CoachStrip";
import { MessageStrip } from "./MessageStrip";
import { OpponentCard } from "./OpponentCard";
import { RunColumn } from "./RunColumn";
import { UpNextPanel } from "./UpNextPanel";
import { useBoardFx } from "./useBoardFx";

export interface BoardScreenProps {
  state: FactoryState;
  events: Pick<ScreenEvents, "floor" | "epoch">;
  /** The game clock now (for the actions). */
  clock: () => number;
  /** Actions with their sounds (hits, CHALLENGE). */
  dispatch: (action: FactoryAction) => void;
  /** Actions without a sound (dismissing a toast); default `dispatch`. */
  dispatchQuiet?: (action: FactoryAction) => void;
  /** A dialog or the title screen is up: no input. */
  paused: boolean;
  onBuy: (id: NodeId) => void;
  onOpenTree: () => void;
  treeBlocked: string | null;
  onStartSeason: () => void;
  onOpenRecords?: () => void;
  onToggleMute?: () => void;
  onOpenSettings?: () => void;
  /** The toast to show in the message strip, or null. */
  toast?: Toast | null;
  /** The tutorial's step while it shows (null when done or covered). */
  tutorial?: TutorialView | null;
  onSkipTutorial?: () => void;
  /** The hint of the moment in the message strip, or null. */
  hint: string | null;
}

const noop = () => {};

/** Blitz while it runs, at the right of the line above the board: "BLITZ ×5 23 s" and a shrinking bar. */
export function BlitzTag({ msLeft, totalMs, factor }: { msLeft: number; totalMs: number; factor: number }) {
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  const f = totalMs > 0 ? Math.max(0, Math.min(1, msLeft / totalMs)) : 0;
  return (
    <span className="ig-st-blitz" role="status" aria-label={`Blitz: gold ×${factor}, ${seconds} seconds left`} data-testid="blitz-chip">
      <Icon name="flame" scale={2} />
      <span>BLITZ ×{factor}</span>
      <span className="ig-st-blitz-time">{seconds} s</span>
      <span className="ig-st-blitz-bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${f})` }} />
      </span>
    </span>
  );
}

/** The coins in flight, over the whole stage (from a square to the gold counter). */
const CoinLayer = memo(function CoinLayer({ store }: { store: BoardFxStore }) {
  const coins = useSyncExternalStore(
    store.subscribe,
    () => store.getSnapshot().coins,
    () => store.getSnapshot().coins,
  );
  return (
    <div className="ig-bs-coins" aria-hidden="true">
      {coins.map((c) => (
        <CoinFly key={c.id} from={c.from} to={c.to} arc={70} />
      ))}
    </div>
  );
});

/** The clock's burn key and text (a missed CHECK!), from the effects. */
function useBurn(store: BoardFxStore): { key: number; text: string } {
  const key = useSyncExternalStore(store.subscribe, () => store.getSnapshot().burnKey, () => store.getSnapshot().burnKey);
  const text = useSyncExternalStore(store.subscribe, () => store.getSnapshot().burnText, () => store.getSnapshot().burnText);
  return { key, text };
}

export function BoardScreen({
  state,
  events,
  clock,
  dispatch,
  dispatchQuiet,
  paused,
  onBuy,
  onOpenTree,
  treeBlocked,
  onStartSeason,
  onOpenRecords = noop,
  onToggleMute = noop,
  onOpenSettings = noop,
  toast = null,
  tutorial = null,
  onSkipTutorial = noop,
  hint,
}: BoardScreenProps) {
  const now = state.lastSeen;
  const store = useBoardFx(state, events);
  const view = useMemo(() => boardView(state, now), [state, now]);
  const tempo = tempoView(state, now);
  const card = bossCardView(state, now);
  const coaches = coachBoardsView(state, now);
  const roster = useMemo(() => armyRosterView(state), [state]);
  const ladder = useMemo(() => ladderView(state), [state]);
  const counter = counterView(state);
  const blitz = blitzView(state, now);
  const burn = useBurn(store);
  const speech = speechLine(card);
  const fight = state.boss.fight !== null;

  const onHit = useCallback((square: number) => dispatch({ type: "hit", square, now: clock() }), [dispatch, clock]);
  const onChallenge = useCallback(() => dispatch({ type: "challengeBoss", now: clock() }), [dispatch, clock]);

  return (
    <>
      <RunColumn
        opponent={
          <OpponentCard
            card={card}
            burnKey={burn.key}
            burnText={burn.text}
            paused={paused}
            onChallenge={onChallenge}
            nextSeason={canStartSeason(state) ? state.season.number + 1 : null}
            onStartSeason={onStartSeason}
          />
        }
        mates={{ mates: counter.mates, target: counter.target, fraction: counter.fraction }}
        power={{ hand: view.handPower, army: view.armyDps, tempo }}
        gold={{ gold: state.gold, goldRate: counter.goldRate, trophies: trophyView(state).trophies }}
        ladder={ladder}
        fight={fight}
        footer={{ muted: state.settings.muted, onToggleMute, onOpenSettings }}
        onOpenRecords={onOpenRecords}
      />
      <div className="ig-st-centre" data-speech={speech ? "" : undefined}>
        <BoardArena view={view} tempo={tempo} store={store} paused={paused} onHit={onHit} hint={null} />
        {blitz.msLeft > 0 ? <BlitzTag msLeft={blitz.msLeft} totalMs={blitz.totalMs} factor={blitz.goldFactor} /> : null}
        {speech ? <BossSpeech text={speech} /> : null}
        <MessageStrip
          toast={toast}
          tutorial={tutorial}
          onSkipTutorial={onSkipTutorial}
          hint={hint}
          settings={state.settings}
          dispatch={dispatchQuiet ?? dispatch}
        />
      </div>
      <div className="ig-st-shopcol" data-testid="shop-column">
        <UpNextPanel state={state} onBuy={onBuy} onOpenTree={onOpenTree} treeBlocked={treeBlocked} />
        <ArmyRoster view={roster} />
        <CoachStrip view={coaches} />
      </div>
      <CoinLayer store={store} />
    </>
  );
}
