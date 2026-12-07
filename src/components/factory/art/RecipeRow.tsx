import { memo, type CSSProperties } from "react";
import { FACTORY_PIECE_IDS, FACTORY_PIECE_TYPE, PieceSprite, type FactoryPieceId } from "@/components/art";
import type { RecipeCounts } from "./MiniBoard";

const NAMES: Readonly<Record<FactoryPieceId, [string, string]>> = {
  pawn: ["pawn", "pawns"],
  knight: ["knight", "knights"],
  bishop: ["bishop", "bishops"],
  rook: ["rook", "rooks"],
  queen: ["queen", "queens"],
};

/** "3 pawns, 1 knight" for screen readers and tooltips. */
export function recipeText(recipe: RecipeCounts): string {
  return FACTORY_PIECE_IDS.filter((id) => (recipe[id] ?? 0) > 0)
    .map((id) => {
      const n = Math.floor(recipe[id] ?? 0);
      return `${n.toLocaleString("en-US")} ${NAMES[id][n === 1 ? 0 : 1]}`;
    })
    .join(", ");
}

export interface RecipeRowProps {
  /** Pieces needed; kinds with 0 are left out. Drawn pawn first, queen last. */
  recipe: RecipeCounts;
  /** Kinds the stock cannot pay for: red count and a red frame. */
  missing?: readonly FactoryPieceId[];
  /** CSS px per sprite pixel of the 16×16 pieces. Default 1 (16 px); 2 for a large card. */
  scale?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * A recipe as a row of piece sprites with their counts (`2×` pawn, `1×` knight …). A missing
 * kind is marked red (count and frame) and named in the accessible text.
 */
export const RecipeRow = memo(function RecipeRow({ recipe, missing = [], scale = 1, className = "", style }: RecipeRowProps) {
  const kinds = FACTORY_PIECE_IDS.filter((id) => (recipe[id] ?? 0) > 0);
  const missingText = kinds.filter((id) => missing.includes(id)).map((id) => NAMES[id][1]);
  const text = recipeText(recipe) + (missingText.length > 0 ? `; missing ${missingText.join(", ")}` : "");
  return (
    <span className={`ig-fa-recipe ${className}`} style={style} role="img" aria-label={text} data-testid="recipe-row">
      {kinds.map((id) => {
        const short = missing.includes(id);
        return (
          <span key={id} className={`ig-fa-recipe-item ${short ? "ig-fa-recipe-missing" : ""}`} data-piece={id} data-missing={short || undefined}>
            <span className="ig-fa-recipe-count">{Math.floor(recipe[id] ?? 0).toLocaleString("en-US")}×</span>
            <PieceSprite type={FACTORY_PIECE_TYPE[id]} color="w" scale={scale} />
          </span>
        );
      })}
    </span>
  );
});
