import { getLength, getSubpaths } from "@remotion/paths";
import type { Ink } from "./palette";

export { INK, INK_NAMES, type Ink, type InkName } from "./palette";

/** Motion a stroke keeps after it is drawn: `march` flows its dashes toward its end, `glow` pulses between two marks. */
export const STROKE_MOTION_KINDS = ["march", "glow"] as const;
export type StrokeMotionKind = (typeof STROKE_MOTION_KINDS)[number];
export const [MARCH, GLOW] = STROKE_MOTION_KINDS;

export type StrokeMotion =
  | { kind: typeof MARCH; dash: number; gap: number; speed: number }
  | { kind: typeof GLOW; from: string; until?: string; period: number };

export type Stroke = {
  d: string;
  length: number;
  color: Ink;
  width: number;
  /** A filled shape this stroke uncovers instead of inking itself: the stroke is a brush of `width` over it. */
  fill?: string;
  motion?: StrokeMotion;
  /** Set by `write()`: part of a label, so a layout check can tell words from drawings. */
  text?: boolean;
};

export type Pen = { color: Ink; width: number };

/** One stroke per subpath: Chrome restarts a dash at every subpath, so a multi-subpath stroke would not draw in order. */
export const toStrokes = (d: string, pen: Pen): Stroke[] =>
  getSubpaths(d)
    .map((sub) => ({ d: sub, length: getLength(sub), ...pen }))
    .filter((stroke) => stroke.length > 0.5);
