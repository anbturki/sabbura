import rough from "roughjs";
import type { Options } from "roughjs/bin/core";
import { toStrokes, type Pen, type Stroke } from "./stroke";
import { EXTRA_ICON_NAMES, EXTRA_ICONS } from "./icons-extra";
import type { IconNode } from "./icon-node";
import { transformPath } from "./transform";

/**
 * Icon geometry is Lucide's (lucide-static 1.48.0, ISC; `server` and `search` derive from Feather, MIT), copied as
 * its 24x24 icon nodes. Notices: ../README.md. Changed only where Lucide draws a zero-length round-capped dot
 * (server lights, factory windows), which a pen stroke cannot write: those are short dashes.
 */
const CORE_ICON_NAMES = ["browser", "globe", "server", "magnifier", "cloud", "mail", "book", "chat", "shield", "zap", "bot", "factory", "file", "user"] as const;
export const ICON_NAMES = [...CORE_ICON_NAMES, ...EXTRA_ICON_NAMES] as const;
export type IconName = (typeof ICON_NAMES)[number];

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
  mail: [
    ["rect", { x: 2, y: 4, width: 20, height: 16, rx: 2 }],
    ["path", { d: "m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" }],
  ],
  book: [
    ["path", { d: "M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z" }],
    ["path", { d: "M12 5v16" }],
  ],
  chat: [["path", { d: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" }]],
  shield: [["path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" }]],
  zap: [["path", { d: "M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z" }]],
  bot: [
    ["rect", { x: 4, y: 8, width: 16, height: 12, rx: 2 }],
    ["path", { d: "M12 8V4H8" }],
    ["path", { d: "M2 14h2" }],
    ["path", { d: "M20 14h2" }],
    ["path", { d: "M15 13v2" }],
    ["path", { d: "M9 13v2" }],
  ],
  factory: [
    ["path", { d: "M3 19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5a.5.5 0 0 0-.769-.422l-4.462 2.844A.5.5 0 0 1 15 10.5v-2a.5.5 0 0 0-.769-.422L9.77 10.922A.5.5 0 0 1 9 10.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z" }],
    ["path", { d: "M7.5 16h1" }],
    ["path", { d: "M11.5 16h1" }],
    ["path", { d: "M15.5 16h1" }],
  ],
  file: [
    ["path", { d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" }],
    ["path", { d: "M14 2v5a1 1 0 0 0 1 1h5" }],
    ["path", { d: "M10 9H8" }],
    ["path", { d: "M16 13H8" }],
    ["path", { d: "M16 17H8" }],
  ],
  user: [
    ["circle", { cx: 12, cy: 7, r: 4 }],
    ["path", { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" }],
  ],
} as const satisfies Record<(typeof CORE_ICON_NAMES)[number], readonly IconNode[]>;

const ICONS: Record<IconName, readonly IconNode[]> = { ...LUCIDE, ...EXTRA_ICONS };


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
  const nodes: readonly IconNode[] = ICONS[name];
  return nodes.flatMap((node) => {
    const d = transformPath(nodePath(node), scale, cx - size / 2, cy - size / 2);
    return generator.toPaths(generator.path(d, ROUGH)).flatMap((info) => toStrokes(info.d, pen));
  });
};
