import { LTR, RTL, setArabicFont, type Direction } from "./font";
import { INK, type Ink } from "./palette";
import { ARABIC, FRAME_SIZES, type Settings } from "./settings";
import { setHand } from "./shapes";

export type BoardTools = {
  width: number;
  height: number;
  direction: Direction;
  /** The two pens of the settings, ready to spread into `write` and the shapes. */
  pen: { color: Ink; width: number };
  accent: { color: Ink; width: number };
  writeSpeed: number;
  sketchSpeed: number;
};

/** Applies the settings to the engine and hands back what a board script needs. Call it before the script builds any stroke. */
export const applySettings = (settings: Settings): BoardTools => {
  setArabicFont(settings.arabicFont);
  setHand({ seed: settings.pen.seed, wobble: settings.pen.wobble });
  const { w, h } = FRAME_SIZES[settings.frame.shape];
  return {
    width: w,
    height: h,
    direction: settings.language === ARABIC ? RTL : LTR,
    pen: { color: INK[settings.pen.color], width: settings.pen.width },
    accent: { color: INK[settings.pen.accent], width: settings.pen.width },
    writeSpeed: settings.pen.writeSpeed,
    sketchSpeed: settings.pen.sketchSpeed,
  };
};
