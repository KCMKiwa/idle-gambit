"use client";

// The centre of the factory (SPEC §13.4, §14.6): the goal banner, the boards in a grid (1 large,
// 2 side by side, 3–4 in 2×2, 5–8 in 4×2) with the "Buy board" card, and the boss panel pinned to
// the bottom (full with 1–4 boards, a strip with 5–8; at the gate it is the challenge card; in the
// Hall of Fame it offers the next season). Behind it all the league's place (`LeagueBackdrop`);
// over it the IMMORTAL!!! stamp and the "Season N" banner.
import { memo, useEffect, useMemo, useRef } from "react";
import {
  boardPurchase,
  boardViews,
  LEAGUES,
  leagueInfo,
  nextGoal,
  tempoView,
  type BoardPurchase,
  type FactoryState,
  type PieceId,
} from "@/lib/factory";
import { playSfx } from "@/lib/sfx";
import { Icon } from "@/components/art";
import { ImmortalStamp, LeagueBackdrop, LeagueStrip, immortalFx, usePlayed, useReducedMotion } from "@/components/factory/art";
import { useFx } from "@/components/fx";
import { BoardCard } from "./BoardCard";
import { BossPanel } from "./BossPanel";
import { GRID_COLUMNS, cardVariant, formatPrice, gridCells, type CardVariant } from "../view";

export interface HallProps {
  state: FactoryState;
  boardMates: readonly number[];
  boardLastMates: readonly number[];
  onAttack: (index: number) => void;
  onBrilliancy: () => void;
  onBench: (index: number, benched: boolean) => void;
  onChallenge: () => void;
  onBuyBoard: () => void;
  /** Hall of Fame: opens the "Start season N" confirm dialog. */
  onStartSeason?: () => void;
  /** Per board: Brilliant and Immortal checkmates (screen event counters). */
  boardBrilliant?: readonly number[];
  boardImmortal?: readonly number[];
  /** +1 per Immortal: the stamp over the hall, the stage shake and the fanfare. */
  immortalKey?: number;
  /** A dialog covers the screen: no coin flights from the boards. */
  quiet?: boolean;
}

/** "Season 2" for a moment after a new season starts (CSS fades it out; nothing on mount). */
function SeasonBanner({ season }: { season: number }) {
  const played = usePlayed(season);
  const reduced = useReducedMotion();
  if (!played || season < 2) return null;
  return (
    <div key={season} className={`ig-fx3-season ${reduced ? "ig-fx3-season-still" : ""}`} role="status" data-testid="season-banner">
      <span className="ig-heading">Season {season}</span>
    </div>
  );
}

const GoalBanner = memo(function GoalBanner({ text }: { text: string }) {
  return (
    <div className="ig-scroll flex min-h-10 shrink-0 items-center gap-2 px-3 py-1" data-testid="goal-banner">
      <Icon name="star" scale={2} className="shrink-0" />
      <p className="min-w-0 text-[15px] leading-tight font-bold">{text}</p>
    </div>
  );
});

const BuyBoardCard = memo(function BuyBoardCard({
  purchase,
  strip,
  onBuy,
}: {
  purchase: BoardPurchase;
  strip: boolean;
  onBuy: () => void;
}) {
  const next = purchase.owned + 1;
  return (
    <div className={`ig-fx3-buyboard ${strip ? "ig-fx3-buyboard-strip" : ""}`} data-testid="buy-board">
      <Icon name="tables" scale={2} className={purchase.reason === "league" ? "ig-grey" : ""} />
      <span className="min-w-0 text-[15px] leading-tight text-muted">
        {purchase.reason === "league" ? purchase.reasonText : `Board ${next}: one more king to mate`}
      </span>
      {purchase.reason === "league" ? null : (
        <button
          type="button"
          className="ig-btn ig-btn-sm ig-btn-brass shrink-0"
          disabled={!purchase.canBuy}
          title={purchase.canBuy || purchase.nextCost === null ? `Buy board ${next}` : `Not enough gold: board ${next} costs ${formatPrice(purchase.nextCost)}`}
          onClick={onBuy}
        >
          Buy board
          <span className="flex items-center gap-0.5">
            <Icon name="coin" scale={1} />
            {purchase.nextCost === null ? "–" : formatPrice(purchase.nextCost)}
          </span>
        </button>
      )}
    </div>
  );
});

const NONE: readonly number[] = [];

export function Hall({
  state,
  boardMates,
  boardLastMates,
  onAttack,
  onBrilliancy,
  onBench,
  onChallenge,
  onBuyBoard,
  onStartSeason,
  boardBrilliant = NONE,
  boardImmortal = NONE,
  immortalKey = 0,
  quiet = false,
}: HallProps) {
  const fx = useFx();
  const hallRef = useRef<HTMLElement>(null);
  const live = useRef({ quiet, settings: state.settings });
  useEffect(() => {
    live.current = { quiet, settings: state.settings };
  });
  // An Immortal: the stage shakes, rainbow confetti over the hall, the fanfare (not while a dialog,
  // a fight or a ceremony covers the hall: then the stamp is not drawn either).
  const immortalSeen = useRef(immortalKey);
  useEffect(() => {
    if (immortalSeen.current === immortalKey) return;
    immortalSeen.current = immortalKey;
    const el = hallRef.current;
    if (!el || live.current.quiet) return;
    const r = el.getBoundingClientRect();
    immortalFx(fx, { x: r.left + r.width / 2, y: r.top + r.height * 0.4 });
    playSfx("immortal", live.current.settings);
  }, [immortalKey, fx]);

  const goal = nextGoal(state);
  const info = leagueInfo(state);
  const views = boardViews(state);
  const purchase = boardPurchase(state);
  const league = state.league;
  // One recipe object per league, so the memoised cards keep it.
  const recipe = useMemo(() => LEAGUES[Math.min(league, LEAGUES.length - 1)].recipe, [league]);
  const variant: CardVariant = cardVariant(views.length);
  const cells = gridCells(views.length);
  const free = views.length < cells;
  // The buy card takes a free cell of the grid (with one board: the space under it). With a full
  // grid it is a strip under it, and only while a board can be bought: a locked board is already
  // named by the boss panel ("Beat Pete to unlock: … Board 3").
  const showBuy = purchase.reason !== "max" && (views.length === 1 || free || purchase.reason !== "league");
  const buyInGrid = showBuy && (views.length === 1 || free);
  const onFire = tempoView(state, state.lastSeen).onFire;

  return (
    <section ref={hallRef} aria-label="The hall" className="ig-fx3-hall relative flex min-h-0 min-w-0 flex-col gap-2" data-league={league}>
      <LeagueBackdrop league={league} className="ig-fx3-hall-backdrop" />
      <GoalBanner text={goal.text} />
      <LeagueStrip league={league} />
      <div
        className={`ig-fx3-grid ig-fx3-grid-${variant}`}
        style={{
          gridTemplateColumns: `repeat(${GRID_COLUMNS[variant]}, minmax(0, 1fr))`,
          gridTemplateRows: variant === "large" ? "auto minmax(0, 1fr)" : undefined,
        }}
        data-testid="board-grid"
        data-cells={cells}
      >
        {views.map((v) => {
          const missing = (Object.keys(v.missing) as PieceId[]).filter((p) => v.missing[p] > 0).join(",");
          return (
            <BoardCard
              key={v.index}
              index={v.index}
              variant={variant}
              league={state.league}
              recipe={recipe}
              missing={missing}
              running={v.status === "running"}
              progress={v.progress}
              attackKey={state.boards[v.index]?.attack?.endsAt ?? 0}
              tables={v.tables}
              queue={v.queue}
              queueCap={v.queueCap}
              canAttack={v.canAttack}
              coach={v.coach}
              benched={v.benched}
              brilliancy={v.brilliancy}
              gate={info.atGate}
              mateKey={boardMates[v.index] ?? 0}
              lastMates={boardLastMates[v.index] ?? 0}
              brilliantKey={boardBrilliant[v.index] ?? 0}
              immortalKey={boardImmortal[v.index] ?? 0}
              onFire={onFire}
              quiet={quiet}
              settings={state.settings}
              onAttack={onAttack}
              onBrilliancy={onBrilliancy}
              onBench={onBench}
            />
          );
        })}
        {buyInGrid ? <BuyBoardCard purchase={purchase} strip={false} onBuy={onBuyBoard} /> : null}
      </div>
      {showBuy && !buyInGrid ? <BuyBoardCard purchase={purchase} strip onBuy={onBuyBoard} /> : null}
      <BossPanel state={state} compact={variant === "small"} onChallenge={onChallenge} onStartSeason={onStartSeason} />
      {quiet ? null : <ImmortalStamp playKey={immortalKey} />}
      <SeasonBanner season={state.season.number} />
    </section>
  );
}
