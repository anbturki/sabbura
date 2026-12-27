import React from "react";
import rough from "roughjs";
import { interpolate, random } from "remotion";
import { arrow, toStrokes, type Pen, type Point, type Stroke } from "sabbura";
import { PenPath } from "./ink";
import {
  BLINK,
  BREATHE,
  MARCH,
  markFrame,
  SPIN,
  type Drive,
  type FxContext,
  type FxStroke,
  type StrokeFx,
  type TimedFxStroke,
} from "./types";

const ROUGH = { seed: 7, roughness: 0.9, bowing: 1, disableMultiStroke: true };
const generator = rough.generator();
const RAMP_SECONDS = 0.4;
const ARROW_HEAD_STROKES = 2;

export const MARCH_DEFAULT = { dash: 16, gap: 13, speed: 34 } as const;

const tag = (strokes: Stroke[], fx: StrokeFx): FxStroke[] => strokes.map((stroke) => ({ ...stroke, fx }));

export const march = (strokes: Stroke[], options: Partial<typeof MARCH_DEFAULT> = {}): FxStroke[] =>
  tag(strokes, { kind: MARCH, ...MARCH_DEFAULT, ...options });

/** An arrow whose body is a dashed line that keeps flowing toward the head; the head stays solid. */
export const marchingArrow = (
  points: [Point, Point, ...Point[]],
  pen: Pen,
  headSize = 22,
  options: Partial<typeof MARCH_DEFAULT> = {},
): FxStroke[] => {
  const strokes = arrow(points, pen, headSize);
  const bodyEnd = strokes.length - ARROW_HEAD_STROKES;
  return [...march(strokes.slice(0, bodyEnd), options), ...strokes.slice(bodyEnd)];
};

/** Strokes that glow and swell softly while `drive` is on, like a machine that is busy. */
export const breathe = (strokes: Stroke[], drive: Drive, period = 1.6): FxStroke[] =>
  tag(strokes, { kind: BREATHE, drive, period });

/** A hand-drawn gear (toothed outline in one stroke, then the hub) that turns about its centre while `drive` is on. */
export const gear = (cx: number, cy: number, r: number, pen: Pen, drive?: Drive, teeth = 8, turnsPerSecond = 0.35): FxStroke[] => {
  const tooth = (Math.PI * 2) / teeth;
  const at = (radius: number, angle: number, n: number): Point => {
    const wobble = 1 + 0.035 * (random(`gear-${cx}-${cy}-${n}`) - 0.5);
    return [cx + radius * wobble * Math.cos(angle), cy + radius * wobble * Math.sin(angle)];
  };
  const outline = Array.from({ length: teeth }).flatMap((_, i): Point[] => {
    const a = i * tooth;
    return [at(r * 0.74, a, i * 4), at(r, a + tooth * 0.12, i * 4 + 1), at(r, a + tooth * 0.42, i * 4 + 2), at(r * 0.74, a + tooth * 0.54, i * 4 + 3)];
  });
  const [first, ...rest] = outline;
  const d = `M ${first?.[0]} ${first?.[1]} ${rest.map(([x, y]) => `L ${x} ${y}`).join(" ")} Z`;
  const hub = generator.toPaths(generator.ellipse(cx, cy, r * 0.62, r * 0.62, { ...ROUGH, roughness: 0.5 }));
  return tag(
    [...toStrokes(d, pen), ...hub.flatMap((info) => toStrokes(info.d, pen))],
    { kind: SPIN, cx, cy, turnsPerSecond, drive },
  );
};

/** A small filled dot that flashes once per period, like a status light. */
export const statusDot = (cx: number, cy: number, pen: Pen, period = 1.4): FxStroke[] =>
  tag(toStrokes(`M ${cx - 2} ${cy} a 2 2 0 1 0 4 0 a 2 2 0 1 0 -4 0`, { ...pen, width: Math.max(pen.width, 11) }), {
    kind: BLINK,
    period,
  });

export const driveAmount = (drive: Drive | undefined, ctx: FxContext, frame = ctx.frame) => {
  if (drive === undefined) return 1;
  if ("signal" in drive) {
    const signal = ctx.signals[drive.signal];
    if (!signal) throw new Error(`Unknown signal "${drive.signal}"`);
    return signal(frame);
  }
  const ramp = RAMP_SECONDS * ctx.fps;
  const from = markFrame(ctx.marks, drive.from);
  const on = interpolate(frame, [from, from + ramp], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (drive.until === undefined) return on;
  const until = markFrame(ctx.marks, drive.until);
  return on * interpolate(frame, [until, until + ramp], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
};

const wave = (frame: number, fps: number, period: number) => 0.5 - 0.5 * Math.cos((2 * Math.PI * frame) / (period * fps));

export type LiveProps = { stroke: TimedFxStroke; ctx: FxContext; id: string; opacity: number };

export const Marching: React.FC<LiveProps & { fx: Extract<StrokeFx, { kind: typeof MARCH }> }> = ({ stroke, ctx, id, opacity, fx }) => {
  const dashed = (
    <path
      d={stroke.d}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeDasharray={`${fx.dash} ${fx.gap}`}
      strokeDashoffset={(-ctx.frame / ctx.fps) * fx.speed}
      opacity={opacity}
      mask={ctx.frame < stroke.end ? `url(#${id})` : undefined}
    />
  );
  if (ctx.frame >= stroke.end) return dashed;
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x={-5000} y={-5000} width={10000} height={10000}>
        <PenPath stroke={stroke} frame={ctx.frame} color="#FFFFFF" width={stroke.width + 8} />
      </mask>
      {dashed}
    </>
  );
};

export const Breathing: React.FC<LiveProps & { fx: Extract<StrokeFx, { kind: typeof BREATHE }> }> = ({ stroke, ctx, opacity, fx }) => {
  const amount = ctx.frame < stroke.end ? 0 : driveAmount(fx.drive, ctx);
  const swell = amount * wave(ctx.frame, ctx.fps, fx.period);
  return (
    <g opacity={opacity}>
      {amount > 0.01 ? (
        <PenPath stroke={stroke} frame={ctx.frame} width={stroke.width * 2.4} opacity={0.15 + 0.4 * swell} filter="url(#fx-glow)" />
      ) : null}
      <PenPath stroke={stroke} frame={ctx.frame} width={stroke.width * (1 + 0.14 * swell)} />
    </g>
  );
};

export const Spinning: React.FC<LiveProps & { fx: Extract<StrokeFx, { kind: typeof SPIN }> }> = ({ stroke, ctx, opacity, fx }) => {
  let turned = 0;
  for (let f = Math.ceil(stroke.end); f <= ctx.frame; f++) turned += driveAmount(fx.drive, ctx, f);
  const angle = (turned * fx.turnsPerSecond * 360) / ctx.fps;
  return (
    <g transform={`rotate(${angle} ${fx.cx} ${fx.cy})`} opacity={opacity}>
      <PenPath stroke={stroke} frame={ctx.frame} />
    </g>
  );
};

export const Blinking: React.FC<LiveProps & { fx: Extract<StrokeFx, { kind: typeof BLINK }> }> = ({ stroke, ctx, opacity, fx }) => {
  const flash = ctx.frame < stroke.end ? 1 : Math.pow(1 - wave(ctx.frame - stroke.end, ctx.fps, fx.period), 6);
  return (
    <g opacity={opacity}>
      <PenPath stroke={stroke} frame={ctx.frame} width={stroke.width * 2.2} opacity={0.6 * flash} filter="url(#fx-glow)" />
      <PenPath stroke={stroke} frame={ctx.frame} opacity={0.45 + 0.55 * flash} />
    </g>
  );
};
