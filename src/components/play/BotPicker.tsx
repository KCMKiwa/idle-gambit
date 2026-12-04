"use client";

// The sparring bot cards (SPEC §12.7 "Play") and the colour choice that follows a pick.
import { CHARACTERS, Character, Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import type { Color } from "@/lib/chess";
import type { BotId } from "@/lib/curriculumIds";
import { formatNumber, gameReward, type BotRow, type GameState } from "@/lib/game";
import { botCharacter, botName, formatClock, strengthLine } from "./view";

export type ColourChoice = Color | "random";

export interface BotPickerProps {
  state: GameState;
  rows: readonly BotRow[];
  now: number;
  disabled: boolean;
  onPick: (bot: BotId) => void;
}

export function BotPicker({ state, rows, now, disabled, onPick }: BotPickerProps) {
  return (
    <div className="flex flex-col gap-3" data-testid="bot-picker">
      <div className="flex flex-col gap-1">
        <h2 className="ig-heading text-[24px] leading-tight">Sparring</h2>
        <p className="text-[15px] text-muted">Play a full game against a bot. Hints and take-backs are allowed here.</p>
      </div>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row, i) => {
          const name = botName(row.bot);
          const character = botCharacter(row.bot);
          const reward = row.available ? gameReward(state, { bot: row.bot, mode: "sparring", result: "win", now }).amount : 0;
          return (
            <li key={row.bot}>
              <button
                type="button"
                className={`ig-card flex h-full w-full items-start gap-3 p-3 text-left ${row.available ? "cursor-pointer hover:outline-3 hover:outline-brass" : "cursor-not-allowed opacity-60"}`}
                disabled={!row.available || disabled}
                aria-label={`${name}, ${strengthLine(row.elo)}${row.available ? "" : `, locked: ${row.requirement ?? ""}`}`}
                data-testid={`bot-card-${row.bot}`}
                data-locked={row.available ? undefined : ""}
                onClick={() => onPick(row.bot)}
              >
                <span className={`shrink-0 ${row.available ? "" : "ig-grey"}`} aria-hidden="true">
                  <Character character={character} scale={2} blinkDelay={-i * 0.7} flip={CHARACTERS[character].piece === "n"} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[17px] leading-tight font-semibold text-text">{name}</span>
                  <span className="text-[15px] leading-snug text-muted">{strengthLine(row.elo)}</span>
                  {row.available ? (
                    <>
                      <span className="text-[15px] text-text tabular-nums" data-testid="bot-wins">
                        Wins: {formatNumber(row.wins)}
                      </span>
                      {row.rewardCooldownMs > 0 ? (
                        <span className="text-[15px] text-muted tabular-nums" data-testid="bot-reward">
                          Full reward again in {formatClock(row.rewardCooldownMs)}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[15px] text-brass tabular-nums" data-testid="bot-reward">
                          <Icon name="insight" scale={2} />
                          Win: +{formatNumber(reward)}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="flex items-start gap-1.5 text-[15px] leading-snug text-muted" data-testid="bot-requirement">
                      <Icon name="lock" scale={2} className="mt-0.5 shrink-0" />
                      <span>{row.requirement}</span>
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface ColourPickProps {
  bot: BotId;
  elo: number;
  disabled: boolean;
  onChoose: (choice: ColourChoice) => void;
  onBack: () => void;
}

const CHOICES: readonly { choice: ColourChoice; label: string }[] = [
  { choice: "w", label: "White" },
  { choice: "b", label: "Black" },
  { choice: "random", label: "Random" },
];

export function ColourPick({ bot, elo, disabled, onChoose, onBack }: ColourPickProps) {
  const character = botCharacter(bot);
  return (
    <div className="flex flex-col items-center gap-4 py-2" data-testid="colour-pick">
      <div className="flex items-end gap-4">
        <Character character={character} scale={3} flip={CHARACTERS[character].piece === "n"} />
        <div className="flex flex-col gap-1 pb-2">
          <span className="ig-heading text-[24px] leading-tight">{botName(bot)}</span>
          <span className="text-[15px] text-muted">{strengthLine(elo)}</span>
        </div>
      </div>
      <p className="text-[17px] font-semibold text-text">Choose your colour</p>
      <div className="flex flex-wrap justify-center gap-3">
        {CHOICES.map(({ choice, label }) => (
          <Button key={choice} size="lg" variant={choice === "random" ? "secondary" : "primary"} disabled={disabled} onClick={() => onChoose(choice)}>
            <span className="flex items-center gap-2">
              {choice === "random" ? (
                <span className="flex" aria-hidden="true">
                  <PieceSprite type="k" color="w" scale={2} />
                  <PieceSprite type="k" color="b" scale={2} />
                </span>
              ) : (
                <PieceSprite type="k" color={choice} scale={2} />
              )}
              {label}
            </span>
          </Button>
        ))}
      </div>
      <Button size="sm" variant="ghost" onClick={onBack} disabled={disabled}>
        Back to the opponents
      </Button>
    </div>
  );
}
