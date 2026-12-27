import type { Plan, Stroke } from "sabbura";

export const STROKE_FX_KINDS = ["march", "breathe", "spin", "blink", "marker"] as const;
export type StrokeFxKind = (typeof STROKE_FX_KINDS)[number];
export const [MARCH, BREATHE, SPIN, BLINK, MARKER] = STROKE_FX_KINDS;

/** What turns a living effect on: a named signal (0..1 per frame) or a window between two marks. */
export type Drive = { signal: string } | { from: string; until?: string };

export type StrokeFx =
  | { kind: typeof MARCH; dash: number; gap: number; speed: number }
  | { kind: typeof BREATHE; drive: Drive; period: number }
  | { kind: typeof SPIN; cx: number; cy: number; turnsPerSecond: number; drive?: Drive }
  | { kind: typeof BLINK; period: number }
  | { kind: typeof MARKER; opacity: number };

/** Fade a stroke out a number of seconds after it is drawn, or when a mark is reached. */
export type Fade = { after: number } | { at: string };

/** A Stroke with optional motion and lifetime. Every Stroke is a valid FxStroke. */
export type FxStroke = Stroke & { fx?: StrokeFx; fade?: Fade };

export type TimedStroke = Plan["strokes"][number];
export type TimedFxStroke = TimedStroke & { fx?: StrokeFx; fadeAt?: number };

export type Rect = { x: number; y: number; w: number; h: number };
export type Marks = Record<string, number>;
export type Signals = Record<string, (frame: number) => number>;

export const markFrame = (marks: Marks, name: string): number => {
  const frame = marks[name];
  if (frame === undefined) throw new Error(`Unknown mark "${name}"`);
  return frame;
};

export type FxContext = { frame: number; fps: number; marks: Marks; signals: Signals };
