import { arrow, type Point } from "./shapes";
import { GLOW, MARCH, type Pen, type Stroke } from "./stroke";

export const MARCH_DEFAULT = { dash: 16, gap: 13, speed: 34 } as const;
const ARROW_HEAD_STROKES = 2;
const GLOW_PERIOD = 1.6;

/** Dashed strokes whose dashes keep flowing toward each stroke's end after it is drawn. */
export const march = (strokes: Stroke[], options: Partial<typeof MARCH_DEFAULT> = {}): Stroke[] =>
  strokes.map((stroke) => ({ ...stroke, motion: { kind: MARCH, ...MARCH_DEFAULT, ...options } }));

/** An arrow whose body is a flowing dashed line; the head stays solid. */
export const marchingArrow = (points: [Point, Point, ...Point[]], pen: Pen, headSize = 22, options: Partial<typeof MARCH_DEFAULT> = {}): Stroke[] => {
  const strokes = arrow(points, pen, headSize);
  const bodyEnd = strokes.length - ARROW_HEAD_STROKES;
  return [...march(strokes.slice(0, bodyEnd), options), ...strokes.slice(bodyEnd)];
};

/** Strokes that glow and swell softly from mark `from` until mark `until` (named with `mark()`). */
export const glow = (strokes: Stroke[], from: string, until?: string, period = GLOW_PERIOD): Stroke[] =>
  strokes.map((stroke) => ({ ...stroke, motion: { kind: GLOW, from, until, period } }));
