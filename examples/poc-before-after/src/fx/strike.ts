import { line, type Pen, type Stroke } from "sabbura";
import { textBounds, type Rect, type TextPlacement } from "./bounds";

const OVERHANG = 14;
const TILT = 6;

/** A single line through already-written text at mid cap height, slightly rising like a quick hand strike. */
export const strikeText = (text: string, at: TextPlacement, pen: Pen): Stroke[] => {
  const b = textBounds(text, at);
  const y = b.y + b.h * 0.55;
  return line([b.x - OVERHANG, y + TILT / 2], [b.x + b.w + OVERHANG, y - TILT / 2], pen);
};

/** An X from corner to corner of a rectangle, inset so it does not touch the outline. */
export const crossOutRect = (rect: Rect, pen: Pen, inset = 16): Stroke[] => {
  const left = rect.x + inset;
  const right = rect.x + rect.w - inset;
  const top = rect.y + inset;
  const bottom = rect.y + rect.h - inset;
  return [...line([left, top], [right, bottom], pen), ...line([right, top], [left, bottom], pen)];
};
