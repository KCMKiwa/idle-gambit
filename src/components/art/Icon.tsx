import { memo, type CSSProperties } from "react";
import { Sprite } from "./Sprite";
import { ICON_PALETTE, ICONS, type IconName } from "./icons";

export interface IconProps {
  name: IconName;
  /** CSS pixels per sprite pixel (icons are 12 × 12 sprite pixels). Default 2 = 24 px. */
  scale?: number;
  /** Colour of a 1 px rim around the icon. */
  halo?: string;
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** One icon of the set. Decoration unless `label` is given. */
export const Icon = memo(function Icon({ name, ...rest }: IconProps) {
  return <Sprite sprite={ICONS[name]} palette={ICON_PALETTE} {...rest} />;
});
