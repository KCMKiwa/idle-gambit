"use client";

// The Board screen of version 4 (SPEC §15.9) below the top bar: the board column on the left
// (x 0–624: the league backdrop, the line above, the 576 px board, the line below) and the right
// column (x 640–1264): the boss card, the Opening Tree button with "Up next", the army roster and
// the coach boards (the roster and the quiet coach line step aside for the tutorial bubble).
// Flashes of the lib become effects and sounds here (`useBoardFx`); coins fly over the whole stage
// to the gold counter. No game maths: view models in, actions out.
import { memo, useCallback, useMemo, useSyncExternalStore } from "react";
import {
  armyRosterView,
  boardView,
  bossCardView,
  canStartSeason,
  coachBoardsView,
  tempoView,
  type FactoryAction,
  type FactoryState,
  type NodeId,
} from "@/lib/factory";
import { CoinFly } from "../art";
import type { ScreenEvents } from "../root";
import { ArmyRoster } from "./ArmyRoster";
import { BoardArena } from "./BoardArena";
import type { BoardFxStore } from "./boardFx";
import { BossCard } from "./BossCard";
import { CoachStrip } from "./CoachStrip";
import { UpNextPanel } from "./UpNextPanel";
import { useBoardFx } from "./useBoardFx";

export interface BoardScreenProps {
  state: FactoryState;
  events: Pick<ScreenEvents, "floor" | "epoch">;
  /** The game clock now (for the actions). */
  clock: () => number;
  dispatch: (action: FactoryAction) => void;
  /** A dialog or the title screen is up: no input. */
  paused: boolean;
  onBuy: (id: NodeId) => void;
  onOpenTree: () => void;
  treeBlocked: string | null;
  onStartSeason: () => void;
  /** The hint of the moment under the board, or null. */
  hint: string | null;
  /** The tutorial bubble sits over the coach strip: its quiet line steps aside. */
  tutorial?: boolean;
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

export function BoardScreen({ state, events, clock, dispatch, paused, onBuy, onOpenTree, treeBlocked, onStartSeason, hint, tutorial = false }: BoardScreenProps) {
  const now = state.lastSeen;
  const store = useBoardFx(state, events);
  const view = useMemo(() => boardView(state, now), [state, now]);
  const tempo = tempoView(state, now);
  const card = bossCardView(state, now);
  const coaches = coachBoardsView(state, now);
  const roster = useMemo(() => armyRosterView(state), [state]);
  const burn = useBurn(store);

  const onHit = useCallback((square: number) => dispatch({ type: "hit", square, now: clock() }), [dispatch, clock]);
  const onChallenge = useCallback(() => dispatch({ type: "challengeBoss", now: clock() }), [dispatch, clock]);

  return (
    <>
      <div className="ig-bs-left">
        <BoardArena view={view} tempo={tempo} store={store} paused={paused} onHit={onHit} hint={hint} />
      </div>
      <div className="ig-bs-right">
        <BossCard
          card={card}
          burnKey={burn.key}
          burnText={burn.text}
          paused={paused}
          onChallenge={onChallenge}
          nextSeason={canStartSeason(state) ? state.season.number + 1 : null}
          onStartSeason={onStartSeason}
        />
        <UpNextPanel state={state} onBuy={onBuy} onOpenTree={onOpenTree} treeBlocked={treeBlocked} />
        {tutorial ? null : <ArmyRoster view={roster} />}
        <CoachStrip view={coaches} quiet={!tutorial} />
      </div>
      <CoinLayer store={store} />
    </>
  );
}
