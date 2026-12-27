import React from "react";
import { Easing, interpolate } from "remotion";
import type { TimedStroke } from "./types";

/** Same easing as the engine's Board, so fx strokes and plain strokes move the pen alike. */
const PEN_EASE = Easing.inOut(Easing.sin);

export const progressOf = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, Math.max(end, start + 0.01)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: PEN_EASE,
  });

/** Pen speed in px per frame at `frame`: the derivative of the eased reveal. */
export const penSpeedOf = (stroke: TimedStroke, frame: number) => {
  const duration = Math.max(stroke.end - stroke.start, 0.01);
  const t = (frame - stroke.start) / duration;
  if (t < 0 || t > 1) return 0;
  return ((Math.PI / 2) * Math.sin(Math.PI * t) * stroke.length) / duration;
};

/** The engine's reveal: one dash as long as the stroke, slid in as the pen moves. */
export const revealProps = (stroke: TimedStroke, frame: number) => {
  const progress = progressOf(frame, stroke.start, stroke.end);
  return {
    strokeDasharray: `${stroke.length} ${stroke.length + 2}`,
    strokeDashoffset: stroke.length * (1 - progress),
  };
};

export const PenPath: React.FC<{
  stroke: TimedStroke;
  frame: number;
  color?: string;
  width?: number;
  opacity?: number;
  linecap?: "round" | "butt" | "square";
  style?: React.CSSProperties;
  filter?: string;
}> = ({ stroke, frame, color, width, opacity, linecap = "round", style, filter }) => {
  if (frame < stroke.start) return null;
  return (
    <path
      d={stroke.d}
      fill="none"
      stroke={color ?? stroke.color}
      strokeWidth={width ?? stroke.width}
      strokeLinecap={linecap}
      strokeLinejoin="round"
      opacity={opacity}
      style={style}
      filter={filter}
      {...revealProps(stroke, frame)}
    />
  );
};

/** Filters in user space: a straight line has a zero-height bounding box, which would clip a bbox-relative filter to nothing. */
export const FxDefs: React.FC<{ width: number; height: number }> = ({ width, height }) => (
  <defs>
    <filter id="fx-glow" filterUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
      <feGaussianBlur stdDeviation="6" />
    </filter>
    <filter id="fx-soft" filterUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
      <feGaussianBlur stdDeviation="2" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <filter id="fx-feather" filterUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
      <feGaussianBlur stdDeviation="12" />
    </filter>
  </defs>
);
