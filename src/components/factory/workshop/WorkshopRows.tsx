"use client";

// The five workshop rows under the bench (SPEC §13.4): piece, stock (rolling), rate, the
// workshop with its count, buy ×1 / ×10 / Max. The piece that limits the checkmate rate carries
// a "needed" marker; locked rows name the boss to beat; a frozen row (Zugzwang) is iced over and
// every click on it chips at the ice.
import { memo, useRef, useState } from "react";
import type { BuyAmount, PieceId, WorkshopRow } from "@/lib/factory";
import { FACTORY_PIECE_TYPE, Icon, PieceSprite } from "@/components/art";
import { IceOverlay, WorkshopSprite, usePlayed } from "@/components/factory/art";
import { useRollingNumber } from "@/components/shell/useRollingNumber";
import { formatAmount, formatPerSecond, formatPrice } from "../view";

export interface WorkshopRowsProps {
  rows: readonly WorkshopRow[];
  onBuy: (piece: PieceId, amount: BuyAmount) => void;
  onBreakFreeze: () => void;
}

function sameRow(a: WorkshopRow, b: WorkshopRow): boolean {
  for (const key of Object.keys(a) as (keyof WorkshopRow)[]) if (a[key] !== b[key]) return false;
  return true;
}

function Stock({ value, rate }: { value: number; rate: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useRollingNumber(ref, value, rate, formatAmount);
  return (
    <span ref={ref} className="ig-text-outline inline-block origin-left text-[22px] leading-none font-bold text-text" data-testid="stock">
      {formatAmount(value)}
    </span>
  );
}

function BuyButton({
  label,
  cost,
  enabled,
  ariaLabel,
  tutorial,
  onClick,
}: {
  label: string;
  cost: number | null;
  enabled: boolean;
  ariaLabel: string;
  tutorial?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="ig-btn ig-btn-sm ig-fx3-buy"
      disabled={!enabled}
      aria-label={ariaLabel}
      title={enabled ? ariaLabel : cost === null ? "Not enough gold for one more" : `Not enough gold: costs ${formatPrice(cost)}`}
      data-factory-tutorial={tutorial}
      onClick={onClick}
    >
      <span className="leading-none">{label}</span>
      <span className="flex items-center gap-0.5 leading-none text-brass">
        <Icon name="coin" scale={1} />
        {cost === null ? "–" : formatPrice(cost)}
      </span>
    </button>
  );
}

interface RowProps {
  row: WorkshopRow;
  onBuy: (piece: PieceId, amount: BuyAmount) => void;
  onBreakFreeze: () => void;
}

const Row = memo(
  function Row({ row, onBuy, onBreakFreeze }: RowProps) {
    const [shake, setShake] = useState(0);
    const shaking = usePlayed(shake);
    const type = FACTORY_PIECE_TYPE[row.piece];
    const name = row.workshopName;

    if (!row.unlocked) {
      return (
        <li className="ig-card ig-fx3-row ig-fx3-row-locked" data-piece={row.piece} data-state="locked">
          <PieceSprite type={type} color="w" scale={2} className="ig-grey shrink-0 opacity-60" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[17px] leading-tight text-muted">{name}</span>
            <span className="flex items-center gap-1.5 text-[15px] leading-tight text-muted">
              <Icon name="lock" scale={1} />
              {row.lockReason}
            </span>
          </div>
          <WorkshopSprite piece={row.piece} size={40} className="ig-grey shrink-0 opacity-50" />
        </li>
      );
    }

    if (row.frozen) {
      const text = `Frozen! Click to break free (${row.clicksLeft})`;
      return (
        <li className="ig-fx3-row-li" data-piece={row.piece} data-state="frozen">
          <button
            key={shaking ? `s${shake}` : "still"}
            type="button"
            className={`ig-card ig-fx3-row ig-fx3-row-frozen w-full ${shaking ? "ig-fa-shake" : ""}`}
            aria-label={`${name}: ${text}`}
            onClick={() => {
              setShake((n) => n + 1);
              onBreakFreeze();
            }}
          >
            <PieceSprite type={type} color="w" scale={2} className="shrink-0" />
            <span className="ig-fx3-frozen-text ig-text-outline">{text}</span>
            <WorkshopSprite piece={row.piece} size={40} frozen shakeKey={shake} className="shrink-0" />
            <IceOverlay scale={2} />
          </button>
        </li>
      );
    }

    return (
      <li className="ig-card ig-fx3-row" data-piece={row.piece} data-state="open">
        <PieceSprite type={type} color="w" scale={2} className="shrink-0" label={row.name} />
        <div className="flex w-[78px] min-w-0 shrink-0 flex-col gap-1">
          <Stock value={row.stock} rate={row.rate} />
          <span className="text-[15px] leading-none whitespace-nowrap text-muted" data-testid="rate">
            {formatPerSecond(row.rate)}
          </span>
          {row.isBottleneck ? (
            <span className="ig-fx3-needed" title="Made the slowest for what a checkmate needs: more of these workshops raise your checkmate rate" data-testid="needed">
              needed
            </span>
          ) : null}
        </div>
        <span className="relative shrink-0" title={`${name} ×${row.count}`}>
          <WorkshopSprite piece={row.piece} size={40} working={row.count > 0} label={`${row.count} ${name}${row.count === 1 ? "" : "s"}`} />
          <span className="ig-fx3-count" data-testid="workshop-count">
            {row.count}
          </span>
        </span>
        <div className="ml-auto flex shrink-0 gap-1">
          <BuyButton
            label="×1"
            cost={row.cost1}
            enabled={row.affordable1}
            ariaLabel={`Buy 1 ${name} for ${formatPrice(row.cost1)} gold`}
            tutorial={row.piece === "pawn" ? "workshop-pawn" : undefined}
            onClick={() => onBuy(row.piece, 1)}
          />
          <BuyButton
            label="×10"
            cost={row.cost10}
            enabled={row.affordable10}
            ariaLabel={`Buy 10 ${name}s for ${formatPrice(row.cost10)} gold`}
            onClick={() => onBuy(row.piece, 10)}
          />
          <BuyButton
            label={row.maxCount > 0 ? `Max ${row.maxCount}` : "Max"}
            cost={row.maxCount > 0 ? row.costMax : null}
            enabled={row.maxCount > 0}
            ariaLabel={row.maxCount > 0 ? `Buy ${row.maxCount} ${name}s for ${formatPrice(row.costMax)} gold` : `Buy as many ${name}s as you can afford`}
            onClick={() => onBuy(row.piece, "max")}
          />
        </div>
      </li>
    );
  },
  (a, b) => a.onBuy === b.onBuy && a.onBreakFreeze === b.onBreakFreeze && sameRow(a.row, b.row),
);

/** The rows, sized so all five fit under the bench at 720 px. */
export function WorkshopRows({ rows, onBuy, onBreakFreeze }: WorkshopRowsProps) {
  return (
    <ul aria-label="Workshops" className="flex min-h-0 flex-1 flex-col justify-between gap-1.5">
      {rows.map((row) => (
        <Row key={row.piece} row={row} onBuy={onBuy} onBreakFreeze={onBreakFreeze} />
      ))}
    </ul>
  );
}
