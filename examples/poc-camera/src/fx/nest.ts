import type { Point, Stroke } from "sabbura";
import { FRAME, type Region, type Size } from "./camera";
import { transformPath } from "./transform";

/**
 * A sub-board placed inside `target`: author its content on a normal `inner` grid (1920x1080 by default,
 * with the usual text sizes and pen widths), and it lands shrunk into the target. `focus(nest.region)`
 * then fills the frame with exactly that grid, so the detail reads at normal size when the camera dives in.
 */
export type Nest = {
  region: Region;
  scale: number;
  strokes: (strokes: Stroke[]) => Stroke[];
  point: (point: Point) => Point;
  path: (d: string) => string;
};

export const nest = (target: Region, inner: Size = FRAME): Nest => {
  const scale = Math.min(target.w / inner.w, target.h / inner.h);
  const region: Region = { x: target.x, y: target.y, w: inner.w * scale, h: inner.h * scale };
  const path = (d: string) => transformPath(d, scale, region.x, region.y);
  return {
    region,
    scale,
    path,
    point: ([x, y]) => [region.x + x * scale, region.y + y * scale],
    strokes: (strokes) => strokes.map((s) => ({ ...s, d: path(s.d), length: s.length * scale, width: s.width * scale })),
  };
};
