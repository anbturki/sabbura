import { getSubpaths, normalizePath, reversePath } from "@remotion/paths";
import { toStrokes, type Pen, type Stroke } from "sabbura";
import { generator, ROUGH } from "./rough";

export type HachureOptions = { gap?: number; angle?: number };

/**
 * roughjs hachure lines inside a rectangle, joined back and forth into one stroke, the way a hand scribbles a fill
 * without lifting the pen (roughjs alone gives one stroke per line, and each pen lift costs time).
 */
export const hachureRect = (x: number, y: number, w: number, h: number, pen: Pen, { gap = 16, angle = -41 }: HachureOptions = {}): Stroke[] => {
  const drawable = generator.rectangle(x, y, w, h, { ...ROUGH, fill: pen.color, fillStyle: "hachure", hachureGap: gap, hachureAngle: angle });
  const lines = drawable.sets
    .filter((set) => set.type === "fillSketch")
    .flatMap((set) => getSubpaths(generator.opsToPath(set)))
    .map((d, i) => normalizePath(i % 2 === 0 ? d : reversePath(d)));
  const joined = lines.map((d, i) => (i === 0 ? d : d.replace(/^\s*M/, "L"))).join(" ");
  return toStrokes(joined, pen);
};
