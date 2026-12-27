import type en from "@/data/board-en.json";

export type BoardStroke = Omit<(typeof en)[number], "fill"> & { fill?: string };

export const BOARD_LANGUAGES = ["en", "ar"] as const;
export type BoardLanguage = (typeof BOARD_LANGUAGES)[number];

/** The engine's pens, as the drawing data names them. */
export const PENS = [
  { name: "White", color: "#F2F2EE" },
  { name: "Yellow", color: "#F4EE7C" },
  { name: "Pink", color: "#F06FD9" },
  { name: "Green", color: "#93EE8C" },
  { name: "Blue", color: "#7F86F6" },
  { name: "Red", color: "#F2806E" },
] as const;
export type PenColor = (typeof PENS)[number]["color"];
