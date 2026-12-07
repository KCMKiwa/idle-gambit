"use client";

// The centre of the factory (SPEC §13.4): the goal banner, at the gate the CHALLENGE button with
// the pre-fight facts, the boss taunting from 80 % of a league on, and the boards in a grid
// (1 large, 2 side by side, 3–4 in 2×2, 5–8 in 4×2) with the "Buy board" card.
import { memo, useMemo } from "react";
import {
  boardPurchase,
  boardViews,
  bossCard,
  bossTauntsActive,
  formatNumber,
  gateStatus,
  LEAGUES,
  leagueInfo,
  nextGoal,
  type BoardPurchase,
  type BossCard,
  type BossId,
  type FactoryState,
  type PieceId,
} from "@/lib/factory";
import { Character, Icon } from "@/components/art";
import { BoardCard } from "./BoardCard";
import { GRID_COLUMNS, cardVariant, formatPrice, formatSeconds, gridCells, tauntAt, type CardVariant } from "../view";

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

const GoalBanner = memo(function GoalBanner({ text, boss, taunt }: { text: string; boss: BossId | null; taunt: string | null }) {
  return (
    <div className="relative flex shrink-0 items-center gap-2">
      <div className="ig-scroll flex min-h-10 min-w-0 flex-1 items-center gap-2 px-3 py-1" data-factory-tutorial="gate" data-testid="goal-banner">
        <Icon name="star" scale={2} className="shrink-0" />
        <p className="min-w-0 text-[15px] leading-tight font-bold">{text}</p>
      </div>
      {boss ? (
        <div className="relative shrink-0" data-testid="boss-taunt">
          <span className="ig-tile ig-fx3-taunt-face h-11 w-11" title="The boss is watching">
            <Character character={boss} mood={taunt ? "angry" : "idle"} scale={1} />
          </span>
          {taunt ? (
            <span key={taunt} className="ig-fx3-taunt ig-pop" role="status">
              {taunt}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

const GatePanel = memo(function GatePanel({
  card,
  shortName,
  onChallenge,
}: {
  card: BossCard;
  shortName: string;
  onChallenge: () => void;
}) {
  const cooling = card.cooldownMs > 0;
  const ready = card.strikesInStock >= card.strikesNeeded;
  return (
    <div className="ig-panel ig-panel-raised flex shrink-0 items-center gap-3 px-3 py-2" data-testid="gate-panel">
      <button
        type="button"
        className={`ig-btn ig-btn-lg ig-btn-bad ig-fx3-challenge ${cooling ? "" : "ig-fx3-pulse"}`}
        disabled={!card.canChallenge}
        onClick={onChallenge}
      >
        <Icon name="swords" scale={2} />
        {cooling ? `Rematch in ${Math.ceil(card.cooldownMs / 1000)} s` : `CHALLENGE ${shortName.toUpperCase()}`}
      </button>
      <div className="flex min-w-0 flex-col gap-0.5 text-[15px] leading-tight">
        <span className={ready ? "font-bold text-good" : "font-bold text-brass"} data-testid="strikes-in-stock">
          {formatNumber(card.strikesInStock)} / {card.strikesNeeded} strikes in stock
        </span>
        <span className="text-muted">
          {card.hits} hits · {formatSeconds(card.fuseMs)} fuse
          {cooling ? null : ready ? "" : " · stock up first?"}
        </span>
      </div>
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
        <button type="button" className="ig-btn ig-btn-sm ig-btn-brass shrink-0" disabled={!purchase.canBuy} onClick={onBuy}>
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
  const card = bossCard(state);
  const gate = gateStatus(state);
  const league = state.league;
  // One recipe object per league, so the memoised cards keep it.
  const recipe = useMemo(() => LEAGUES[Math.min(league, LEAGUES.length - 1)].recipe, [league]);
  const variant: CardVariant = cardVariant(views.length);
  const cells = gridCells(views.length);
  const showBuy = purchase.reason !== "max";
  // The buy card takes a free cell of the grid; with a full grid it is a strip under it.
  const buyInGrid = showBuy && views.length < cells;
  const taunting = bossTauntsActive(state) && info.bossId !== null;
  const taunt = taunting && info.bossId ? tauntAt(info.bossId, state.lastSeen) : null;

  return (
    <section aria-label="The hall" className="flex min-h-0 min-w-0 flex-col gap-2">
      <GoalBanner text={goal.text} boss={taunting ? info.bossId : null} taunt={taunt} />
      {info.atGate && card && !state.boss.fight ? (
        <GatePanel card={card} shortName={gate.bossShortName ?? card.name} onChallenge={onChallenge} />
      ) : null}
      <div
        className={`ig-fx3-grid ig-fx3-grid-${variant}`}
        style={{ gridTemplateColumns: `repeat(${GRID_COLUMNS[variant]}, minmax(0, 1fr))` }}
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
    </section>
  );
}

