import { getBoundingBox } from "@remotion/paths";
import { plan, STEP_KINDS, type Plan, type Step } from "sabbura";
import { clampToBoard, FRAME, regionCamera, visibleRegion, zoomPath, type Camera, type CameraMove, type Region, type Size } from "./camera";

export const CANVAS_STEP_KINDS = [...STEP_KINDS, "focus"] as const;
export type CanvasStepKind = (typeof CANVAS_STEP_KINDS)[number];
const [DRAW, TRAVEL, PAUSE, FOCUS] = CANVAS_STEP_KINDS;

/** Moves the camera to frame `region`; the pen waits. Without `seconds` the duration follows the distance. */
export type FocusStep = { kind: typeof FOCUS; region: Region; seconds?: number; gap?: number };
export type CanvasStep = Step | FocusStep;

export const focus = (region: Region, seconds?: number, gap = 0.1): FocusStep => ({ kind: FOCUS, region, seconds, gap });

export type CanvasPlan = Plan & { camera: CameraMove[]; initial: Camera; board: Size };

export type CanvasOptions = {
  board: Size;
  start: Region;
  /** Pan (and zoom out if needed) before any step whose ink would land outside the view. */
  follow?: boolean;
  /** Treat pen speeds as screen pixels per second, so writing looks equally fast at any zoom. */
  screenSpeed?: boolean;
};

/** Ink closer than this to the frame edge triggers a follow move. */
const EDGE = 50;
/** A follow move leaves this much room between the ink and the frame edge. */
const COMFORT = 150;
const FOLLOW_GAP = 0.05;
/** Plans one step at a time at this rate so the engine's own frame rounding never accumulates. */
const FINE = 1_000_000;

const union = (boxes: Region[]): Region | undefined => {
  if (boxes.length === 0) return undefined;
  const x1 = Math.min(...boxes.map((b) => b.x));
  const y1 = Math.min(...boxes.map((b) => b.y));
  const x2 = Math.max(...boxes.map((b) => b.x + b.w));
  const y2 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
};

const pathBounds = (d: string): Region => {
  const b = getBoundingBox(d);
  return { x: b.x1, y: b.y1, w: b.x2 - b.x1, h: b.y2 - b.y1 };
};

const inkBounds = (step: Step): Region | undefined => {
  switch (step.kind) {
    case DRAW:
      return union(step.strokes.map((s) => pathBounds(s.d)));
    case TRAVEL:
      return pathBounds(step.path);
    case PAUSE:
      return undefined;
  }
};

const fitsInside = (ink: Region, camera: Camera, edge: number) => {
  const view = visibleRegion(camera);
  const pad = edge / camera.zoom;
  return ink.x >= view.x + pad && ink.y >= view.y + pad && ink.x + ink.w <= view.x + view.w - pad && ink.y + ink.h <= view.y + view.h - pad;
};

const shiftToFit = (centre: number, low: number, high: number, half: number) => {
  if (high - low >= half * 2) return (low + high) / 2;
  return Math.min(Math.max(centre, high - half), low + half);
};

const followTarget = (camera: Camera, preferredZoom: number, ink: Region, board: Size): Camera | undefined => {
  if (fitsInside(ink, camera, EDGE)) return undefined;
  const zoom = Math.min(preferredZoom, (FRAME.w - 2 * COMFORT) / ink.w, (FRAME.h - 2 * COMFORT) / ink.h);
  const halfW = (FRAME.w / 2 - COMFORT) / zoom;
  const halfH = (FRAME.h / 2 - COMFORT) / zoom;
  const target = {
    zoom,
    x: shiftToFit(camera.x, ink.x, ink.x + ink.w, halfW),
    y: shiftToFit(camera.y, ink.y, ink.y + ink.h, halfH),
  };
  return clampToBoard(target, board);
};

const MOVE_SECONDS = { base: 0.5, perUnit: 0.6, min: 0.7, max: 2 } as const;

const moveSeconds = (from: Camera, to: Camera) => {
  const seconds = MOVE_SECONDS.base + MOVE_SECONDS.perUnit * Math.abs(zoomPath(from, to).length);
  return Math.min(Math.max(seconds, MOVE_SECONDS.min), MOVE_SECONDS.max);
};

/** The engine's `plan`, plus a camera track: explicit `focus` steps and, optionally, automatic follow moves. */
export const planCanvas = (steps: CanvasStep[], fps: number, options: CanvasOptions): CanvasPlan => {
  const { board, start, follow = true, screenSpeed = true } = options;
  const initial = clampToBoard(regionCamera(start), board);
  const result: CanvasPlan = { strokes: [], travels: [], endFrame: 0, camera: [], initial, board };
  let camera = initial;
  let preferredZoom = initial.zoom;
  let clock = 0;

  const moveTo = (to: Camera, seconds: number, gap: number) => {
    clock += gap;
    result.camera.push({ from: camera, to, start: clock * fps, end: (clock + seconds) * fps });
    clock += seconds;
    camera = to;
  };

  for (const step of steps) {
    if (step.kind === FOCUS) {
      const to = clampToBoard(regionCamera(step.region), board);
      preferredZoom = to.zoom;
      moveTo(to, step.seconds ?? moveSeconds(camera, to), step.gap ?? 0);
      continue;
    }
    const ink = follow ? inkBounds(step) : undefined;
    const target = ink ? followTarget(camera, preferredZoom, ink, board) : undefined;
    if (target) moveTo(target, moveSeconds(camera, target), FOLLOW_GAP);

    const scaled = step.kind === DRAW && screenSpeed ? { ...step, speed: step.speed / camera.zoom } : step;
    const part = plan([scaled], FINE);
    const toFrames = (fine: number) => clock * fps + (fine * fps) / FINE;
    result.strokes.push(...part.strokes.map((s) => ({ ...s, start: toFrames(s.start), end: toFrames(s.end) })));
    result.travels.push(...part.travels.map((t) => ({ ...t, start: toFrames(t.start), end: toFrames(t.end) })));
    clock += part.endFrame / FINE;
  }
  result.endFrame = Math.ceil(clock * fps);
  return result;
};
