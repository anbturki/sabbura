/**
 * Writes src/icons-extra.ts: the Lucide icons listed below as icon nodes the engine can trace, from the pinned
 * `lucide` devDependency. Polylines, polygons and ellipses become paths; a zero-length round-capped dot
 * (`h.01`), which a pen cannot write, becomes a short dash. Add a name to WANTED and rerun.
 * Usage: bun packages/handwriting/scripts/icons.ts
 */
import { icons } from "lucide";
import { join } from "node:path";

const WANTED = [
  "rabbit", "turtle", "brain", "gauge", "database", "users", "timer", "coins", "scale", "target", "sparkles", "receipt",
  "credit-card", "calculator", "image", "mic", "video", "languages", "list-checks", "thumbs-up", "thumbs-down", "trophy",
  "eye-off", "toggle-right", "list", "sliders-horizontal", "inbox", "file-text", "library", "repeat", "ruler",
  "book-open", "send", "message-square", "bug", "lightbulb", "hourglass",
  "rocket", "building-2", "graduation-cap", "newspaper", "hand", "clock", "flag", "mountain", "snail", "car",
  "plane", "flame", "shield-check", "lock", "key", "magnet", "puzzle", "dice-5", "sun", "umbrella", "heart", "star",
  "smile", "frown", "meh", "angry", "laugh", "alarm-clock", "bell", "siren", "smartphone", "laptop", "monitor",
  "cpu", "code", "terminal", "braces", "git-branch", "workflow", "split", "filter", "funnel", "crosshair",
  "binoculars", "eye", "megaphone", "message-circle", "messages-square", "package", "shopping-cart", "wallet",
  "banknote", "piggy-bank", "trending-up", "trending-down", "chart-line", "chart-column", "chart-pie", "percent",
  "footprints", "anchor", "compass", "map", "signpost", "traffic-cone", "construction", "hammer", "wrench",
  "settings", "gift", "award", "medal", "crown", "ghost", "skull", "drama", "user-check", "user-x", "glasses",
  "pencil", "eraser", "scissors", "clipboard-list", "clipboard-check", "notebook", "sticky-note", "school", "store",
  "headset", "handshake", "scan-eye", "fingerprint", "shield-alert", "triangle-alert", "circle-alert", "octagon-x",
  "ban", "check-check", "refresh-cw", "weight", "feather", "bird", "snowflake", "battery-low", "battery-full",
  "plug", "layers", "stamp", "tag", "ticket", "archive", "folder-open", "file-check", "file-x", "file-question",
  "circle-help", "badge-check", "sparkle", "wand-sparkles", "party-popper", "rotate-ccw", "route", "goal", "sprout",
  "coffee", "dumbbell", "biceps-flexed", "swords", "bomb", "cloud-lightning", "brick-wall", "door-open",
  "list-ordered", "list-todo", "spell-check", "volume-2", "ear", "dollar-sign", "hand-coins", "calendar-clock",
  "radar", "brain-circuit", "cog",
] as const;

type Attrs = Record<string, string | number>;
type LucideNode = [string, Attrs];

const pascal = (name: string) => name.replace(/(^|-)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase());
const num = (attrs: Attrs, key: string) => Number(attrs[key] ?? 0);
const DOT = /^M\s*([\d.]+)[\s,]+([\d.]+)\s*h\s*\.01$/;
const DOT_HALF = 0.5;

const pointsPath = (points: string, close: boolean) => {
  const pairs = points.trim().split(/[\s,]+/).map(Number);
  const coords = Array.from({ length: pairs.length / 2 }, (_, i) => `${pairs[2 * i]} ${pairs[2 * i + 1]}`);
  return `M ${coords.join(" L ")}${close ? " Z" : ""}`;
};

const ellipsePath = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${cx} ${cy - ry} A ${rx} ${ry} 0 1 1 ${cx} ${cy + ry} A ${rx} ${ry} 0 1 1 ${cx} ${cy - ry}`;

const dashed = (d: string) => {
  const dot = DOT.exec(d.trim());
  if (!dot) return d;
  const x = Number(dot[1]);
  const y = Number(dot[2]);
  return `M ${x - DOT_HALF} ${y} L ${x + DOT_HALF} ${y}`;
};

const convert = ([tag, attrs]: LucideNode): string => {
  switch (tag) {
    case "path":
      return JSON.stringify(["path", { d: dashed(String(attrs.d)) }]);
    case "circle":
      return JSON.stringify(["circle", { cx: num(attrs, "cx"), cy: num(attrs, "cy"), r: num(attrs, "r") }]);
    case "rect": {
      const rect = { x: num(attrs, "x"), y: num(attrs, "y"), width: num(attrs, "width"), height: num(attrs, "height"), rx: num(attrs, "rx") };
      return JSON.stringify(["rect", rect]);
    }
    case "line":
      return JSON.stringify(["line", { x1: num(attrs, "x1"), y1: num(attrs, "y1"), x2: num(attrs, "x2"), y2: num(attrs, "y2") }]);
    case "polyline":
      return JSON.stringify(["path", { d: pointsPath(String(attrs.points), false) }]);
    case "polygon":
      return JSON.stringify(["path", { d: pointsPath(String(attrs.points), true) }]);
    case "ellipse":
      return JSON.stringify(["path", { d: ellipsePath(num(attrs, "cx"), num(attrs, "cy"), num(attrs, "rx"), num(attrs, "ry")) }]);
    default:
      throw new Error(`unsupported Lucide node "${tag}"`);
  }
};

const library: Record<string, LucideNode[] | undefined> = icons as unknown as Record<string, LucideNode[] | undefined>;
const entries = WANTED.map((name) => {
  const nodes = library[pascal(name)];
  if (!nodes) throw new Error(`Lucide has no icon "${name}"`);
  return `  "${name}": [\n${nodes.map((node) => `    ${convert(node)},`).join("\n")}\n  ],`;
});

const out = `// Generated by scripts/icons.ts from lucide 1.48.0 (ISC). Do not edit: change WANTED there and rerun.
import type { IconNode } from "./icon-node";

export const EXTRA_ICON_NAMES = [${WANTED.map((name) => `"${name}"`).join(", ")}] as const;
export type ExtraIconName = (typeof EXTRA_ICON_NAMES)[number];

export const EXTRA_ICONS: Record<ExtraIconName, readonly IconNode[]> = {
${entries.join("\n")}
};
`;
const target = join(import.meta.dir, "..", "src", "icons-extra.ts");
await Bun.write(target, out);
process.stdout.write(`${WANTED.length} icons -> ${target}\n`);
