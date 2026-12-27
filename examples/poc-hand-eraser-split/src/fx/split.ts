import { line, type Pen, type Step, type Stroke } from "sabbura";
import type { EraseStep } from "./erase";
import { PARALLEL } from "./kinds";

/** What one pen can do on its own timeline. Lanes cannot nest. */
export type LaneStep = Step | EraseStep;
export type ParallelStep = { kind: typeof PARALLEL; lanes: LaneStep[][] };

/**
 * Runs each lane on its own pen from the same start frame; the script resumes when the longest lane ends.
 * Lane 0 is the pen the rest of the script uses, so its hand carries on without a jump.
 */
export const parallel = (...lanes: LaneStep[][]): ParallelStep => ({ kind: PARALLEL, lanes });

export const split = (left: LaneStep[], right: LaneStep[]): ParallelStep => parallel(left, right);

export const SPLIT_X = 960;

/** The divider between the two halves, drawn top to bottom. */
export const divider = (top: number, bottom: number, pen: Pen, x = SPLIT_X): Stroke[] => line([x, top], [x + 2, bottom], pen);
