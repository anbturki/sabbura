import { getBoundingBox, getPointAtLength } from "@remotion/paths";
import React, { useId, useMemo } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { cameraViewAt, visibleRegion, viewBoxOf, type Camera, type Region } from "./camera";
import { markFrame, type Marks, type Plan, type TimedStroke, type TimedTravel } from "./schedule";
import { BLACK_BOARD, BOARD_COLORS } from "./palette";
import { GLOW, MARCH, type StrokeMotion } from "./stroke";

export const PEN_EASE = Easing.inOut(Easing.sin);
const REVEAL_NIB = 4;
const PACKET_RADIUS = 11;
/** Masks cover the whole canvas: the default mask region is relative to the frame, so ink far out on a canvas would be clipped. */
const MASK_REGION = { x: -20000, y: -20000, width: 60000, height: 60000 } as const;
const GRID_STEP = 60;
const GRID_OPACITY = 0.07;
/** The grid fades out as the camera zooms out, before its lines crowd into a texture. */
const GRID_FADE: [number, number] = [0.3, 0.7];
const GLOW_RAMP_SECONDS = 0.4;
/** Strokes this far outside the view (board px) are still rendered, so nothing pops in at the frame edge. */
const CULL_MARGIN = 200;

const progressOf = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, Math.max(end, start + 0.01)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: PEN_EASE,
  });

const dashOf = (stroke: TimedStroke, progress: number) => ({
  strokeDasharray: `${stroke.length} ${stroke.length + 2}`,
  strokeDashoffset: stroke.length * (1 - progress),
});

type InkProps = { stroke: TimedStroke; frame: number; id: string };
type MotionContext = { fps: number; marks: Marks };

/** A filled shape uncovered by the stroke used as a brush mask. */
const Reveal: React.FC<{ stroke: TimedStroke; fill: string; progress: number; id: string }> = ({ stroke, fill, progress, id }) => (
  <>
    <mask id={id} maskUnits="userSpaceOnUse" {...MASK_REGION}>
      <path d={stroke.d} fill="none" stroke="#FFFFFF" strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" {...dashOf(stroke, progress)} />
    </mask>
    <path d={fill} fill={stroke.color} mask={`url(#${id})`} />
  </>
);

const PenPath: React.FC<{ stroke: TimedStroke; progress: number; width?: number; opacity?: number; filter?: string }> = ({
  stroke,
  progress,
  width,
  opacity,
  filter,
}) => (
  <path
    d={stroke.d}
    fill="none"
    stroke={stroke.color}
    strokeWidth={width ?? stroke.width}
    strokeLinecap="round"
    strokeLinejoin="round"
    opacity={opacity}
    filter={filter}
    {...dashOf(stroke, progress)}
  />
);

/** Dashes that keep flowing toward the stroke's end; while the pen draws, a mask of the pen's reveal shows them. */
const Marching: React.FC<InkProps & { fx: Extract<StrokeMotion, { kind: typeof MARCH }>; fps: number }> = ({ stroke, frame, id, fx, fps }) => {
  const drawing = frame < stroke.end;
  return (
    <>
      {drawing ? (
        <mask id={id} maskUnits="userSpaceOnUse" {...MASK_REGION}>
          <path d={stroke.d} fill="none" stroke="#FFFFFF" strokeWidth={stroke.width + 8} strokeLinecap="round" {...dashOf(stroke, progressOf(frame, stroke.start, stroke.end))} />
        </mask>
      ) : null}
      <path
        d={stroke.d}
        fill="none"
        stroke={stroke.color}
        strokeWidth={stroke.width}
        strokeLinecap="round"
        strokeDasharray={`${fx.dash} ${fx.gap}`}
        strokeDashoffset={(-frame / fps) * fx.speed}
        mask={drawing ? `url(#${id})` : undefined}
      />
    </>
  );
};

const windowAmount = (frame: number, fps: number, from: number, until: number | undefined) => {
  const ramp = GLOW_RAMP_SECONDS * fps;
  const on = interpolate(frame, [from, from + ramp], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (until === undefined) return on;
  return on * interpolate(frame, [until, until + ramp], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
};

/** Glows and swells softly between two marks, like a machine that is busy. */
const Glowing: React.FC<InkProps & { fx: Extract<StrokeMotion, { kind: typeof GLOW }>; ctx: MotionContext }> = ({ stroke, frame, fx, ctx }) => {
  const progress = progressOf(frame, stroke.start, stroke.end);
  const until = fx.until === undefined ? undefined : markFrame(ctx.marks, fx.until);
  const amount = frame < stroke.end ? 0 : windowAmount(frame, ctx.fps, markFrame(ctx.marks, fx.from), until);
  const swell = amount * (0.5 - 0.5 * Math.cos((2 * Math.PI * frame) / (fx.period * ctx.fps)));
  return (
    <>
      {amount > 0.01 ? <PenPath stroke={stroke} progress={progress} width={stroke.width * 3} opacity={0.2 + 0.45 * swell} filter="url(#motion-glow)" /> : null}
      <PenPath stroke={stroke} progress={progress} width={stroke.width * (1 + 0.15 * swell)} />
    </>
  );
};

const Ink: React.FC<InkProps & { ctx: MotionContext }> = ({ stroke, frame, id, ctx }) => {
  if (frame < stroke.start) return null;
  const progress = progressOf(frame, stroke.start, stroke.end);
  if (stroke.fill !== undefined) return <Reveal stroke={stroke} fill={stroke.fill} progress={progress} id={id} />;
  if (stroke.motion === undefined) return <PenPath stroke={stroke} progress={progress} />;
  switch (stroke.motion.kind) {
    case MARCH:
      return <Marching stroke={stroke} frame={frame} id={id} fx={stroke.motion} fps={ctx.fps} />;
    case GLOW:
      return <Glowing stroke={stroke} frame={frame} id={id} fx={stroke.motion} ctx={ctx} />;
  }
};

const Nib: React.FC<{ stroke: TimedStroke; frame: number; zoom: number }> = ({ stroke, frame, zoom }) => {
  const at = getPointAtLength(stroke.d, stroke.length * progressOf(frame, stroke.start, stroke.end));
  if (!at) return null;
  const r = stroke.fill === undefined ? stroke.width * 0.9 : REVEAL_NIB / zoom;
  return <circle cx={at.x} cy={at.y} r={r} fill="#FFFFFF" opacity={0.85} filter="url(#nib-glow)" />;
};

const Packet: React.FC<{ travel: TimedTravel; frame: number; zoom: number }> = ({ travel, frame, zoom }) => {
  if (frame < travel.start || frame > travel.end) return null;
  const progress = progressOf(frame, travel.start, travel.end);
  const at = getPointAtLength(travel.path, travel.length * progress);
  if (!at) return null;
  const opacity = interpolate(progress, [0, 0.08, 0.92, 1], [0, 1, 1, 0]);
  return <circle cx={at.x} cy={at.y} r={PACKET_RADIUS / zoom} fill={travel.color} opacity={opacity} filter="url(#packet-glow)" />;
};

/** Faint graph-paper squares fixed to the board, so they move with the camera. */
const Grid: React.FC<{ region: Region; zoom: number }> = ({ region, zoom }) => {
  const opacity = GRID_OPACITY * interpolate(zoom, GRID_FADE, [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (opacity <= 0) return null;
  return (
    <>
      <pattern id="board-grid" width={GRID_STEP} height={GRID_STEP} patternUnits="userSpaceOnUse">
        <path d={`M ${GRID_STEP} 0 L 0 0 0 ${GRID_STEP}`} fill="none" stroke="#FFFFFF" strokeWidth={1 / zoom} />
      </pattern>
      <rect x={region.x} y={region.y} width={region.w} height={region.h} fill="url(#board-grid)" opacity={opacity} />
    </>
  );
};

type Box = { x1: number; y1: number; x2: number; y2: number };

const overlaps = (box: Box, view: Region) =>
  box.x2 >= view.x - CULL_MARGIN && box.x1 <= view.x + view.w + CULL_MARGIN && box.y2 >= view.y - CULL_MARGIN && box.y1 <= view.y + view.h + CULL_MARGIN;

const FIXED: Camera = { x: 0, y: 0, zoom: 1 };

/**
 * A board on which the plan's strokes are written in order, one pen at a time. A plan made with a
 * canvas is seen through its camera; `grid` adds faint squares to the board.
 */
export const Board: React.FC<{ plan: Plan; showNib?: boolean; grid?: boolean; color?: string }> = ({
  plan,
  showNib = true,
  grid = false,
  color = BOARD_COLORS[BLACK_BOARD],
}) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const id = useId().replace(/:/g, "");
  const size = { w: width, h: height };
  const camera = plan.initial ? cameraViewAt(plan.camera ?? [], plan.initial, frame, size) : { ...FIXED, x: width / 2, y: height / 2 };
  const view = visibleRegion(camera, size);
  const boxes = useMemo(() => (plan.initial ? plan.strokes.map((stroke) => getBoundingBox(stroke.d)) : undefined), [plan]);
  const ctx: MotionContext = { fps, marks: plan.marks ?? {} };
  const active = plan.strokes.find((stroke) => frame >= stroke.start && frame < stroke.end);
  const board = plan.board ?? size;
  return (
    <AbsoluteFill style={{ backgroundColor: color }}>
      <svg width={width} height={height} viewBox={viewBoxOf(camera, size)}>
        <defs>
          <filter id="nib-glow" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation={3 / camera.zoom} />
          </filter>
          <filter id="packet-glow" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation={2 / camera.zoom} result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="motion-glow" filterUnits="userSpaceOnUse" {...MASK_REGION}>
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        {grid ? <Grid region={{ x: 0, y: 0, w: board.w, h: board.h }} zoom={camera.zoom} /> : null}
        {plan.strokes.map((stroke, i) => {
          const box = boxes?.[i];
          if (box && !overlaps(box, view)) return null;
          return <Ink key={i} stroke={stroke} frame={frame} id={`${id}-ink-${i}`} ctx={ctx} />;
        })}
        {plan.travels.map((travel, i) => (
          <Packet key={i} travel={travel} frame={frame} zoom={camera.zoom} />
        ))}
        {showNib && active ? <Nib stroke={active} frame={frame} zoom={camera.zoom} /> : null}
      </svg>
    </AbsoluteFill>
  );
};
