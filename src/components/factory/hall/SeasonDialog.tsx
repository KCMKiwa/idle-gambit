"use client";

// The confirm dialog of "Start season N" (SPEC §14.5): what stays, what starts over and the bonus
// of the next season, all from `seasonView`. Confirm dispatches `startSeason` through the root.
import { formatMultiplier, seasonView, type FactoryState } from "@/lib/factory";
import { Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export interface SeasonDialogProps {
  state: FactoryState;
  onConfirm: () => void;
  onClose: () => void;
}

export function SeasonDialog({ state, onConfirm, onClose }: SeasonDialogProps) {
  const view = seasonView(state);
  return (
    <Modal
      title={`Start season ${view.nextSeason}?`}
      size="md"
      tone="crown"
      onClose={onClose}
      icon={<Icon name="crown" scale={3} />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} autoFocus>
            Not yet
          </Button>
          <Button variant="crown" onClick={onConfirm} disabled={!view.canStart} data-testid="season-confirm">
            Start season {view.nextSeason}
          </Button>
        </>
      }
    >
      <p className="text-[17px] text-muted">
        The factory starts again from the park bench, faster: workshops and prize money{" "}
        <span className="font-bold text-crown">{formatMultiplier(view.nextMultiplier)}</span> all season.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <section className="ig-inset px-3 py-2" aria-label="You keep">
          <h3 className="text-[17px] font-bold text-good">You keep</h3>
          <ul className="mt-1 flex flex-col gap-1 text-[15px] leading-snug" data-testid="season-keeps">
            {view.keeps.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
        <section className="ig-inset px-3 py-2" aria-label="Starts over">
          <h3 className="text-[17px] font-bold text-bad">Starts over</h3>
          <ul className="mt-1 flex flex-col gap-1 text-[15px] leading-snug" data-testid="season-resets">
            {view.resets.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
