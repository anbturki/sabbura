import type { Stroke } from "sabbura";
import { FX_STEP_KINDS, type FxPlan, type TimedStroke } from "./types";

const [, DRAW_LIFT] = FX_STEP_KINDS;

/** The engine's `draw`, with the pause between strokes as a parameter instead of its fixed 0.05 s. */
export type LiftStep = { kind: typeof DRAW_LIFT; strokes: Stroke[]; speed: number; lift: number; gap: number };

export const drawLift = (strokes: Stroke[], speed: number, lift = 0.02, gap = 0.12): LiftStep => ({ kind: DRAW_LIFT, strokes, speed, lift, gap });

export const planLift = ({ strokes, speed, lift, gap }: LiftStep, startFrame: number, fps: number): FxPlan => {
  let clock = startFrame / fps + gap;
  const timed: TimedStroke[] = strokes.map((stroke) => {
    const seconds = stroke.length / speed;
    const placed = { ...stroke, start: clock * fps, end: (clock + seconds) * fps };
    clock += seconds + lift;
    return placed;
  });
  return { strokes: timed, travels: [], transient: [], endFrame: Math.ceil(clock * fps) };
};
