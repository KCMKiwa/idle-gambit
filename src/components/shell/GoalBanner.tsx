import { memo } from "react";

export interface GoalBannerProps {
  text: string;
  extra: string | null;
}

/** One line above the training panel that always says what to do next. */
export const GoalBanner = memo(function GoalBanner({ text, extra }: GoalBannerProps) {
  return (
    <section
      aria-label="Next goal"
      className="flex shrink-0 flex-wrap items-baseline gap-x-3 gap-y-1 rounded-[10px] border border-line bg-panel px-4 py-2"
    >
      <span className="text-xs font-semibold tracking-wider text-brass [font-variant-caps:all-small-caps]">
        Next goal
      </span>
      <span className="min-w-0 text-sm text-text">
        {text}
      </span>
      {extra ? <span className="min-w-0 text-sm text-brass">{extra}</span> : null}
    </section>
  );
});
