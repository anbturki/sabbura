import { toStrokes, type Stroke } from "sabbura";
import rough from "roughjs";
import type { Options } from "roughjs/bin/core";
import { ROLE_INK, type Role } from "./roles";

export const FX_STEP_KINDS = ["fill"] as const;
export type FxStepKind = (typeof FX_STEP_KINDS)[number];
const [FILL] = FX_STEP_KINDS;

/** Mirrors roughjs `fillStyle` names; "solid" is a flat shape, the rest are pen strokes. */
export const FILL_STYLES = ["hachure", "cross-hatch", "zigzag", "solid"] as const;
export type FillStyle = (typeof FILL_STYLES)[number];
export const [HACHURE, CROSS_HATCH, ZIGZAG, SOLID] = FILL_STYLES;

export type FillStep = {
  kind: typeof FILL;
  /** A closed SVG path; the fill stays inside it. */
  area: string;
  role: Role;
  style?: FillStyle;
  seconds: number;
  gap?: number;
};

export const fill = (area: string, role: Role, options: { style?: FillStyle; seconds?: number; gap?: number } = {}): FillStep => ({
  kind: FILL,
  area,
  role,
  style: options.style,
  seconds: options.seconds ?? 0.9,
  gap: options.gap ?? 0.1,
});

export const isFill = (step: { kind: string }): step is FillStep => step.kind === FILL;

export const rectArea = (r: { x: number; y: number; w: number; h: number }, inset = 0): string => {
  const x1 = r.x + inset;
  const y1 = r.y + inset;
  const x2 = r.x + r.w - inset;
  const y2 = r.y + r.h - inset;
  return `M ${x1} ${y1} L ${x2} ${y1} L ${x2} ${y2} L ${x1} ${y2} Z`;
};

/** The side view of a cylinder: top rim arc, both sides, bottom arc. */
export const cylinderArea = (r: { x: number; y: number; w: number; h: number }): string => {
  const rim = r.h * 0.18;
  const top = r.y + rim / 2;
  const bottom = r.y + r.h - rim / 2;
  const rx = r.w / 2;
  const ry = rim / 2;
  return `M ${r.x} ${top} A ${rx} ${ry} 0 0 1 ${r.x + r.w} ${top} L ${r.x + r.w} ${bottom} A ${rx} ${ry} 0 0 1 ${r.x} ${bottom} Z`;
};

export type FillLook = { style: FillStyle; gap: number; width: number; roughness: number };

// Fixed seed for the same reason as the engine's ROUGH: parallel render tabs must agree.
const FILL_SEED = 11;
const generator = rough.generator();

const optionsFor = (look: FillLook, style: FillStyle): Options => ({
  seed: FILL_SEED,
  roughness: look.roughness,
  stroke: "none",
  fill: "#000",
  fillStyle: style,
  hachureGap: look.gap,
  fillWeight: look.width,
  hachureAngle: -41,
  disableMultiStroke: true,
  disableMultiStrokeFill: true,
});

export type FillShape = { solid: string | null; strokes: Stroke[] };

/** Pattern styles become strokes in the step's role colour; "solid" becomes one shape to wipe in. */
export const fillShape = (step: FillStep, look: FillLook): FillShape => {
  const style = step.style ?? look.style;
  const paths = generator.toPaths(generator.path(step.area, optionsFor(look, style)));
  if (style === SOLID) return { solid: paths.map((p) => p.d).join(" "), strokes: [] };
  const pen = { color: ROLE_INK[step.role], width: look.width };
  return { solid: null, strokes: paths.flatMap((p) => toStrokes(p.d, pen)) };
};
