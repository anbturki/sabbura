import rough from "roughjs";
import type { Options } from "roughjs/bin/core";
import { toStrokes, type Pen, type Stroke } from "sabbura";
import { transformPath } from "./transform";

/**
 * Icon geometry is Lucide's (lucide.dev, ISC; `server` and `search` derive from Feather, MIT), copied as
 * its 24x24 icon nodes. Notices: ../../README.md. Change only the server lights: Lucide draws them as
 * zero-length round-capped dots, which a pen stroke cannot write.
 */
type IconNode =
  | readonly ["path", { d: string }]
  | readonly ["circle", { cx: number; cy: number; r: number }]
  | readonly ["rect", { x: number; y: number; width: number; height: number; rx?: number }]
  | readonly ["line", { x1: number; y1: number; x2: number; y2: number }];

const LUCIDE = {
  browser: [
    ["rect", { x: 2, y: 4, width: 20, height: 16, rx: 2 }],
    ["path", { d: "M10 4v4" }],
    ["path", { d: "M2 8h20" }],
    ["path", { d: "M6 4v4" }],
  ],
  globe: [
    ["circle", { cx: 12, cy: 12, r: 10 }],
    ["path", { d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" }],
    ["path", { d: "M2 12h20" }],
  ],
  server: [
    ["rect", { x: 2, y: 2, width: 20, height: 8, rx: 2 }],
    ["rect", { x: 2, y: 14, width: 20, height: 8, rx: 2 }],
    ["line", { x1: 5.5, y1: 6, x2: 7, y2: 6 }],
    ["line", { x1: 5.5, y1: 18, x2: 7, y2: 18 }],
  ],
  magnifier: [
    ["circle", { cx: 11, cy: 11, r: 8 }],
    ["path", { d: "m21 21-4.34-4.34" }],
  ],
  cloud: [["path", { d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" }]],
} as const satisfies Record<string, readonly IconNode[]>;

export const ICON_NAMES = Object.keys(LUCIDE) as (keyof typeof LUCIDE)[];
export type IconName = keyof typeof LUCIDE;

const GRID = 24;
const ROUGH: Options = { seed: 7, roughness: 0.8, bowing: 0.8, disableMultiStroke: true };
const generator = rough.generator();

const nodePath = (node: IconNode): string => {
  switch (node[0]) {
    case "path":
      return node[1].d;
    case "circle": {
      const { cx, cy, r } = node[1];
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`;
    }
    case "rect": {
      const { x, y, width: w, height: h, rx = 0 } = node[1];
      return `M ${x + rx} ${y} H ${x + w - rx} A ${rx} ${rx} 0 0 1 ${x + w} ${y + rx} V ${y + h - rx} A ${rx} ${rx} 0 0 1 ${x + w - rx} ${y + h} H ${x + rx} A ${rx} ${rx} 0 0 1 ${x} ${y + h - rx} V ${y + rx} A ${rx} ${rx} 0 0 1 ${x + rx} ${y} Z`;
    }
    case "line": {
      const { x1, y1, x2, y2 } = node[1];
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }
  }
};

/** A Lucide icon `size` px square centred on (cx, cy), traced with a rough pen in Lucide's drawing order. */
export const icon = (name: IconName, cx: number, cy: number, size: number, pen: Pen): Stroke[] => {
  const scale = size / GRID;
  const nodes: readonly IconNode[] = LUCIDE[name];
  return nodes.flatMap((node) => {
    const d = transformPath(nodePath(node), scale, cx - size / 2, cy - size / 2);
    return generator.toPaths(generator.path(d, ROUGH)).flatMap((info) => toStrokes(info.d, pen));
  });
};
