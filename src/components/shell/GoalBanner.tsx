import { memo } from "react";
import { Icon } from "@/components/art";

export interface GoalBannerProps {
  text: string;
  extra: string | null;
}

/** The quest scroll above the training panel: always says what to do next. */
export const GoalBanner = memo(function GoalBanner({ text, extra }: GoalBannerProps) {
  return (
    <section aria-label="Next goal" className="ig-scroll flex shrink-0 items-center gap-3 py-2 pr-4 pl-4">
      <span className="flex shrink-0 items-center gap-1.5">
        <Icon name="star" scale={2} />
        <span className="text-[15px] font-bold tracking-wider whitespace-nowrap text-wood-dark uppercase">Next goal</span>
      </span>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="min-w-0 text-[17px] leading-snug font-semibold text-ink">{text}</span>
        {extra ? <span className="min-w-0 text-[15px] leading-snug font-semibold text-wood-dark">{extra}</span> : null}
      </span>
    </section>
  );
});
