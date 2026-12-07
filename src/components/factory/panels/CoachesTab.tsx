"use client";

// The Coaches tab (SPEC §13.3/§13.4): locked until league 3 (names the boss); then one row per
// board (hire with the price, or the coach with his bench switch), Coach Training, and from
// league 5 the foreman with his switch and what he bought last.
import {
  WORKSHOP_NAME,
  coachRows,
  foremanView,
  upgradeEffect,
  upgradeRows,
  type FactoryState,
  type UpgradeId,
} from "@/lib/factory";
import { Icon } from "@/components/art";
import { BoardCoach } from "@/components/factory/art";
import { Switch } from "@/components/ui/Switch";
import type { ForemanBuy } from "../root";
import { formatPrice } from "../view";
import { UpgradeCard } from "./UpgradesTab";

export interface CoachesTabProps {
  state: FactoryState;
  /** The foreman's last purchase (from the screen's event counters). */
  foremanBuy: ForemanBuy | null;
  onHire: (board: number) => void;
  onBench: (board: number, benched: boolean) => void;
  onForeman: (on: boolean) => void;
  onBuyUpgrade: (id: UpgradeId) => void;
}

function Locked({ title, text, reason }: { title: string; text: string; reason: string }) {
  return (
    <div className="ig-card flex items-center gap-3 p-2" data-testid="locked">
      <span className="ig-tile h-12 w-12">
        <Icon name="lock" scale={2} />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[17px] leading-tight font-bold text-text">{title}</span>
        <span className="text-[15px] leading-tight text-muted">{text}</span>
        <span className="text-[15px] leading-tight font-bold text-bad">{reason}</span>
      </div>
    </div>
  );
}

export function CoachesTab({ state, foremanBuy, onHire, onBench, onForeman, onBuyUpgrade }: CoachesTabProps) {
  const coaches = coachRows(state);
  const foreman = foremanView(state);
  const training = upgradeRows(state).find((r) => r.id === "coachTraining");

  return (
    <div className="flex flex-col gap-2">
      <h2 className="ig-heading text-[20px] leading-none">Coaches</h2>
      {!coaches.unlocked ? (
        <Locked title="Coaches" text="A coach plays a board for you, all day long." reason={coaches.lockText ?? ""} />
      ) : (
        <>
          <p className="text-[15px] leading-tight text-muted">
            A coach attacks by himself whenever the pieces are there. Bench him to save pieces for a boss.
          </p>
          <ul className="flex flex-col gap-1.5" aria-label="Coaches per board">
            {coaches.rows.map((r) => (
              <li key={r.index} className="ig-card flex min-h-12 items-center gap-2 px-2 py-1" data-board={r.index}>
                <span className="w-[62px] shrink-0 text-[15px] font-bold text-text">Board {r.index + 1}</span>
                {r.coach ? (
                  <>
                    <BoardCoach benched={r.benched} scale={1} seated={false} label={r.benched ? "Coach, benched" : "Coach"} />
                    <Switch
                      className="ml-auto text-[15px]!"
                      label={r.benched ? "Benched" : "At work"}
                      checked={!r.benched}
                      onChange={(on) => onBench(r.index, !on)}
                    />
                  </>
                ) : (
                  <button
                    type="button"
                    className="ig-btn ig-btn-sm ig-btn-brass ml-auto"
                    disabled={!r.canHire}
                    aria-label={`Hire a coach for board ${r.index + 1} for ${formatPrice(coaches.cost)} gold`}
                    title={r.canHire ? `Hire a coach for board ${r.index + 1}` : `Not enough gold: a coach costs ${formatPrice(coaches.cost)}`}
                    onClick={() => onHire(r.index)}
                  >
                    Hire
                    <span className="flex items-center gap-0.5">
                      <Icon name="coin" scale={1} />
                      {formatPrice(coaches.cost)}
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
          {training ? (
            <ul aria-label="Coach Training">
              <UpgradeCard row={training} effect={upgradeEffect(state, "coachTraining")} onBuy={onBuyUpgrade} />
            </ul>
          ) : null}
        </>
      )}

      <h2 className="ig-heading mt-1 text-[20px] leading-none">Foreman</h2>
      {!foreman.unlocked ? (
        <Locked title="Foreman" text="Buys the workshop you need most, by himself." reason={foreman.lockText ?? ""} />
      ) : (
        <div className="ig-card flex flex-col gap-1.5 p-2" data-testid="foreman">
          <div className="flex items-center gap-2">
            <BoardCoach kind="foreman" scale={1} seated={false} label="Foreman" />
            <Switch label={foreman.on ? "Foreman at work" : "Foreman off"} checked={foreman.on} onChange={onForeman} />
          </div>
          <p className="text-[15px] leading-tight text-muted">
            Buys the {WORKSHOP_NAME[foreman.target]} (next: {formatPrice(foreman.targetCost)} gold) while it costs at most{" "}
            {Math.round(foreman.share * 100)} % of your gold.
          </p>
          {foreman.on && foremanBuy ? (
            <p className="text-[15px] leading-tight text-good" data-testid="foreman-bought">
              Just bought {foremanBuy.count} {WORKSHOP_NAME[foremanBuy.piece]}
              {foremanBuy.count === 1 ? "" : "s"}.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
