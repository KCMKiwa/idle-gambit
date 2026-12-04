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
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Switch } from "@/components/ui/Switch";
import { QUEEN } from "@/components/ui/glyph";

export interface PromotionTabProps {
  state: GameState;
  act: (action: GameAction) => void;
  /** Opens the confirmation modal. */
  onPromote: () => void;
}

const BONUS_PERCENT = Math.round(CROWN_BONUS * 100);

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[8px] border border-line bg-raised px-3 py-2">
      <dt className="text-[11px] tracking-wider text-muted uppercase">{label}</dt>
      <dd className="text-lg font-semibold text-text">{value}</dd>
    </div>
  );
}

/** Prestige: Crowns, the Promote button and Crown upgrades. A teaser before title 5. */
export function PromotionTab({ state, act, onPromote }: PromotionTabProps) {
  const p = promotionStatus(state);
  if (!p.unlocked) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <span aria-hidden="true" className="font-chess text-5xl leading-none text-muted">
          {QUEEN}
        </span>
        <h2 className="font-serif text-xl text-text">Promotion</h2>
        <p className="max-w-sm text-sm text-muted">
          Reach {titleName(PROMOTION_MIN_TITLE)} to unlock Promotion. Like a pawn reaching the last rank, your academy
          can then start over stronger and earn Crowns: permanent bonuses that make every new run faster.
        </p>
      </div>
    );
  }
  const crownRows = crownUpgradeRows(state);
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Promote">
        <p className="text-sm text-muted">
          Promotion ends this run the way a pawn reaching the last rank becomes a queen. You keep mastery, lessons and
          achievements, and every Crown you ever earn adds +{BONUS_PERCENT} % to all production.
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          <Stat label="Crowns on Promotion" value={`+${formatNumber(p.crownsGain)}`} />
          <Stat label="Crown bonus" value={`${formatMultiplier(p.bonusNow)} → ${formatMultiplier(p.bonusAfter)}`} />
        </dl>
        <p className="mt-2 text-xs text-muted">Next Crown at {formatNumber(p.nextCrownAt)} Insight this run.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={!p.available} onClick={onPromote}>
            Promote
          </Button>
          {p.reason ? <span className="text-sm text-muted">{p.reason}</span> : null}
        </div>
        {p.autoPromote.owned ? (
          <div className="mt-3">
            <Switch
              label="Auto-Promotion"
              checked={p.autoPromote.enabled}
              onChange={(v) => act({ type: "setAutoPromote", enabled: v })}
            />
            <p className="mt-1 text-xs text-muted">Promotes by itself when a run would at least double your Crowns.</p>
          </div>
        ) : null}
      </section>

      <section aria-label="Crown upgrades">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="font-serif text-base text-text">Crown upgrades</h2>
          <span className="text-sm text-brass">
            <span aria-hidden="true" className="font-chess">
              {QUEEN}
            </span>{" "}
            {formatNumber(p.crowns)} <span className="text-muted">to spend</span>
          </span>
        </div>
        <ul className="flex flex-col gap-2">
          {crownRows.map((row) => {
            const action = row.action;
            return (
              <li key={row.def.id} className="flex items-center gap-3 rounded-[10px] border border-line p-3" aria-label={row.def.name}>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-text">{row.def.name}</h3>
                  <p className="text-xs text-muted">{row.def.description}</p>
                </div>
                {action ? (
                  <Button
                    size="sm"
                    disabled={!row.affordable}
                    onClick={() => act(action)}
                    className="shrink-0"
                    aria-label={`Buy ${row.def.name} for ${formatNumber(row.def.cost)} Crowns`}
                  >
                    Buy · <span className="font-chess">{QUEEN}</span> {formatNumber(row.def.cost)}
                  </Button>
                ) : (
                  <Chip tone="good">Owned</Chip>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
