import { plan, type Step } from "sabbura";
import { planCount, type CountStep } from "./counter";
import { planLift, type LiftStep } from "./lift";
import { FX_STEP_KINDS, type FxPlan } from "./types";

const [COUNT, DRAW_LIFT] = FX_STEP_KINDS;

export type FxStep = Step | CountStep | LiftStep;

const fxStepPlan = (step: CountStep | LiftStep, startFrame: number, fps: number): FxPlan => {
  switch (step.kind) {
    case COUNT:
      return planCount(step, startFrame, fps);
    case DRAW_LIFT:
      return planLift(step, startFrame, fps);
  }
};

/**
 * The engine's `plan` plus fx step kinds. Engine steps are planned by the engine itself, one at a time, and shifted
 * to the running frame, so their timing stays exactly the engine's.
 */
export const fxPlan = (steps: FxStep[], fps: number): FxPlan => {
  const out: FxPlan = { strokes: [], travels: [], transient: [], endFrame: 0 };
  for (const step of steps) {
    if (step.kind === COUNT || step.kind === DRAW_LIFT) {
      const counted = fxStepPlan(step, out.endFrame, fps);
      out.strokes.push(...counted.strokes);
      out.travels.push(...counted.travels);
      out.transient.push(...counted.transient);
      out.endFrame = counted.endFrame;
      continue;
    }
    const shift = out.endFrame;
    const planned = plan([step], fps);
    out.strokes.push(...planned.strokes.map((s) => ({ ...s, start: s.start + shift, end: s.end + shift })));
    out.travels.push(...planned.travels.map((t) => ({ ...t, start: t.start + shift, end: t.end + shift })));
    out.endFrame = shift + planned.endFrame;
  }
  return out;
};
