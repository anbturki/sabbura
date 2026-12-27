import { getPointAtLength } from "@remotion/paths";
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { cameraAt, viewBoxOf } from "./camera";
import type { CanvasPlan } from "./canvas-plan";

type TimedStroke = CanvasPlan["strokes"][number];
type TimedTravel = CanvasPlan["travels"][number];

const BOARD = "#050505";
const GRID_DOT = "#FFFFFF";
const GRID_OPACITY = 0.07;
const GRID_STEP = 120;
const PEN_EASE = Easing.inOut(Easing.sin);
/** Screen pixels, so a dot reads the same in the overview and inside a zoomed box. */
const PACKET_RADIUS = 11;
const GRID_DOT_RADIUS = 1.6;

const progressOf = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, Math.max(end, start + 0.01)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: PEN_EASE,
  });

const Ink: React.FC<{ stroke: TimedStroke; frame: number }> = ({ stroke, frame }) => {
  if (frame < stroke.start) return null;
  const progress = progressOf(frame, stroke.start, stroke.end);
  return (
    <path
      d={stroke.d}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={`${stroke.length} ${stroke.length + 2}`}
      strokeDashoffset={stroke.length * (1 - progress)}
    />
  );
};

const Nib: React.FC<{ stroke: TimedStroke; frame: number; zoom: number }> = ({ stroke, frame, zoom }) => {
  const at = getPointAtLength(stroke.d, stroke.length * progressOf(frame, stroke.start, stroke.end));
  if (!at) return null;
  return <circle cx={at.x} cy={at.y} r={4 / zoom} fill="#FFFFFF" opacity={0.85} filter="url(#nib-glow)" />;
};

const Packet: React.FC<{ travel: TimedTravel; frame: number; zoom: number }> = ({ travel, frame, zoom }) => {
  if (frame < travel.start || frame > travel.end) return null;
  const progress = progressOf(frame, travel.start, travel.end);
  const at = getPointAtLength(travel.path, travel.length * progress);
  if (!at) return null;
  const opacity = interpolate(progress, [0, 0.08, 0.92, 1], [0, 1, 1, 0]);
  return <circle cx={at.x} cy={at.y} r={PACKET_RADIUS / zoom} fill={travel.color} opacity={opacity} filter="url(#packet-glow)" />;
};

/** The engine's black board, seen through a camera: the SVG viewBox is the camera's view of a larger board. */
export const CanvasBoard: React.FC<{ plan: CanvasPlan; showNib?: boolean; grid?: boolean }> = ({ plan, showNib = true, grid = true }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const size = { w: width, h: height };
  const camera = cameraAt(plan.camera, plan.initial, frame, size);
  const active = plan.strokes.find((stroke) => frame >= stroke.start && frame < stroke.end);
  return (
    <AbsoluteFill style={{ backgroundColor: BOARD }}>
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
          <pattern id="grid" width={GRID_STEP} height={GRID_STEP} patternUnits="userSpaceOnUse">
            <circle cx={GRID_STEP / 2} cy={GRID_STEP / 2} r={GRID_DOT_RADIUS / camera.zoom} fill={GRID_DOT} opacity={GRID_OPACITY} />
          </pattern>
        </defs>
        {grid ? <rect x={0} y={0} width={plan.board.w} height={plan.board.h} fill="url(#grid)" /> : null}
        {plan.strokes.map((stroke, i) => (
          <Ink key={i} stroke={stroke} frame={frame} />
        ))}
        {plan.travels.map((travel, i) => (
          <Packet key={i} travel={travel} frame={frame} zoom={camera.zoom} />
        ))}
        {showNib && active ? <Nib stroke={active} frame={frame} zoom={camera.zoom} /> : null}
      </svg>
    </AbsoluteFill>
  );
};
