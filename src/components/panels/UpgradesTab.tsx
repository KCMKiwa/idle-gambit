"use client";

import type { ReactNode } from "react";
import { upgradeRows, type GameAction, type GameState, type UpgradeId, type UpgradeRow } from "@/lib/game";
import { Character, Icon, PieceSprite, type IconName } from "@/components/art";
import { BuyButton } from "@/components/ui/BuyButton";
import { Chip } from "@/components/ui/Chip";
import { lessonPiece } from "@/components/ui/lessonPiece";

export interface UpgradesTabProps {
  state: GameState;
  act: (action: GameAction) => void;
}

const UPGRADE_ICONS: Record<UpgradeId, IconName> = {
  sharperFocus: "insight",
  deepFocus: "hourglass",
  comboTraining: "flame",
  academyManager: "student",
  analysisEngine: "cog",
};

/** Level pips: chunky squares, brass when owned. */
function Pips({ level, max }: { level: number; max: number }) {
  return (
    <span className="flex gap-1" aria-label={`Level ${level} of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`h-3 w-3 rounded-[2px] border-2 border-ink ${i < level ? "bg-brass" : "bg-bg"}`}
        />
      ))}
    </span>
  );
}

/** The item's art: the upgrade icon, the manager, or the coach with the lesson's piece. */
function ItemArt({ row }: { row: UpgradeRow }) {
  let art: ReactNode;
  if (row.kind === "coach" && row.lessonId) {
    art = (
      <span className="relative">
        <Character character="coach" scale={1} mood={row.maxed ? "happy" : "idle"} blink={false} />
        <span className="absolute -right-2 -bottom-1">
          <PieceSprite type={lessonPiece(row.lessonId)} color="w" scale={1} />
        </span>
      </span>
    );
  } else if (row.id === "academyManager") {
    art = <Character character="manager" scale={1} mood={row.maxed ? "happy" : "idle"} blink={false} />;
  } else {
    art = <Icon name={row.id ? UPGRADE_ICONS[row.id] : "star"} scale={3} />;
  }
  return (
    <span aria-hidden="true" className={`ig-tile h-14 w-14 ${row.maxed ? "bg-good-dark!" : ""}`}>
      {art}
    </span>
  );
}

function Row({ row, act }: { row: UpgradeRow; act: (action: GameAction) => void }) {
  const action = row.action;
  const dim = !row.available && !row.maxed;
  return (
    <li className={`ig-card flex items-center gap-3 p-2.5 ${dim ? "bg-panel!" : ""}`} aria-label={row.name}>
      <span className={dim ? "opacity-60" : ""}>
        <ItemArt row={row} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className={`text-[17px] leading-tight font-bold ${dim ? "text-muted" : "text-text"}`}>{row.name}</h3>
          {row.maxLevel > 1 ? <Pips level={row.level} max={row.maxLevel} /> : null}
        </div>
        <p className="mt-0.5 text-[15px] leading-snug text-muted">
          {row.current}
          {row.next ? <span className="text-good"> → {row.next}</span> : null}
        </p>
        {row.requirement ? (
          <p className="mt-0.5 flex items-center gap-1 text-[15px] text-info">
            <Icon name="lock" scale={1} />
            {row.requirement}
          </p>
        ) : null}
      </div>
      {action ? (
        <BuyButton
          size="sm"
          label="Buy"
          cost={row.cost}
          affordable={row.affordable}
          onBuy={() => act(action)}
          className="shrink-0"
        />
      ) : (
        <Chip tone="good" icon={<Icon name="check" scale={1} />}>
          {row.kind === "coach" ? "Owned" : "Maxed"}
        </Chip>
      )}
    </li>
  );
}

function SectionHeading({ icon, children }: { icon: IconName; children: string }) {
  return (
    <h2 className="mb-2 flex items-center gap-2 text-[20px]">
      <Icon name={icon} scale={2} />
      <span className="ig-heading">{children}</span>
    </h2>
  );
}

/** Insight upgrades and coaches as item cards. Everything here resets on Promotion. */
export function UpgradesTab({ state, act }: UpgradesTabProps) {
  const rows = upgradeRows(state);
  const upgrades = rows.filter((r) => r.kind === "upgrade");
  const coaches = rows.filter((r) => r.kind === "coach");
  return (
    <div className="flex flex-col gap-4 pb-1">
      <section aria-label="Insight upgrades">
        <SectionHeading icon="star">Insight upgrades</SectionHeading>
        <ul className="flex flex-col gap-3">
          {upgrades.map((row) => (
            <Row key={row.key} row={row} act={act} />
          ))}
        </ul>
      </section>
      <section aria-label="Coaches">
        <SectionHeading icon="whistle">Coaches</SectionHeading>
        <p className="mb-2 text-[15px] text-muted">A coach hires students of one lesson for you whenever you can afford them.</p>
        <ul className="flex flex-col gap-3">
          {coaches.map((row) => (
            <Row key={row.key} row={row} act={act} />
          ))}
        </ul>
      </section>
    </div>
  );
}
