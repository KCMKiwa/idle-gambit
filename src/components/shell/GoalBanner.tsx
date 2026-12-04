import { memo } from "react";
import { Icon, PieceSprite } from "@/components/art";
import { TUTORIAL_ANCHOR } from "@/components/intro/anchors";
import { Button } from "@/components/ui/Button";

export interface GoalBannerProps {
  text: string;
  extra: string | null;
  /** The academy's mission in one line (`Goal.mission`), null once it is complete. */
  mission?: string | null;
  /** The `Road to 1000` button; omitted: no button. */
  onOpenRoad?: () => void;
}

/** The quest scroll above the centre stage: what to do next, the mission line and the Road button. */
export const GoalBanner = memo(function GoalBanner({ text, extra, mission = null, onOpenRoad }: GoalBannerProps) {
  return (
    <section aria-label="Next goal" className="ig-scroll flex shrink-0 items-center gap-3 py-2 pr-2 pl-4">
      <span className="flex shrink-0 items-center gap-1.5">
        <Icon name="star" scale={2} />
        <span className="text-[15px] font-bold tracking-wider whitespace-nowrap text-wood-dark uppercase">Next goal</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="min-w-0 text-[17px] leading-snug font-semibold text-ink">{text}</span>
          {extra ? <span className="min-w-0 text-[15px] leading-snug font-semibold text-wood-dark">{extra}</span> : null}
        </span>
        {mission ? (
          <span className="flex min-w-0 items-center gap-1.5 text-[15px] leading-snug text-wood-dark" data-testid="goal-mission">
            <PieceSprite type="k" color="b" scale={1} className="shrink-0" />
            <span className="min-w-0">
              <span className="font-bold">Mission:</span> {mission}
            </span>
          </span>
        ) : null}
      </span>
      {onOpenRoad ? (
        <Button
          size="sm"
          variant="wood"
          className="shrink-0"
          data-tutorial={TUTORIAL_ANCHOR.road}
          title="Road to 1000 (R)"
          onClick={onOpenRoad}
        >
          <Icon name="flame" scale={2} />
          Road to 1000
        </Button>
      ) : null}
    </section>
  );
});
