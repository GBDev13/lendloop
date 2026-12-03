import {
  Car,
  CookingPot,
  Drill,
  Hammer,
  Package,
  SprayCan,
  Sprout,
  Tent,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import type { Category } from "@convex/lib/constants";

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  power_tools: Drill,
  hand_tools: Hammer,
  garden: Sprout,
  kitchen: CookingPot,
  camping: Tent,
  cleaning: SprayCan,
  automotive: Car,
  other: Package,
};

const CATEGORY_HUES: Record<Category, number> = {
  power_tools: 50,
  hand_tools: 255,
  garden: 145,
  kitchen: 20,
  camping: 190,
  cleaning: 225,
  automotive: 310,
  other: 95,
};

function hue(value: number): CSSProperties {
  return { "--hue": value } as CSSProperties;
}

// Use with the `hue` class from globals.css.
export function categoryHue(category: Category): CSSProperties {
  return hue(CATEGORY_HUES[category]);
}

// A stable hue per name, so the same person keeps the same avatar color.
export function nameHue(name: string): CSSProperties {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hue(hash);
}
