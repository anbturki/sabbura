import { getLength, getTangentAtLength } from "@remotion/paths";
import React from "react";
import { Easing } from "remotion";
import { ERASE } from "./kinds";
import { pointOn, progressOf } from "./timing";

export type EraserSize = { w: number; h: number };
export type Area = { x: number; y: number; w: number; h: number };

export const ERASER: EraserSize = { w: 170, h: 70 };

export type EraseStep = { kind: typeof ERASE; path: string; size: EraserSize; seconds: number; gap?: number };
export type TimedErase = { path: string; length: number; size: EraserSize; start: number; end: number };

/** Sweeps an eraser along `path`; ink drawn before the sweep starts disappears under it. */
export const erase = (path: string, seconds = 2, size = ERASER, gap = 0.2): EraseStep => ({ kind: ERASE, path, size, seconds, gap });

/** A back-and-forth sweep covering `area`, one row per eraser height (with overlap so no stripes survive). */
export const wipePath = (area: Area, size = ERASER, overlap = 0.8): string => {
  const left = area.x + size.h / 2;
  const right = area.x + area.w - size.h / 2;
  const step = size.h * overlap;
  const rows = Math.max(1, Math.ceil((area.h - size.h) / step) + 1);
  const ys = Array.from({ length: rows }, (_, i) => Math.min(area.y + size.h / 2 + i * step, area.y + area.h - size.h / 2));
  return ys.map((y, i) => `${i === 0 ? "M" : "L"} ${i % 2 === 0 ? left : right} ${y} L ${i % 2 === 0 ? right : left} ${y}`).join(" ");
};

const SWEEP_EASE = Easing.inOut(Easing.quad);
const SMUDGE_OPACITY = 0.1;
const SMUDGE_BLUR = 9;
const TILT_DEGREES = 7;

export const sweepProgress = (sweep: TimedErase, frame: number) => progressOf(frame, sweep.start, sweep.end, SWEEP_EASE);

const maskId = (i: number) => `erase-${i}`;
const smudgeMaskId = (i: number) => `smudge-${i}`;
export const eraseMaskUrl = (i: number) => `url(#${maskId(i)})`;
export const smudgeMaskUrl = (i: number) => `url(#${smudgeMaskId(i)})`;
export const SMUDGE_FILTER = "erase-smudge";

const Swath: React.FC<{ sweep: TimedErase; frame: number; color: string }> = ({ sweep, frame, color }) => (
  <path
    d={sweep.path}
    fill="none"
    stroke={color}
    strokeWidth={sweep.size.h}
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeDasharray={`${sweep.length} ${sweep.length + 2}`}
    strokeDashoffset={sweep.length * (1 - sweepProgress(sweep, frame))}
  />
);

/** One mask hides what a sweep has covered so far; its inverse shows only that part, for the smudge. */
export const EraseDefs: React.FC<{ erases: TimedErase[]; frame: number; width: number; height: number }> = ({ erases, frame, width, height }) => (
  <>
    <filter id={SMUDGE_FILTER} x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation={SMUDGE_BLUR} />
    </filter>
    {erases.map((sweep, i) => (
      <React.Fragment key={i}>
        <mask id={maskId(i)} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
          <rect width={width} height={height} fill="#FFFFFF" />
          {frame >= sweep.start ? <Swath sweep={sweep} frame={frame} color="#000000" /> : null}
        </mask>
        <mask id={smudgeMaskId(i)} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
          <rect width={width} height={height} fill="#000000" />
          {frame >= sweep.start ? <Swath sweep={sweep} frame={frame} color="#FFFFFF" /> : null}
        </mask>
      </React.Fragment>
    ))}
  </>
);

/** Ink that was wiped, redrawn faint and blurred under the sweep. */
export const Smudge: React.FC<{ index: number; children: React.ReactNode }> = ({ index, children }) => (
  <g mask={smudgeMaskUrl(index)} opacity={SMUDGE_OPACITY} filter={`url(#${SMUDGE_FILTER})`}>
    {children}
  </g>
);

const BODY = "#3E6FB0";
const BODY_EDGE = "#2A4E80";
const FELT = "#D8D2C4";
const FELT_SHADE = "#B9B2A2";
const GRIP = "#2F5891";

/** A felt board eraser riding the sweep, tilted a little into the direction it moves. */
export const Eraser: React.FC<{ sweep: TimedErase; frame: number }> = ({ sweep, frame }) => {
  if (frame < sweep.start || frame > sweep.end) return null;
  const at = sweep.length * sweepProgress(sweep, frame);
  const [x, y] = pointOn(sweep.path, at);
  const tilt = TILT_DEGREES * (getTangentAtLength(sweep.path, at)?.x ?? 0);
  const { w, h } = sweep.size;
  const felt = h * 0.3;
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h - felt} rx={14} fill={BODY} stroke={BODY_EDGE} strokeWidth={3} />
      <rect x={-w / 2 + 18} y={-h / 2 + 10} width={w - 36} height={(h - felt) * 0.35} rx={8} fill={GRIP} />
      <rect x={-w / 2} y={h / 2 - felt} width={w} height={felt} rx={6} fill={FELT} stroke={FELT_SHADE} strokeWidth={2} />
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={-w / 2 + w * f} y1={h / 2 - felt + 4} x2={-w / 2 + w * f} y2={h / 2 - 4} stroke={FELT_SHADE} strokeWidth={2} />
      ))}
    </g>
  );
};

export const timeErase = (step: EraseStep, startFrame: number, fps: number): TimedErase => {
  const start = startFrame + (step.gap ?? 0) * fps;
  return { path: step.path, length: getLength(step.path), size: step.size, start, end: start + step.seconds * fps };
};
