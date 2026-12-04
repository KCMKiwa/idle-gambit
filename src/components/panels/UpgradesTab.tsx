"use client";

import { formatNumber, upgradeRows, type GameAction, type GameState, type UpgradeRow } from "@/lib/game";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";

export interface UpgradesTabProps {
  state: GameState;
  act: (action: GameAction) => void;
}

function Pips({ level, max }: { level: number; max: number }) {
  return (
    <span className="flex gap-1" aria-label={`Level ${level} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${i < level ? "bg-brass" : "border border-line bg-raised"}`}
        />
      ))}
    </span>
  );
}

function Row({ row, act }: { row: UpgradeRow; act: (action: GameAction) => void }) {
  const action = row.action;
  return (
    <li className="flex items-center gap-3 rounded-[10px] border border-line p-3" aria-label={row.name}>
      <div className={`min-w-0 flex-1 ${row.available || row.maxed ? "" : "opacity-60"}`}>
        <div className="flex items-center gap-2">
          <h3 className="truncate text-sm font-semibold text-text">{row.name}</h3>
          {row.maxLevel > 1 ? <Pips level={row.level} max={row.maxLevel} /> : null}
        </div>
        <p className="mt-0.5 text-xs text-muted">
          {row.current}
          {row.next ? <span className="text-text"> → {row.next}</span> : null}
        </p>
        {row.requirement ? <p className="mt-0.5 text-xs text-info">{row.requirement}</p> : null}
      </div>
      {action ? (
        <Button size="sm" disabled={!row.affordable} onClick={() => act(action)} className="shrink-0">
          Buy · {formatNumber(row.cost)}
        </Button>
      ) : (
        <Chip tone="good">{row.kind === "coach" ? "Owned" : "Maxed"}</Chip>
      )}
    </li>
  );
}

/** Insight upgrades and coaches. Everything here resets on Promotion. */
export function UpgradesTab({ state, act }: UpgradesTabProps) {
  const rows = upgradeRows(state);
  const upgrades = rows.filter((r) => r.kind === "upgrade");
  const coaches = rows.filter((r) => r.kind === "coach");
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Insight upgrades">
        <h2 className="mb-2 font-serif text-base text-text">Insight upgrades</h2>
        <ul className="flex flex-col gap-2">
          {upgrades.map((row) => (
            <Row key={row.key} row={row} act={act} />
          ))}
        </ul>
      </section>
      <section aria-label="Coaches">
        <h2 className="font-serif text-base text-text">Coaches</h2>
        <p className="mb-2 text-xs text-muted">A coach hires students of one lesson for you whenever you can afford them.</p>
        <ul className="flex flex-col gap-2">
          {coaches.map((row) => (
            <Row key={row.key} row={row} act={act} />
          ))}
        </ul>
      </section>
    </div>
  );
}
