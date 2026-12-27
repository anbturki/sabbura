import { BOARD_SCRIPT } from "./board";
import { BLUEPRINT, CHALK, DARK, FILLS, NEON, PAPER, type ThemeName } from "./fx/theme";
import { planThemed, type ThemedPlan } from "./fx/themed-plan";
import { THEMES } from "./fx/themes";

export const FPS = 30;

const planOf = (name: ThemeName) => planThemed(BOARD_SCRIPT, THEMES[name], FPS);

export const PLANS: Record<ThemeName, ThemedPlan> = {
  [DARK]: planOf(DARK),
  [CHALK]: planOf(CHALK),
  [PAPER]: planOf(PAPER),
  [BLUEPRINT]: planOf(BLUEPRINT),
  [NEON]: planOf(NEON),
  [FILLS]: planOf(FILLS),
};
