import type React from "react";
import type { FillLook } from "./fill";
import type { Palette, Role } from "./roles";

export const THEME_NAMES = ["dark", "chalk", "paper", "blueprint", "neon", "fills"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

/** Drawn under the ink. `id` is unique per board, so several boards can share one page. */
export type TextureProps = { id: string; width: number; height: number };
/** An SVG `<filter>` with this exact `id`, applied to the whole ink layer; use `filterUnits="userSpaceOnUse"` over the board so its noise does not shift as the ink grows. */
export type FilterProps = { id: string; width: number; height: number };

export type Theme = {
  name: ThemeName;
  label: string;
  background: { color: string; Texture?: React.FC<TextureProps> };
  ink: Palette;
  stroke: { widthScale: number; opacity: number; Filter?: React.FC<FilterProps> };
  nib: { color: string; radius: number; glow: boolean };
  packet: { radius: number; glow: number };
  /** `null` drops every fill step, so a theme without fills has no dead time. */
  fill: (FillLook & { opacity: number; palette: Partial<Palette> }) | null;
};

export const fillColor = (theme: Theme, role: Role): string => theme.fill?.palette[role] ?? theme.ink[role];
export const [DARK, CHALK, PAPER, BLUEPRINT, NEON, FILLS] = THEME_NAMES;
