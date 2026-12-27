import type { Pen, Point, Stroke } from "sabbura";
import { generator, ROUGH, strokesOf } from "./rough";

export type DashOptions = { dash?: number; gap?: number };

/** A dashed line as one short stroke per dash, spaced so both ends land on a dash. */
export const dashedLine = (from: Point, to: Point, pen: Pen, { dash = 18, gap = 13 }: DashOptions = {}): Stroke[] => {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const count = Math.max(1, Math.round((length + gap) / (dash + gap)));
  const pitch = count > 1 ? (length - dash) / (count - 1) : 0;
  const at = (distance: number): Point => [from[0] + (dx * distance) / length, from[1] + (dy * distance) / length];
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [at(i * pitch), at(Math.min(length, i * pitch + dash))];
    return strokesOf(generator.line(a[0], a[1], b[0], b[1], { ...ROUGH, roughness: 0.4 }), pen);
  }).flat();
};
