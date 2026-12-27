import { plan, type Plan, type Step } from "sabbura";
import { timeErase, type TimedErase } from "./erase";
import { ERASE, PARALLEL } from "./kinds";
import type { LaneStep, ParallelStep } from "./split";
import type { TimedStroke } from "./timing";

export type FxStep = LaneStep | ParallelStep;
export type LaneStroke = TimedStroke & { lane: number };
/** Still a valid engine Plan, so the stock Board can render it (without the eraser or hands). */
export type FxPlan = Omit<Plan, "strokes"> & { strokes: LaneStroke[]; erases: TimedErase[]; lanes: number };

type LaneResult = { strokes: LaneStroke[]; travels: Plan["travels"]; erases: TimedErase[]; endFrame: number };

const isEngineStep = (step: LaneStep): step is Step => step.kind !== ERASE;

/** Engine steps go through the engine's own planner in runs, then shift to where the run starts. */
const planLane = (steps: LaneStep[], fps: number, lane: number, startFrame: number): LaneResult => {
  const out: LaneResult = { strokes: [], travels: [], erases: [], endFrame: startFrame };
  let run: Step[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const shift = out.endFrame;
    const timed = plan(run, fps);
    out.strokes.push(...timed.strokes.map((s) => ({ ...s, start: s.start + shift, end: s.end + shift, lane })));
    out.travels.push(...timed.travels.map((t) => ({ ...t, start: t.start + shift, end: t.end + shift })));
    out.endFrame = shift + timed.endFrame;
    run = [];
  };
  for (const step of steps) {
    if (isEngineStep(step)) {
      run.push(step);
      continue;
    }
    flush();
    const sweep = timeErase(step, out.endFrame, fps);
    out.erases.push(sweep);
    out.endFrame = Math.ceil(sweep.end);
  }
  flush();
  return out;
};

const MAIN_LANE = 0;

export const planFx = (steps: FxStep[], fps: number): FxPlan => {
  const out: FxPlan = { strokes: [], travels: [], erases: [], endFrame: 0, lanes: 1 };
  const absorb = (part: LaneResult) => {
    out.strokes.push(...part.strokes);
    out.travels.push(...part.travels);
    out.erases.push(...part.erases);
  };
  let run: LaneStep[] = [];
  const flush = () => {
    const part = planLane(run, fps, MAIN_LANE, out.endFrame);
    absorb(part);
    out.endFrame = part.endFrame;
    run = [];
  };
  for (const step of steps) {
    if (step.kind !== PARALLEL) {
      run.push(step);
      continue;
    }
    flush();
    const parts = step.lanes.map((lane, i) => planLane(lane, fps, i, out.endFrame));
    parts.forEach(absorb);
    out.lanes = Math.max(out.lanes, parts.length);
    out.endFrame = Math.max(out.endFrame, ...parts.map((p) => p.endFrame));
  }
  flush();
  out.strokes.sort((a, b) => a.start - b.start);
  out.erases.sort((a, b) => a.start - b.start);
  return out;
};
