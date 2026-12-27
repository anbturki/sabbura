import React from "react";
import { interpolate } from "remotion";
import { CENTER, INK, LEFT, RIGHT, textWidth, toStrokes, type Align, type FontName, type Ink } from "sabbura";
import { PenPath } from "./ink";
import type { TimedDim } from "./plan";
import { MARKER, type Fade, type FxContext, type FxStroke, type StrokeFx, type TimedFxStroke } from "./types";

const FADE_SECONDS = 0.5;
const DIM_SECONDS = 0.45;
const DIM_DEPTH = 0.72;
const DIM_FEATHER = 30;

const ALIGN_SHIFT: Record<Align, number> = { [LEFT]: 0, [CENTER]: 0.5, [RIGHT]: 1 };

export type TextSpan = { text: string; x: number; baseline: number; size: number; align?: Align; font?: FontName };

/** Left and right edges of a line written with `write()` using the same options. */
export const spanOf = ({ text, x, size, align = LEFT, font }: TextSpan) => {
  const width = textWidth(text, size, font);
  const left = x - width * ALIGN_SHIFT[align];
  return { x1: left, x2: left + width };
};

/** A wide translucent chisel-tip stroke swiped left to right across written text. */
export const highlighter = (span: TextSpan, color: Ink = INK.yellow, opacity = 0.5): FxStroke[] => {
  const { x1, x2 } = spanOf(span);
  const mid = span.baseline - span.size * 0.42;
  const pad = span.size * 0.35;
  const d = `M ${x1 - pad} ${mid + 3} Q ${(x1 + x2) / 2} ${mid - 3} ${x2 + pad} ${mid - 1}`;
  return toStrokes(d, { color, width: span.size * 1.25 }).map((stroke) => ({ ...stroke, fx: { kind: MARKER, opacity } }));
};

/** Mark strokes as temporary: they fade out a beat after they are drawn, or at a mark. */
export const fadeOut = (strokes: FxStroke[], fade: Fade): FxStroke[] => strokes.map((stroke) => ({ ...stroke, fade }));

export const fadeOpacity = (stroke: TimedFxStroke, frame: number, fps: number) => {
  if (stroke.fadeAt === undefined) return 1;
  return interpolate(frame, [stroke.fadeAt, stroke.fadeAt + FADE_SECONDS * fps], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
};

/** Screen blending keeps written ink bright under the band and tints only the board, like a real highlighter on dark paper. */
export const MarkerPath: React.FC<{
  stroke: TimedFxStroke;
  ctx: FxContext;
  opacity: number;
  fx: Extract<StrokeFx, { kind: typeof MARKER }>;
}> = ({ stroke, ctx, opacity, fx }) => (
  <PenPath stroke={stroke} frame={ctx.frame} opacity={fx.opacity * opacity} linecap="butt" style={{ mixBlendMode: "screen" }} />
);

export const DimLayer: React.FC<{ dims: TimedDim[]; ctx: FxContext; board: string }> = ({ dims, ctx, board }) => (
  <>
    {dims.map((dim, i) => {
      const ramp = DIM_SECONDS * ctx.fps;
      const amount = interpolate(ctx.frame, [dim.start, dim.start + ramp, dim.end, dim.end + ramp], [0, 1, 1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });
      if (amount <= 0) return null;
      const id = `fx-dim-${i}`;
      const { x, y, w, h } = dim.focus;
      return (
        <g key={id}>
          <mask id={id} maskUnits="userSpaceOnUse" x={-5000} y={-5000} width={10000} height={10000}>
            <rect x={-5000} y={-5000} width={10000} height={10000} fill="#FFFFFF" />
            <rect x={x} y={y} width={w} height={h} rx={DIM_FEATHER} fill="#000000" filter="url(#fx-feather)" />
          </mask>
          <rect x={-5000} y={-5000} width={10000} height={10000} fill={board} opacity={DIM_DEPTH * amount} mask={`url(#${id})`} />
        </g>
      );
    })}
  </>
);
