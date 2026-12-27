import { getSubpaths, normalizePath, reversePath } from "@remotion/paths";
import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core";
import { DEFAULT_HAND, type Hand } from "./defaults";
import { toStrokes, type Pen, type Stroke } from "./stroke";

export { DEFAULT_HAND, type Hand } from "./defaults";

export type Point = [number, number];

// A fixed seed: Remotion renders frames in parallel tabs, so every tab must draw the same wobble.
let hand = DEFAULT_HAND;
/** Changes the drawing hand. Call it before the board script builds its strokes. */
export const setHand = (next: Partial<Hand>) => {
  hand = { ...DEFAULT_HAND, ...next };
};

const ROUGHNESS = 1.1;
const BOWING = 1.2;
const roughOptions = (roughness = ROUGHNESS, bowing = BOWING): Options => ({
  seed: hand.seed,
  roughness: roughness * hand.wobble,
  bowing: bowing * hand.wobble,
  disableMultiStroke: true,
});
const generator = rough.generator();

const strokesOf = (drawable: Drawable, pen: Pen) =>
  generator.toPaths(drawable).flatMap((info) => toStrokes(info.d, pen));

export const box = (x: number, y: number, w: number, h: number, pen: Pen): Stroke[] =>
  strokesOf(generator.rectangle(x, y, w, h, roughOptions()), pen);

export const line = (from: Point, to: Point, pen: Pen): Stroke[] =>
  strokesOf(generator.line(from[0], from[1], to[0], to[1], roughOptions()), pen);

export const ellipse = (cx: number, cy: number, w: number, h: number, pen: Pen): Stroke[] =>
  strokesOf(generator.ellipse(cx, cy, w, h, roughOptions(0.6)), pen);

/** An open arrowhead at `tip`, pointing along `from` -> `tip`. */
const head = (from: Point, tip: Point, size: number, pen: Pen) => {
  const angle = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const wing = (spread: number): Point => [
    tip[0] - size * Math.cos(angle + spread),
    tip[1] - size * Math.sin(angle + spread),
  ];
  return [...line(wing(0.5), tip, pen), ...line(tip, wing(-0.5), pen)];
};

/** A hand-drawn arrow through `points` (a gentle curve when there are three or more), head last. */
export const arrow = (points: [Point, Point, ...Point[]], pen: Pen, headSize = 22): Stroke[] => {
  const [first, second] = points;
  const body = points.length > 2 ? strokesOf(generator.curve(points, roughOptions()), pen) : line(first, second, pen);
  const tip = points[points.length - 1] ?? second;
  const beforeTip = points[points.length - 2] ?? first;
  return [...body, ...head(beforeTip, tip, headSize, pen)];
};

/** A database cylinder: top ellipse, the two sides, then the bottom curve. */
export const cylinder = (x: number, y: number, w: number, h: number, pen: Pen): Stroke[] => {
  const rim = h * 0.18;
  const bottom = y + h - rim / 2;
  const top = y + rim / 2;
  return [
    ...ellipse(x + w / 2, top, w, rim, pen),
    ...line([x, top], [x, bottom], pen),
    ...line([x + w, top], [x + w, bottom], pen),
    ...strokesOf(generator.path(`M ${x} ${bottom} A ${w / 2} ${rim / 2} 0 0 0 ${x + w} ${bottom}`, roughOptions()), pen),
  ];
};

/** A little stick figure: head, then shoulders. */
export const person = (cx: number, top: number, size: number, pen: Pen): Stroke[] => {
  const headR = size * 0.22;
  const shoulders = `M ${cx - size * 0.42} ${top + size} Q ${cx - size * 0.4} ${top + size * 0.5} ${cx} ${top + size * 0.5} Q ${cx + size * 0.4} ${top + size * 0.5} ${cx + size * 0.42} ${top + size}`;
  return [
    ...ellipse(cx, top + headR, headR * 2, headR * 2, pen),
    ...strokesOf(generator.path(shoulders, roughOptions(0.5)), pen),
  ];
};

/** A loose loop around a box that overshoots where it started, like circling something by hand. */
export const loop = (cx: number, cy: number, rx: number, ry: number, pen: Pen): Stroke[] => {
  const steps = 36;
  const turns = 1.1;
  const start = -0.6 * Math.PI;
  const points: Point[] = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const angle = start + t * turns * Math.PI * 2;
    const wobble = 1 + 0.03 * Math.sin(angle * 3) - 0.05 * t;
    return [cx + rx * wobble * Math.cos(angle), cy + ry * wobble * Math.sin(angle)];
  });
  return strokesOf(generator.curve(points, roughOptions(0.4)), pen);
};

/** An X over (cx, cy): the falling stroke first, then the rising one, the way a hand crosses something out. */
export const cross = (cx: number, cy: number, size: number, pen: Pen): Stroke[] => {
  const half = size / 2;
  return [...line([cx - half, cy - half], [cx + half, cy + half], pen), ...line([cx + half, cy - half], [cx - half, cy + half], pen)];
};

/** A tick mark centred on (cx, cy), drawn as one stroke: short leg down, long leg up. */
export const check = (cx: number, cy: number, size: number, pen: Pen): Stroke[] => {
  const points: Point[] = [
    [cx - size * 0.5, cy],
    [cx - size * 0.15, cy + size * 0.35],
    [cx + size * 0.5, cy - size * 0.45],
  ];
  return strokesOf(generator.linearPath(points, roughOptions(0.6)), pen);
};

export type HachureOptions = { gap?: number; angle?: number };

/**
 * A scribbled fill inside a rectangle: roughjs hachure lines joined back and forth into one stroke, the way a
 * hand fills a bar without lifting the pen.
 */
export const hachure = (x: number, y: number, w: number, h: number, pen: Pen, { gap = 16, angle = -41 }: HachureOptions = {}): Stroke[] => {
  const drawable = generator.rectangle(x, y, w, h, { ...roughOptions(), fill: pen.color, fillStyle: "hachure", hachureGap: gap, hachureAngle: angle, disableMultiStrokeFill: true });
  const lines = drawable.sets
    .filter((set) => set.type === "fillSketch")
    .flatMap((set) => getSubpaths(generator.opsToPath(set)))
    .map((d, i) => normalizePath(i % 2 === 0 ? d : reversePath(d)));
  const joined = lines.map((d, i) => (i === 0 ? d : d.replace(/^\s*M/, "L"))).join(" ");
  return toStrokes(joined, pen);
};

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
    return strokesOf(generator.line(a[0], a[1], b[0], b[1], roughOptions(0.4)), pen);
  }).flat();
};

/** A smooth curve through points as one stroke, low roughness so it stays true to data. */
export const curve = (points: Point[], pen: Pen, roughness = 0.35): Stroke[] =>
  strokesOf(generator.curve(points, roughOptions(roughness, 0.4)), pen);

/** Any SVG path drawn with the board's hand wobble, kept low so small details (faces, fingers) stay legible. */
export const roughPath = (d: string, pen: Pen, roughness = 0.4): Stroke[] => strokesOf(generator.path(d, roughOptions(roughness, 0.5)), pen);
