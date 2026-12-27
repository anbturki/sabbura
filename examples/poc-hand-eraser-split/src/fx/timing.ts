import { getPointAtLength } from "@remotion/paths";
import { Easing, interpolate } from "remotion";
import type { Plan, Point } from "sabbura";

export type TimedStroke = Plan["strokes"][number];
export type TimedTravel = Plan["travels"][number];

/** Must match the engine's Board easing, or the hand drifts off the ink tip mid-stroke. */
export const PEN_EASE = Easing.inOut(Easing.sin);

export const progressOf = (frame: number, start: number, end: number, easing = PEN_EASE) =>
  interpolate(frame, [start, Math.max(end, start + 0.01)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const pointOn = (d: string, length: number): Point => {
  const at = getPointAtLength(d, length);
  if (!at) throw new Error(`Empty path: ${d}`);
  return [at.x, at.y];
};
