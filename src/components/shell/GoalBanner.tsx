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

/**
 * The quest scroll above the centre stage: what to do next, one secondary line and the Road button.
 * The text holds two lines at most, so the stage below keeps its height: the goal, then the goal's
 * `extra` (Promotion is ready) or else the mission line (the mission is always in the top bar too).
 * A goal that needs both lines pushes the secondary line out of view (still read by screen readers).
 */
export const GoalBanner = memo(function GoalBanner({ text, extra, mission = null, onOpenRoad }: GoalBannerProps) {
  const secondary = extra ?? (mission ? `Mission: ${mission}` : null);
  return (
    <section
      aria-label="Next goal"
      className="ig-scroll flex shrink-0 items-center gap-3 py-2 pr-2 pl-4"
      title={secondary ? `${text}\n${secondary}` : text}
    >
      <span className="flex shrink-0 items-center gap-1.5">
        <Icon name="star" scale={2} />
        <span className="text-[15px] font-bold tracking-wider whitespace-nowrap text-wood-dark uppercase">Next goal</span>
      </span>
      <span className="flex h-11 min-w-0 flex-1 flex-col justify-center-safe overflow-hidden" data-testid="goal-lines">
        <span className="line-clamp-2 min-w-0 shrink-0 text-[17px] leading-[22px] font-semibold text-ink">{text}</span>
        {extra ? (
          <span className="min-w-0 shrink-0 truncate text-[15px] leading-[22px] font-semibold text-wood-dark" data-testid="goal-extra">
            {extra}
          </span>
        ) : mission ? (
          <span
            className="flex min-w-0 shrink-0 items-center gap-1.5 text-[15px] leading-[22px] text-wood-dark"
            data-testid="goal-mission"
          >
            <PieceSprite type="k" color="b" scale={1} className="shrink-0" />
            <span className="min-w-0 truncate">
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
