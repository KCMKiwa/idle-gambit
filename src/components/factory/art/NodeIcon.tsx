import { memo, type CSSProperties } from "react";
import { NODE_ICON_PALETTE, NODE_ICONS, Sprite, type NodeIconKey } from "@/components/art";

export interface NodeIconProps {
  /** A node icon key of SPEC §14.6 (an unknown key draws the star). */
  icon: NodeIconKey;
  /** CSS pixels per sprite pixel (the icons are 16×16). Default 2 = 32 px. */
  scale?: number;
  /** Colour of a 1 px rim around the icon. */
  halo?: string;
  /** Accessible name; decoration without it. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** One 16×16 icon of the Opening Tree. */
export const NodeIcon = memo(function NodeIcon({ icon, scale = 2, ...rest }: NodeIconProps) {
  const data = NODE_ICONS[icon] ?? NODE_ICONS.star;
  return <Sprite sprite={data} palette={NODE_ICON_PALETTE} scale={scale} {...rest} />;
});
