import type { Plan } from "sabbura";

export type TimedStroke = Plan["strokes"][number];
export type TimedTravel = Plan["travels"][number];

export const FX_STEP_KINDS = ["count", "draw-lift"] as const;
export type FxStepKind = (typeof FX_STEP_KINDS)[number];

/** How a transient stroke comes in: written by the pen, or faded in whole. */
export const REVEALS = ["draw", "fade"] as const;
export type Reveal = (typeof REVEALS)[number];

/** A stroke that can leave the board again: `out` is the frame it starts fading away. */
export type TransientStroke = TimedStroke & { reveal: Reveal; out?: number };

export type FxPlan = Plan & { transient: TransientStroke[] };

export const OUT_FRAMES = 5;
