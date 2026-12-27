import { getBoundingBox } from "@remotion/paths";
import { FRAME, GLIDE, regionCamera, type Region, type Size } from "./camera";
import { focus, STEP_KINDS, together, type Cue, type Step } from "./schedule";

const [DRAW, TRAVEL, PAUSE, FOCUS, TOGETHER, MARK] = STEP_KINDS;

export type FollowOptions = {
  /** Where the view starts, as `plan`'s `start`. */
  start: Region;
  /** Screen pixels per board pixel while following; above 1 the view is smaller than a 1920x1080 scene. */
  zoom: number;
  /** Board pixels kept clear between new ink and the edge of the view. */
  margin?: number;
  /** Board pixels per second the view slides. */
  panSpeed?: number;
  frame?: Size;
};

type Box = { x1: number; y1: number; x2: number; y2: number };

const DEFAULT_MARGIN = 60;
const DEFAULT_PAN_SPEED = 900;
const MIN_PAN_SECONDS = 0.6;
const MAX_PAN_SECONDS = 1.8;
/** The pen starts this far into the slide, so ink appears as the view arrives. */
const PEN_DELAY = 0.45;
const ZOOM_TOLERANCE = 0.01;
/** Coming back from a paper or close-up changes zoom too, so it never goes faster than this. */
const RETURN_SECONDS = 1.1;

const union = (boxes: (Box | undefined)[]): Box | undefined =>
  boxes.reduce<Box | undefined>((acc, box) => {
    if (!box) return acc;
    if (!acc) return box;
    return { x1: Math.min(acc.x1, box.x1), y1: Math.min(acc.y1, box.y1), x2: Math.max(acc.x2, box.x2), y2: Math.max(acc.y2, box.y2) };
  }, undefined);

const pathBox = (d: string, pad: number): Box => {
  const box = getBoundingBox(d);
  return { x1: box.x1 - pad, y1: box.y1 - pad, x2: box.x2 + pad, y2: box.y2 + pad };
};

const inkBox = (step: Step): Box | undefined => {
  switch (step.kind) {
    case DRAW:
      return union(step.strokes.map((stroke) => pathBox(stroke.d, stroke.width / 2)));
    case TRAVEL:
      return pathBox(step.path, 0);
    case TOGETHER:
      return union(step.steps.map(inkBox));
    case PAUSE:
    case FOCUS:
    case MARK:
      return undefined;
  }
};

/** Moves `centre` the least distance that brings [lo, hi] inside a view of `span`, or centres it when it is wider. */
const followAxis = (centre: number, lo: number, hi: number, span: number, margin: number) => {
  const room = span - 2 * margin;
  if (hi - lo > room) return (lo + hi) / 2;
  if (lo < centre - span / 2 + margin) return lo - margin + span / 2;
  if (hi > centre + span / 2 - margin) return hi + margin - span / 2;
  return centre;
};

const uncued = (step: Step, gap: number): Step => {
  switch (step.kind) {
    case DRAW:
    case TRAVEL:
      return { ...step, at: undefined, until: undefined, lead: undefined, gap: Math.max(step.gap ?? 0, gap) };
    case TOGETHER:
      return { ...step, at: undefined, until: undefined, lead: undefined };
    case PAUSE:
    case FOCUS:
    case MARK:
      return step;
  }
};

const cueOf = (step: Step): Cue => {
  switch (step.kind) {
    case DRAW:
    case TRAVEL:
    case TOGETHER:
    case FOCUS:
      return { at: step.at, until: step.until, lead: step.lead };
    case PAUSE:
    case MARK:
      return {};
  }
};

/** Runs `step` while the camera glides to `region` over `seconds`; the step's cue moves onto the pair. */
export const glideWith = (step: Step, region: Region, seconds: number): Step =>
  together([focus(region, { seconds, path: GLIDE }), uncued(step, seconds * PEN_DELAY)], cueOf(step));

/**
 * Lets the camera follow the pen over a large canvas: before any step whose ink would land outside the view, the
 * view glides (straight, steady zoom) just far enough to frame it, and the step starts while it slides. An explicit
 * `focus` step moves the view itself and the following resumes from there. Needs `plan(..., { board, start })`.
 */
export const follow = (steps: Step[], options: FollowOptions): Step[] => {
  const { zoom, margin = DEFAULT_MARGIN, panSpeed = DEFAULT_PAN_SPEED, frame = FRAME } = options;
  let centre = { x: options.start.x + options.start.w / 2, y: options.start.y + options.start.h / 2 };
  const view = { w: frame.w / zoom, h: frame.h / zoom };
  /** False after an explicit `focus` elsewhere (a paper, a close-up): the next ink brings the view back to `zoom`. */
  let following = true;

  return steps.map((step) => {
    if (step.kind === FOCUS) {
      const camera = regionCamera(step.region, frame);
      centre = { x: camera.x, y: camera.y };
      following = Math.abs(camera.zoom - zoom) < ZOOM_TOLERANCE;
      return step;
    }
    const box = inkBox(step);
    if (!box) return step;
    const next = { x: followAxis(centre.x, box.x1, box.x2, view.w, margin), y: followAxis(centre.y, box.y1, box.y2, view.h, margin) };
    const distance = Math.hypot(next.x - centre.x, next.y - centre.y);
    if (distance < 1 && following) return step;
    const seconds = Math.min(MAX_PAN_SECONDS, Math.max(following ? MIN_PAN_SECONDS : RETURN_SECONDS, distance / panSpeed));
    centre = next;
    following = true;
    return glideWith(step, { x: next.x - view.w / 2, y: next.y - view.h / 2, ...view }, seconds);
  });
};
