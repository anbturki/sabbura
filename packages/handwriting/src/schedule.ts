import { getLength } from "@remotion/paths";
import { clampToBoard, regionCamera, type Camera, type CameraMove, type CameraPath, type Region, type Size } from "./camera";
import type { Ink, Stroke } from "./stroke";
import type { WordRef } from "./timeline";

export const STEP_KINDS = ["draw", "travel", "pause", "focus", "together", "mark"] as const;
export type StepKind = (typeof STEP_KINDS)[number];
const [DRAW, TRAVEL, PAUSE, FOCUS, TOGETHER, MARK] = STEP_KINDS;

export { PEN_SPEED } from "./defaults";

/** Seconds between two strokes of one `draw`, while the pen moves to the next start. */
export const PEN_LIFT = 0.05;
const DRAW_GAP = 0.15;
const TRAVEL_GAP = 0.2;
export const FOCUS_SECONDS = 1.6;

/**
 * `at`: the spoken word the step starts on; `until`: the word its run must end by; `lead`: seconds it starts
 * before `at` (sync's own lead when left out), so a camera move can arrive on the word. Only `sync()` reads them.
 */
export type Cue = { at?: WordRef; until?: WordRef; lead?: number };
export type TravelOptions = Cue & { gap?: number };
export type DrawOptions = TravelOptions & { lift?: number };
export type FocusOptions = TravelOptions & { seconds?: number; path?: CameraPath };

export type Step =
  | ({ kind: typeof DRAW; strokes: Stroke[]; speed: number; gap?: number; lift?: number } & Cue)
  | ({ kind: typeof TRAVEL; path: string; color: Ink; seconds: number; gap?: number } & Cue)
  | { kind: typeof PAUSE; seconds: number }
  | ({ kind: typeof FOCUS; region: Region; seconds: number; gap?: number; path?: CameraPath } & Cue)
  | ({ kind: typeof TOGETHER; steps: Step[] } & Cue)
  | { kind: typeof MARK; name: string };

const withGap = <T extends TravelOptions>(options: number | T, gap: number) =>
  typeof options === "number" ? { gap: options } : { ...options, gap: options.gap ?? gap };

/** The third argument is the gap before the step (seconds) or options with a gap, pen lift and cue. */
export const draw = (strokes: Stroke[], speed: number, options: number | DrawOptions = DRAW_GAP): Step => ({
  kind: DRAW,
  strokes,
  speed,
  ...withGap(options, DRAW_GAP),
});
export const travel = (path: string, color: Ink, seconds = 1.2, options: number | TravelOptions = TRAVEL_GAP): Step => ({
  kind: TRAVEL,
  path,
  color,
  seconds,
  ...withGap(options, TRAVEL_GAP),
});
export const pause = (seconds: number): Step => ({ kind: PAUSE, seconds });
/** Moves the camera to frame `region` while the pen waits. Needs `plan(..., { board })`. */
export const focus = (region: Region, options: FocusOptions = {}): Step => ({
  kind: FOCUS,
  region,
  ...options,
  seconds: options.seconds ?? FOCUS_SECONDS,
  gap: options.gap ?? 0,
});
/** Runs `steps` at the same time (several dots at once, a label while a dot moves); lasts as long as the longest. */
export const together = (steps: Step[], cue: Cue = {}): Step => ({ kind: TOGETHER, steps, ...cue });
/** Names this moment, for effects that switch on and off between marks (`glow`). */
export const mark = (name: string): Step => ({ kind: MARK, name });

export type TimedStroke = Stroke & { start: number; end: number };
export type TimedTravel = { path: string; length: number; color: Ink; start: number; end: number };
export type Marks = Record<string, number>;
/** `board` and `initial` are set when the plan has a camera; then `camera` holds its moves. */
export type Plan = {
  strokes: TimedStroke[];
  travels: TimedTravel[];
  endFrame: number;
  camera?: CameraMove[];
  marks?: Marks;
  board?: Size;
  initial?: Camera;
};

/** A board larger than the frame, seen through a camera that starts on `start`. `frame` is the video size (default 1920x1080). */
export type CanvasOptions = { board: Size; start: Region; frame?: Size };

export const markFrame = (marks: Marks, name: string): number => {
  const frame = marks[name];
  if (frame === undefined) throw new Error(`unknown mark "${name}"`);
  return frame;
};

/**
 * Lays the steps end to end and gives every stroke a frame range proportional to its length. With a
 * `canvas`, `focus` steps move a camera, and pen speeds are screen pixels per second at the current zoom.
 */
export const plan = (steps: Step[], fps: number, canvas?: CanvasOptions): Plan => {
  const initial = canvas ? clampToBoard(regionCamera(canvas.start, canvas.frame), canvas.board, canvas.frame) : undefined;
  const moves: CameraMove[] = [];
  const marks: Marks = {};
  const result: Plan = { strokes: [], travels: [], endFrame: 0, camera: moves, marks, board: canvas?.board, initial };
  let camera = initial;

  /** Schedules one step starting at `clock` (seconds) and returns when it ends. */
  const run = (step: Step, start: number): number => {
    let clock = start;
    switch (step.kind) {
      case DRAW: {
        clock += step.gap ?? 0;
        const speed = step.speed / (camera?.zoom ?? 1);
        for (const stroke of step.strokes) {
          const seconds = stroke.length / speed;
          result.strokes.push({ ...stroke, start: clock * fps, end: (clock + seconds) * fps });
          clock += seconds + (step.lift ?? PEN_LIFT);
        }
        return clock;
      }
      case TRAVEL: {
        clock += step.gap ?? 0;
        const length = getLength(step.path);
        result.travels.push({ path: step.path, length, color: step.color, start: clock * fps, end: (clock + step.seconds) * fps });
        return clock + step.seconds;
      }
      case PAUSE:
        return clock + step.seconds;
      case FOCUS: {
        if (!canvas || !camera) throw new Error("focus() needs plan(steps, fps, { board, start })");
        clock += step.gap ?? 0;
        const to = clampToBoard(regionCamera(step.region, canvas.frame), canvas.board, canvas.frame);
        moves.push({ from: camera, to, start: clock * fps, end: (clock + step.seconds) * fps, path: step.path });
        camera = to;
        return clock + step.seconds;
      }
      case TOGETHER:
        return Math.max(clock, ...step.steps.map((child) => run(child, clock)));
      case MARK:
        marks[step.name] = clock * fps;
        return clock;
    }
  };

  const end = steps.reduce((clock, step) => run(step, clock), 0);
  result.strokes.sort((a, b) => a.start - b.start);
  result.endFrame = Math.ceil(end * fps);
  return result;
};
