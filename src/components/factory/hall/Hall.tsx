"use client";

// The centre of the factory (SPEC §13.4): the goal banner, the boards in a grid (1 large, 2 side
// by side, 3–4 in 2×2, 5–8 in 4×2) with the "Buy board" card, and the boss panel pinned to the
// bottom (full with 1–4 boards, a strip with 5–8; at the gate it is the challenge card).
import { memo, useMemo } from "react";
import { boardPurchase, boardViews, LEAGUES, leagueInfo, nextGoal, type BoardPurchase, type FactoryState, type PieceId } from "@/lib/factory";
import { Icon } from "@/components/art";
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
  /** A dialog covers the screen: no coin flights from the boards. */
  quiet?: boolean;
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

export function Hall({ state, boardMates, boardLastMates, onAttack, onBrilliancy, onBench, onChallenge, onBuyBoard, quiet = false }: HallProps) {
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

  return (
    <section aria-label="The hall" className="flex min-h-0 min-w-0 flex-col gap-2">
      <GoalBanner text={goal.text} />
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
      <BossPanel state={state} compact={variant === "small"} onChallenge={onChallenge} />
    </section>
  );
}
