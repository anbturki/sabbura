import { ellipse, hachure, line, roughPath, type Point } from "./shapes";
import type { Pen, Stroke } from "./stroke";

const TAU = Math.PI * 2;

/** A cloud of bumps around (cx, cy), then shrinking puffs trailing to `tail`, the way comics draw a thought. */
export const thoughtBubble = (cx: number, cy: number, w: number, h: number, tail: Point, pen: Pen): Stroke[] => {
  const bumps = 9;
  const point = (i: number): Point => [cx + (w / 2) * Math.cos((i / bumps) * TAU), cy + (h / 2) * Math.sin((i / bumps) * TAU)];
  const arcs = Array.from({ length: bumps }, (_, i) => {
    const [x1, y1] = point(i);
    const [x2, y2] = point(i + 1);
    const r = Math.hypot(x2 - x1, y2 - y1) * 0.62;
    return `${i === 0 ? `M ${x1} ${y1} ` : ""}A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  }).join(" ");
  const toward = (t: number): Point => [cx + (tail[0] - cx) * t, cy + (tail[1] - cy) * t];
  const puffs = [0.62, 0.8, 0.95].map((t, i) => {
    const [x, y] = toward(t + (1 - t) * 0.0);
    const size = Math.min(w, h) * (0.16 - i * 0.045);
    return ellipse(x, y, size, size * 0.85, pen);
  });
  return [...roughPath(arcs, pen, 0.3), ...puffs.flat()];
};

/** A rounded speech box with a tail pointing at `tail` from its bottom edge. */
export const speechBubble = (x: number, y: number, w: number, h: number, tail: Point, pen: Pen): Stroke[] => {
  const r = Math.min(24, h / 3);
  const base = Math.min(Math.max(tail[0], x + r + 30), x + w - r - 30);
  const d = [
    `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
    `L ${base + 22} ${y + h} L ${tail[0]} ${tail[1]} L ${base - 22} ${y + h}`,
    `L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y}`,
  ].join(" ");
  return roughPath(d, pen, 0.35);
};

/** Short rays around a point: "look here" or a small bang. */
export const burst = (cx: number, cy: number, r: number, pen: Pen, rays = 10): Stroke[] =>
  Array.from({ length: rays }, (_, i) => {
    const a = (i / rays) * TAU - Math.PI / 2;
    const inner = r * (i % 2 === 0 ? 0.62 : 0.75);
    return line([cx + inner * Math.cos(a), cy + inner * Math.sin(a)], [cx + r * Math.cos(a), cy + r * Math.sin(a)], pen);
  }).flat();

/** Speed lines trailing behind something moving toward `heading` (+1 right, -1 left), stacked around `y`. */
export const motionLines = (x: number, y: number, length: number, heading: 1 | -1, pen: Pen, count = 3): Stroke[] =>
  Array.from({ length: count }, (_, i) => {
    const offset = (i - (count - 1) / 2) * 22;
    const l = length * (i === Math.floor(count / 2) ? 1 : 0.7);
    return line([x, y + offset], [x - heading * l, y + offset], pen);
  }).flat();

/** A bar outlined, then filled by hand up to `value` (0..1). */
export const progressBar = (x: number, y: number, w: number, h: number, value: number, pen: Pen, fill: Pen = pen): Stroke[] => [
  ...roughPath(`M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`, pen, 0.3),
  ...(value > 0.01 ? hachure(x + 4, y + 4, Math.max(6, (w - 8) * value), h - 8, fill, { gap: 10 }) : []),
];

/** A pile of sheets, the top one whole and the ones behind peeking out up and to the right. */
export const paperStack = (x: number, y: number, w: number, h: number, count: number, pen: Pen): Stroke[] =>
  Array.from({ length: count }, (_, k) => {
    const i = count - 1 - k;
    const dx = i * 14;
    const dy = -i * 14;
    if (i === 0) return roughPath(`M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`, pen, 0.3);
    return roughPath(`M ${x + dx} ${y + dy + 14} L ${x + dx} ${y + dy} L ${x + w + dx} ${y + dy} L ${x + w + dx} ${y + h + dy} L ${x + w + dx - 14} ${y + h + dy}`, pen, 0.3);
  }).flat();

/** A wavy underline from x1 to x2, for "this matters". */
export const squiggle = (x1: number, x2: number, y: number, pen: Pen, wave = 9): Stroke[] => {
  const steps = Math.max(4, Math.round((x2 - x1) / 26));
  const d = Array.from({ length: steps + 1 }, (_, i) => {
    const x = x1 + ((x2 - x1) * i) / steps;
    return `${i === 0 ? "M" : "L"} ${x} ${y + (i % 2 === 0 ? -wave : wave) / 2}`;
  }).join(" ");
  return roughPath(d, pen, 0.2);
};
