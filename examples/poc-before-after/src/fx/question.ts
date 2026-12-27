import { check, CENTER, write, type Pen, type Stroke } from "sabbura";
import { textBounds, type TextPlacement } from "./bounds";

export type Question = TextPlacement & { text: string };

export type Answer = {
  /** A tick just left of the question, so the eye jumps back to it. */
  mark: Stroke[];
  /** The answer line, centred under the question. */
  text: Stroke[];
};

const MARK_GAP = 34;

/** The opening question, written before anything else on the board. */
export const ask = (q: Question, pen: Pen): Stroke[] => write(q.text, { ...q, ...pen });

/** Closes the hook: ticks the question and writes the answer `drop` px below its baseline. */
export const answer = (q: Question, text: string, size: number, pen: Pen, markPen: Pen, drop = 80): Answer => {
  const b = textBounds(q.text, q);
  const markSize = b.h * 0.9;
  return {
    mark: check(b.x - MARK_GAP - markSize / 2, b.y + b.h / 2, markSize, markPen),
    text: write(text, { x: b.x + b.w / 2, baseline: q.baseline + drop, size, font: q.font, align: CENTER, ...pen }),
  };
};
