import { Easing } from "remotion";

export type Region = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };
/** Centre of the view in board pixels, and screen pixels per board pixel. */
export type Camera = { x: number; y: number; zoom: number };
/** `arc` zooms out on a long pan and back in (van Wijk); `glide` slides straight across at a steady zoom, like dragging a canvas. */
export const CAMERA_PATHS = ["arc", "glide"] as const;
export type CameraPath = (typeof CAMERA_PATHS)[number];
export const [ARC, GLIDE] = CAMERA_PATHS;
export type CameraMove = { from: Camera; to: Camera; start: number; end: number; path?: CameraPath };

export const FRAME: Size = { w: 1920, h: 1080 };
const CAMERA_EASE = Easing.inOut(Easing.cubic);

export const regionCamera = (region: Region, frame: Size = FRAME): Camera => ({
  x: region.x + region.w / 2,
  y: region.y + region.h / 2,
  zoom: Math.min(frame.w / region.w, frame.h / region.h),
});

export const visibleRegion = (camera: Camera, frame: Size = FRAME): Region => {
  const w = frame.w / camera.zoom;
  const h = frame.h / camera.zoom;
  return { x: camera.x - w / 2, y: camera.y - h / 2, w, h };
};

/** Keeps the view inside the board, centring on any axis where the view is wider than the board. */
export const clampToBoard = (camera: Camera, board: Size, frame: Size = FRAME): Camera => {
  const view = visibleRegion(camera, frame);
  const axis = (centre: number, half: number, size: number) =>
    half * 2 >= size ? size / 2 : Math.min(Math.max(centre, half), size - half);
  return { zoom: camera.zoom, x: axis(camera.x, view.w / 2, board.w), y: axis(camera.y, view.h / 2, board.h) };
};

const cosh = (x: number) => (Math.exp(x) + Math.exp(-x)) / 2;
const sinh = (x: number) => (Math.exp(x) - Math.exp(-x)) / 2;
const tanh = (x: number) => (Math.exp(2 * x) - 1) / (Math.exp(2 * x) + 1);

/**
 * Van Wijk and Nuij's smooth zoom-and-pan path, ported from d3-interpolate's `interpolateZoom`
 * (ISC, Mike Bostock). A long pan zooms out on the way and back in, so the viewer keeps context.
 * `length` is the path length in the paper's units; it scales the default move duration.
 */
export const zoomPath = (from: Camera, to: Camera, frame: Size = FRAME, rho = Math.SQRT2) => {
  const rho2 = rho * rho;
  const rho4 = rho2 * rho2;
  const w0 = frame.w / from.zoom;
  const w1 = frame.w / to.zoom;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d2 = dx * dx + dy * dy;
  if (d2 < 1e-12) {
    const length = Math.log(w1 / w0) / rho;
    const at = (t: number): Camera => ({ x: from.x + t * dx, y: from.y + t * dy, zoom: frame.w / (w0 * Math.exp(rho * t * length)) });
    return { at, length: Math.abs(length) };
  }
  const d1 = Math.sqrt(d2);
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const length = (r1 - r0) / rho;
  const at = (t: number): Camera => {
    const s = t * length;
    const u = (w0 / (rho2 * d1)) * (cosh(r0) * tanh(rho * s + r0) - sinh(r0));
    const w = (w0 * cosh(r0)) / cosh(rho * s + r0);
    return { x: from.x + u * dx, y: from.y + u * dy, zoom: frame.w / w };
  };
  return { at, length };
};

const glideAt = (from: Camera, to: Camera, t: number): Camera => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
  zoom: from.zoom * Math.pow(to.zoom / from.zoom, t),
});

export const cameraViewAt = (moves: CameraMove[], initial: Camera, frame: number, size: Size = FRAME): Camera => {
  let current = initial;
  for (const move of moves) {
    if (frame < move.start) return current;
    if (frame >= move.end) {
      current = move.to;
      continue;
    }
    const t = CAMERA_EASE((frame - move.start) / (move.end - move.start));
    return move.path === GLIDE ? glideAt(move.from, move.to, t) : zoomPath(move.from, move.to, size).at(t);
  }
  return current;
};

export const viewBoxOf = (camera: Camera, frame: Size = FRAME) => {
  const view = visibleRegion(camera, frame);
  return `${view.x} ${view.y} ${view.w} ${view.h}`;
};

/** `region` grown by `factor` about its centre: dive into a nest but keep its surroundings in view. */
export const padded = (region: Region, factor: number): Region => ({
  x: region.x - (region.w * (factor - 1)) / 2,
  y: region.y - (region.h * (factor - 1)) / 2,
  w: region.w * factor,
  h: region.h * factor,
});
