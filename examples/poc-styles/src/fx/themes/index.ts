import { BLUEPRINT, CHALK, DARK, FILLS, NEON, PAPER, type Theme, type ThemeName } from "../theme";
import { blueprint } from "./blueprint";
import { chalk } from "./chalk";
import { dark } from "./dark";
import { fills } from "./fills";
import { neon } from "./neon";
import { paper } from "./paper";

export const THEMES: Record<ThemeName, Theme> = {
  [DARK]: dark,
  [CHALK]: chalk,
  [PAPER]: paper,
  [BLUEPRINT]: blueprint,
  [NEON]: neon,
  [FILLS]: fills,
};
