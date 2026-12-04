"use client";

import {
  CROWN_BONUS,
  crownUpgradeRows,
  formatMultiplier,
  formatNumber,
  PROMOTION_MIN_TITLE,
  promotionStatus,
  titleName,
  type GameAction,
  type GameState,
} from "@/lib/game";
import { Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { BuyButton } from "@/components/ui/BuyButton";
import { Chip } from "@/components/ui/Chip";
import { Switch } from "@/components/ui/Switch";

export interface PromotionTabProps {
  state: GameState;
  act: (action: GameAction) => void;
  /** Opens the confirmation modal. */
  onPromote: () => void;
}

const BONUS_PERCENT = Math.round(CROWN_BONUS * 100);

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="ig-inset px-3 py-2">
      <dt className="text-[15px] leading-tight text-muted">{label}</dt>
      <dd className="ig-text-outline mt-1 text-[22px] leading-none font-bold text-crown">{value}</dd>
    </div>
  );
}

/** A pawn on the last rank becoming a queen under a crown: the Promotion emblem. */
function Emblem({ dim = false }: { dim?: boolean }) {
  return (
    <div aria-hidden="true" className={`flex items-end gap-2 ${dim ? "opacity-50 grayscale" : ""}`}>
      <PieceSprite type="p" color="w" scale={3} />
      <span className="mb-5 h-0 w-0 border-y-[8px] border-l-[10px] border-y-transparent border-l-crown" />
      <span className="relative">
        <span className="absolute -top-5 left-1/2 -translate-x-1/2">
          <Icon name="crown" scale={2} />
        </span>
        <PieceSprite type="q" color="w" scale={3} />
      </span>
    </div>
  );
}

/** Prestige in crown purple: Crowns, the Promote button and Crown upgrades. A teaser before title 5. */
export function PromotionTab({ state, act, onPromote }: PromotionTabProps) {
  const p = promotionStatus(state);
  if (!p.unlocked) {
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <Emblem dim />
        <h2 className="ig-heading text-[24px] text-crown!">Promotion</h2>
        <p className="flex items-center gap-2 text-[15px] font-semibold text-muted">
          <Icon name="lock" scale={2} />
          Locked until {titleName(PROMOTION_MIN_TITLE)}
        </p>
        <p className="max-w-sm text-[17px] leading-normal text-muted">
          Reach {titleName(PROMOTION_MIN_TITLE)} to unlock Promotion. Like a pawn reaching the last rank, your academy
          can then start over stronger and earn Crowns: permanent bonuses that make every new run faster.
        </p>
      </div>
    );
  }
  const crownRows = crownUpgradeRows(state);
  return (
    <div className="flex flex-col gap-4 pb-1">
      <section aria-label="Promote" className="ig-card bg-crown-dark! p-3">
        <div className="flex items-center gap-4">
          <Emblem />
          <p className="min-w-0 flex-1 text-[15px] leading-snug text-text">
            End this run like a pawn on the last rank. Keep mastery, lessons and achievements; every Crown ever earned
            adds +{BONUS_PERCENT} % to all production.
          </p>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          <Stat label="Crowns on Promotion" value={`+${formatNumber(p.crownsGain)}`} />
          <Stat label="Crown bonus" value={`${formatMultiplier(p.bonusNow)} → ${formatMultiplier(p.bonusAfter)}`} />
        </dl>
        <p className="mt-2 text-[15px] text-text/80">Next Crown at {formatNumber(p.nextCrownAt)} Insight this run.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="crown" size="lg" disabled={!p.available} onClick={onPromote}>
            <Icon name="crown" scale={2} />
            Promote
          </Button>
          {p.reason ? <span className="text-[15px] text-text/80">{p.reason}</span> : null}
        </div>
        {p.autoPromote.owned ? (
          <div className="mt-3">
            <Switch
              label="Auto-Promotion"
              checked={p.autoPromote.enabled}
              onChange={(v) => act({ type: "setAutoPromote", enabled: v })}
            />
            <p className="mt-1 text-[15px] text-text/80">Promotes by itself when a run would at least double your Crowns.</p>
          </div>
        ) : null}
      </section>

      <section aria-label="Crown upgrades">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="ig-heading text-[20px] text-crown!">Crown upgrades</h2>
          <span className="ig-inset flex items-center gap-1.5 px-2 py-1 text-[17px] font-bold text-crown">
            <Icon name="crown" scale={2} />
            {formatNumber(p.crowns)} <span className="text-[15px] font-semibold text-muted">to spend</span>
          </span>
        </div>
        <ul className="flex flex-col gap-3">
          {crownRows.map((row) => {
            const action = row.action;
            return (
              <li key={row.def.id} className="ig-card flex items-center gap-3 p-2.5" aria-label={row.def.name}>
                <span aria-hidden="true" className={`ig-tile h-12 w-12 ${row.owned ? "bg-crown-dark!" : ""}`}>
                  <Icon name="crown" scale={2} className={row.owned ? "" : "opacity-60"} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[17px] leading-tight font-bold text-text">{row.def.name}</h3>
                  <p className="text-[15px] leading-snug text-muted">{row.def.description}</p>
                </div>
                {action ? (
                  <BuyButton
                    size="sm"
                    label="Buy"
                    cost={row.def.cost}
                    currency="crown"
                    affordable={row.affordable}
                    onBuy={() => act(action)}
                    className="shrink-0"
                    aria-label={`Buy ${row.def.name} for ${formatNumber(row.def.cost)} Crowns`}
                  />
                ) : (
                  <Chip tone="crown" icon={<Icon name="check" scale={1} />}>
                    Owned
                  </Chip>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
