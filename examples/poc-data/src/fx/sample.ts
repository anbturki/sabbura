import { cutPath, getLength, getPointAtLength, reversePath } from "@remotion/paths";
import type { Point, Stroke } from "sabbura";

const SAMPLE_PX = 2;

const pointAt = (stroke: Stroke, length: number): Point => {
  const point = getPointAtLength(stroke.d, length);
  if (!point) throw new Error(`stroke has no point at length ${length}`);
  return [point.x, point.y];
};

/** Lengths along the stroke, every SAMPLE_PX, with the point at each. */
const samples = (stroke: Stroke) =>
  Array.from({ length: Math.ceil(stroke.length / SAMPLE_PX) + 1 }, (_, i) => {
    const length = Math.min(stroke.length, i * SAMPLE_PX);
    return { length, point: pointAt(stroke, length) };
  });

/** Where the drawn stroke first reaches x (left to right), read off the real wobbly path rather than the data. */
export const lengthAtX = (stroke: Stroke, x: number): number =>
  samples(stroke).find((s) => s.point[0] >= x)?.length ?? stroke.length;

export const pointAtX = (stroke: Stroke, x: number): Point => pointAt(stroke, lengthAtX(stroke, x));

/** First point where the stroke rises to or above `y` (screen y grows downward), or undefined if it never does. */
export const firstCrossing = (stroke: Stroke, y: number): Point | undefined => samples(stroke).find((s) => s.point[1] <= y)?.point;

/** The part of a stroke between two lengths along it, as its own stroke. */
export const slice = (stroke: Stroke, from: number, to: number): Stroke => {
  const head = cutPath(stroke.d, to);
  const d = from <= 0 ? head : reversePath(cutPath(reversePath(head), to - from));
  return { ...stroke, d, length: getLength(d) };
};

/** Cuts a left-to-right stroke at each x, so the pieces can be drawn in separate steps with other things between. */
export const splitAtX = (stroke: Stroke, xs: number[]): Stroke[] => {
  const cuts = [0, ...xs.map((x) => lengthAtX(stroke, x)), stroke.length];
  return cuts.slice(1).map((to, i) => slice(stroke, cuts[i] ?? 0, to));
};
