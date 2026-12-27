import { pause, plan, type Plan, type Step, type Stroke } from "sabbura";
import { fillShape, isFill, type FillStep } from "./fill";
import type { Role } from "./roles";
import type { Theme } from "./theme";

export type FxStep = Step | FillStep;

export type TimedFill = {
  role: Role;
  start: number;
  end: number;
  solid: string | null;
  strokes: (Stroke & { start: number; end: number })[];
};

export type ThemedPlan = Plan & { fills: TimedFill[] };

const timeStrokes = (strokes: Stroke[], start: number, end: number) => {
  const total = strokes.reduce((sum, s) => sum + s.length, 0) || 1;
  let at = start;
  return strokes.map((stroke) => {
    const span = ((end - start) * stroke.length) / total;
    const timed = { ...stroke, start: at, end: at + span };
    at += span;
    return timed;
  });
};

/**
 * Runs the engine's `plan` with every fill swapped for a pause of the same length, then times the fills
 * on top. The engine's timing rules stay the single source of truth.
 */
export const planThemed = (steps: FxStep[], theme: Theme, fps: number): ThemedPlan => {
  const look = theme.fill;
  const kept = look ? steps : steps.filter((step) => !isFill(step));
  const engineSteps = kept.map((step) => (isFill(step) ? pause((step.gap ?? 0) + step.seconds) : step));
  const base = plan(engineSteps, fps);
  if (!look) return { ...base, fills: [] };

  const fills = kept.flatMap((step, i): TimedFill[] => {
    if (!isFill(step)) return [];
    const start = plan(engineSteps.slice(0, i), fps).endFrame + (step.gap ?? 0) * fps;
    const end = start + step.seconds * fps;
    const shape = fillShape(step, look);
    return [{ role: step.role, start, end, solid: shape.solid, strokes: timeStrokes(shape.strokes, start, end) }];
  });
  return { ...base, fills };
};
