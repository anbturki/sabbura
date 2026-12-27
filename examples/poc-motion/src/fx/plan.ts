import { getLength } from "@remotion/paths";
import { STEP_KINDS, type Plan, type Step } from "sabbura";
import type { NoteSpec } from "./note";
import { markFrame, type FxStroke, type Marks, type Rect, type TimedFxStroke, type TimedStroke } from "./types";

const [DRAW, TRAVEL, PAUSE] = STEP_KINDS;

export const FX_STEP_KINDS = ["mark", "note", "dim"] as const;
export type FxStepKind = (typeof FX_STEP_KINDS)[number];
const [MARK, NOTE, DIM] = FX_STEP_KINDS;

/** Same as the engine's pen lift, so fx timing matches `plan()` stroke for stroke. */
const PEN_LIFT = 0.05;
export const NOTE_POP = 0.5;

export type FxStep =
  | Step
  | { kind: typeof MARK; name: string }
  | { kind: typeof NOTE; note: NoteSpec; strokes: FxStroke[]; speed: number; gap: number }
  | { kind: typeof DIM; focus: Rect | null; gap: number };

export const mark = (name: string): FxStep => ({ kind: MARK, name });
export const noteStep = (note: NoteSpec, strokes: FxStroke[], speed: number, gap = 0.2): FxStep => ({
  kind: NOTE,
  note,
  strokes,
  speed,
  gap,
});
/** Dim everything outside `focus` until the next `dimOff()`. */
export const dimOn = (focus: Rect, gap = 0.2): FxStep => ({ kind: DIM, focus, gap });
export const dimOff = (gap = 0.2): FxStep => ({ kind: DIM, focus: null, gap });

export type TimedNote = { spec: NoteSpec; start: number; strokes: TimedStroke[] };
export type TimedDim = { focus: Rect; start: number; end: number };

export type FxPlan = {
  /** Plain strokes and travels, rendered by the engine's own Board. */
  base: Plan;
  fx: TimedFxStroke[];
  notes: TimedNote[];
  dims: TimedDim[];
  marks: Marks;
  /** Every stroke the pen draws, in order, for the nib and the pen sound. */
  pen: TimedStroke[];
  endFrame: number;
};

type PendingFx = { stroke: TimedFxStroke; fade: FxStroke["fade"] };

/** The engine's `plan()` plus marks, notes, dims, and strokes that keep moving after they are drawn. */
export const fxPlan = (steps: FxStep[], fps: number): FxPlan => {
  const base: Plan = { strokes: [], travels: [], endFrame: 0 };
  const pending: PendingFx[] = [];
  const notes: TimedNote[] = [];
  const dims: TimedDim[] = [];
  const marks: Marks = {};
  const pen: TimedStroke[] = [];
  let clock = 0;

  const timeStrokes = (strokes: FxStroke[], speed: number) =>
    strokes.map((stroke) => {
      const seconds = stroke.length / speed;
      const timed = { ...stroke, start: clock * fps, end: (clock + seconds) * fps };
      clock += seconds + PEN_LIFT;
      pen.push(timed);
      return timed;
    });

  for (const step of steps) {
    switch (step.kind) {
      case DRAW: {
        clock += step.gap ?? 0;
        for (const timed of timeStrokes(step.strokes, step.speed)) {
          const { fx, fade, ...plain } = timed;
          if (fx === undefined && fade === undefined) base.strokes.push(plain);
          else pending.push({ stroke: { ...plain, fx }, fade });
        }
        break;
      }
      case TRAVEL: {
        clock += step.gap ?? 0;
        base.travels.push({
          path: step.path,
          length: getLength(step.path),
          color: step.color,
          start: clock * fps,
          end: (clock + step.seconds) * fps,
        });
        clock += step.seconds;
        break;
      }
      case PAUSE:
        clock += step.seconds;
        break;
      case MARK:
        marks[step.name] = clock * fps;
        break;
      case NOTE: {
        clock += step.gap;
        const start = clock * fps;
        clock += NOTE_POP;
        notes.push({ spec: step.note, start, strokes: timeStrokes(step.strokes, step.speed) });
        break;
      }
      case DIM: {
        clock += step.gap;
        const open = dims[dims.length - 1];
        if (open && open.end === Infinity) open.end = clock * fps;
        if (step.focus) dims.push({ focus: step.focus, start: clock * fps, end: Infinity });
        break;
      }
    }
  }

  const endFrame = Math.ceil(clock * fps);
  base.endFrame = endFrame;
  const fx = pending.map(({ stroke, fade }) => {
    if (fade === undefined) return stroke;
    const fadeAt = "after" in fade ? stroke.end + fade.after * fps : markFrame(marks, fade.at);
    return { ...stroke, fadeAt };
  });
  return { base, fx, notes, dims, marks, pen, endFrame };
};
