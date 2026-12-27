export const INK_NAMES = ["white", "yellow", "pink", "green", "blue", "red", "gray"] as const;
export type InkName = (typeof INK_NAMES)[number];
export const INK = {
  white: "#F2F2EE",
  yellow: "#F4EE7C",
  pink: "#F06FD9",
  green: "#93EE8C",
  blue: "#7F86F6",
  red: "#F2806E",
  gray: "#8C8C8C",
} as const satisfies Record<InkName, string>;
export type Ink = (typeof INK)[keyof typeof INK];

export const BOARD_COLOR_NAMES = ["black", "slate", "blueprint"] as const;
export type BoardColorName = (typeof BOARD_COLOR_NAMES)[number];
export const [BLACK_BOARD, SLATE_BOARD, BLUEPRINT_BOARD] = BOARD_COLOR_NAMES;

export const BOARD_COLORS: Record<BoardColorName, string> = {
  [BLACK_BOARD]: "#050505",
  [SLATE_BOARD]: "#1E2B25",
  [BLUEPRINT_BOARD]: "#164A8A",
};
