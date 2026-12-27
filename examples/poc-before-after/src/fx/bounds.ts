import { CENTER, LEFT, RIGHT, SHADOWS_INTO_LIGHT, textWidth, type Align, type FontName } from "sabbura";

export type Rect = { x: number; y: number; w: number; h: number };

export type TextPlacement = { x: number; baseline: number; size: number; align?: Align; font?: FontName };

export const leftEdge = (x: number, width: number, align: Align) => {
  switch (align) {
    case LEFT:
      return x;
    case CENTER:
      return x - width / 2;
    case RIGHT:
      return x - width;
  }
};

/** The box a `write()` call occupies, from cap height to baseline (descenders hang below it). */
export const textBounds = (text: string, at: TextPlacement): Rect => {
  const { x, baseline, size, align = LEFT, font = SHADOWS_INTO_LIGHT } = at;
  const w = textWidth(text, size, font);
  return { x: leftEdge(x, w, align), y: baseline - size, w, h: size };
};
