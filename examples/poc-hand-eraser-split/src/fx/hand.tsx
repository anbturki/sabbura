import React from "react";
import { Easing } from "remotion";
import type { Ink, Point } from "sabbura";
import type { FxPlan, LaneStroke } from "./plan";
import { clamp01, pointOn, progressOf } from "./timing";

export type HandPose = { x: number; y: number; angle: number; lift: number; color: Ink };

const SECONDS = { enter: 0.6, exit: 0.5, leaveAfter: 1.2, move: 0.45, liftRamp: 0.12 } as const;
const OFFSTAGE = 1300;
const LIFT_OFFSET: Point = [10, -18];
const LIFT_SCALE = 0.06;
const MIN_ANGLE = 0.62;
const MAX_ANGLE = 1.12;
const MOVE_EASE = Easing.inOut(Easing.cubic);

/** The forearm pivots from an elbow below and right of the tip, so the hand leans more upright on the left of the board. */
const armAngle = (x: number, y: number) => {
  const elbowX = x + 620 - (x - 960) * 0.18;
  const elbowY = 1650;
  return Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, Math.atan2(elbowY - y, elbowX - x)));
};

const startOf = (s: LaneStroke) => pointOn(s.d, 0);
const endOf = (s: LaneStroke) => pointOn(s.d, s.length);
const offstage = ([x, y]: Point): Point => {
  const a = armAngle(x, y);
  return [x + OFFSTAGE * Math.cos(a), y + OFFSTAGE * Math.sin(a)];
};
const lerp = (from: Point, to: Point, t: number): Point => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];

const pose = ([x, y]: Point, lift: number, color: Ink): HandPose => ({ x, y, angle: armAngle(x, y), lift, color });

const travel = (from: Point, to: Point, frame: number, start: number, frames: number, lift: number, color: Ink) =>
  pose(lerp(from, to, MOVE_EASE(clamp01((frame - start) / Math.max(frames, 1)))), lift, color);

/** Where one lane's hand is at `frame`: on the ink tip while drawing, lifted and travelling between strokes, off the board during long rests. */
export const handPose = (strokes: LaneStroke[], frame: number, fps: number): HandPose | null => {
  const nextIndex = strokes.findIndex((s) => s.end > frame);
  const next = nextIndex === -1 ? undefined : strokes[nextIndex];
  const prev = nextIndex === -1 ? strokes[strokes.length - 1] : strokes[nextIndex - 1];

  if (next && frame >= next.start) {
    return pose(pointOn(next.d, next.length * progressOf(frame, next.start, next.end)), 0, next.color);
  }
  if (!prev && !next) return null;
  if (!prev && next) {
    const enter = SECONDS.enter * fps;
    if (frame < next.start - enter) return null;
    const to = startOf(next);
    return travel(offstage(to), to, frame, next.start - enter, enter, 1, next.color);
  }
  if (prev && !next) {
    const from = endOf(prev);
    const exit = SECONDS.exit * fps;
    if (frame > prev.end + exit) return null;
    return travel(from, offstage(from), frame, prev.end, exit, 1, prev.color);
  }
  if (!prev || !next) return null;

  const gap = next.start - prev.end;
  const from = endOf(prev);
  const to = startOf(next);
  if (gap > SECONDS.leaveAfter * fps) {
    const exit = SECONDS.exit * fps;
    const enter = SECONDS.enter * fps;
    if (frame <= prev.end + exit) return travel(from, offstage(from), frame, prev.end, exit, 1, prev.color);
    if (frame >= next.start - enter) return travel(offstage(to), to, frame, next.start - enter, enter, 1, next.color);
    return null;
  }
  const lift = clamp01(Math.min(frame - prev.end, next.start - frame) / (SECONDS.liftRamp * fps));
  return travel(from, to, frame, prev.end, Math.min(gap, SECONDS.move * fps), lift, next.color);
};

const SKIN = "#E7B48E";
const SKIN_SHADE = "#C98F6A";
const OUTLINE = "#5A3A28";
const SLEEVE = "#34466B";
const SLEEVE_EDGE = "#22304D";
const CUFF = "#E9E6DC";
const MARKER_BODY = "#ECECE6";
const MARKER_COLLAR = "#4A4A4A";

const Finger: React.FC<{ from: Point; to: Point; width: number }> = ({ from, to, width }) => (
  <>
    <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={OUTLINE} strokeWidth={width + 6} strokeLinecap="round" />
    <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={SKIN} strokeWidth={width} strokeLinecap="round" />
  </>
);

/** A flat, stylised right hand holding a marker. Local frame: tip at the origin, marker running along +x into the fist. */
const HandArt: React.FC<{ color: Ink }> = ({ color }) => (
  <>
    <rect x={330} y={-70} width={1400} height={150} rx={30} fill={SLEEVE} stroke={SLEEVE_EDGE} strokeWidth={4} />
    <rect x={318} y={-74} width={34} height={158} rx={10} fill={CUFF} stroke={OUTLINE} strokeWidth={3} />
    <path d="M 210 -52 L 330 -60 L 330 70 L 215 62 Z" fill={SKIN} stroke={OUTLINE} strokeWidth={3} strokeLinejoin="round" />
    <path d="M 0 0 L 24 -10 L 24 10 Z" fill={color} stroke={OUTLINE} strokeWidth={2} strokeLinejoin="round" />
    <rect x={22} y={-12} width={16} height={24} rx={3} fill={MARKER_COLLAR} />
    <rect x={36} y={-14} width={200} height={28} rx={8} fill={MARKER_BODY} stroke={OUTLINE} strokeWidth={2.5} />
    <rect x={60} y={-14} width={26} height={28} fill={color} />
    <path
      d="M 128 -48 C 175 -82 262 -70 280 -8 C 292 48 236 86 172 76 C 132 70 104 40 112 6 C 116 -16 120 -36 128 -48 Z"
      fill={SKIN}
      stroke={OUTLINE}
      strokeWidth={3}
      strokeLinejoin="round"
    />
    <path d="M 196 -54 C 214 -40 224 -22 226 -6 M 236 -46 C 252 -30 258 -14 258 2" fill="none" stroke={SKIN_SHADE} strokeWidth={4} strokeLinecap="round" />
    <Finger from={[96, -22]} to={[196, -42]} width={30} />
    <Finger from={[104, 20]} to={[196, 52]} width={30} />
    <path d="M 150 30 C 168 40 186 44 204 44" fill="none" stroke={SKIN_SHADE} strokeWidth={3} strokeLinecap="round" />
  </>
);

export const Hand: React.FC<{ pose: HandPose }> = ({ pose: p }) => {
  const x = p.x + LIFT_OFFSET[0] * p.lift;
  const y = p.y + LIFT_OFFSET[1] * p.lift;
  const degrees = (p.angle * 180) / Math.PI;
  return (
    <g transform={`translate(${x} ${y}) rotate(${degrees}) scale(${1 + LIFT_SCALE * p.lift})`}>
      <HandArt color={p.color} />
    </g>
  );
};

const lanesCache = new WeakMap<FxPlan, LaneStroke[][]>();
const strokesByLane = (plan: FxPlan) => {
  const cached = lanesCache.get(plan);
  if (cached) return cached;
  const lanes = Array.from({ length: plan.lanes }, (_, lane) => plan.strokes.filter((s) => s.lane === lane));
  lanesCache.set(plan, lanes);
  return lanes;
};

/** One hand per lane, each following only its own strokes. */
export const Hands: React.FC<{ plan: FxPlan; frame: number; fps: number }> = ({ plan, frame, fps }) => (
  <>
    {strokesByLane(plan).map((strokes, lane) => {
      const p = handPose(strokes, frame, fps);
      return p ? <Hand key={lane} pose={p} /> : null;
    })}
  </>
);
