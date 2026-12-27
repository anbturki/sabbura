import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { EraseDefs, Eraser, eraseMaskUrl, Smudge } from "./erase";
import { Hands } from "./hand";
import type { FxPlan, LaneStroke } from "./plan";
import { pointOn, progressOf, type TimedTravel } from "./timing";

export const PEN_STYLES = ["hand", "nib", "none"] as const;
export type PenStyle = (typeof PEN_STYLES)[number];
const [HAND, NIB] = PEN_STYLES;

const BOARD = "#050505";

const Ink: React.FC<{ stroke: LaneStroke; frame: number }> = ({ stroke, frame }) => {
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

const Nib: React.FC<{ stroke: LaneStroke; frame: number }> = ({ stroke, frame }) => {
  const [x, y] = pointOn(stroke.d, stroke.length * progressOf(frame, stroke.start, stroke.end));
  return <circle cx={x} cy={y} r={stroke.width * 0.9} fill="#FFFFFF" opacity={0.85} filter="url(#nib-glow)" />;
};

const Packet: React.FC<{ travel: TimedTravel; frame: number }> = ({ travel, frame }) => {
  if (frame < travel.start || frame > travel.end) return null;
  const progress = progressOf(frame, travel.start, travel.end);
  const [x, y] = pointOn(travel.path, travel.length * progress);
  const opacity = interpolate(progress, [0, 0.08, 0.92, 1], [0, 1, 1, 0]);
  return <circle cx={x} cy={y} r={11} fill={travel.color} opacity={opacity} filter="url(#packet-glow)" />;
};

/** epochs[k] holds the strokes started after k sweeps began, so only later sweeps can wipe them. */
const epochsOf = (plan: FxPlan) => {
  const epochs: LaneStroke[][] = Array.from({ length: plan.erases.length + 1 }, () => []);
  for (const stroke of plan.strokes) {
    const before = plan.erases.filter((sweep) => sweep.start <= stroke.start).length;
    epochs[before]?.push(stroke);
  }
  return epochs;
};

const epochCache = new WeakMap<FxPlan, LaneStroke[][]>();
const cachedEpochs = (plan: FxPlan) => {
  const hit = epochCache.get(plan);
  if (hit) return hit;
  const epochs = epochsOf(plan);
  epochCache.set(plan, epochs);
  return epochs;
};

const InkGroup: React.FC<{ strokes: LaneStroke[]; frame: number }> = ({ strokes, frame }) => (
  <>
    {strokes.map((stroke, i) => (
      <Ink key={i} stroke={stroke} frame={frame} />
    ))}
  </>
);

/** Sweep k masks epochs 0..k, so the wrapping is built inside out. */
const MaskedInk: React.FC<{ plan: FxPlan; frame: number }> = ({ plan, frame }) => {
  const epochs = cachedEpochs(plan);
  let layer: React.ReactNode = null;
  plan.erases.forEach((_, k) => {
    layer = (
      <g mask={eraseMaskUrl(k)}>
        {layer}
        <InkGroup strokes={epochs[k] ?? []} frame={frame} />
      </g>
    );
  });
  return (
    <>
      {layer}
      <InkGroup strokes={epochs[plan.erases.length] ?? []} frame={frame} />
    </>
  );
};

const Smudges: React.FC<{ plan: FxPlan; frame: number }> = ({ plan, frame }) => {
  const epochs = cachedEpochs(plan);
  return (
    <>
      {plan.erases.map((sweep, k) =>
        frame < sweep.start ? null : (
          <Smudge key={k} index={k}>
            <InkGroup strokes={epochs.slice(0, k + 1).flat()} frame={frame} />
          </Smudge>
        ),
      )}
    </>
  );
};

/** The engine Board plus erase sweeps, parallel lanes and a hand per lane. */
export const FxBoard: React.FC<{ plan: FxPlan; pen?: PenStyle }> = ({ plan, pen = HAND }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const active = plan.strokes.filter((stroke) => frame >= stroke.start && frame < stroke.end);
  return (
    <AbsoluteFill style={{ backgroundColor: BOARD }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <filter id="nib-glow" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <filter id="packet-glow" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <EraseDefs erases={plan.erases} frame={frame} width={width} height={height} />
        </defs>
        <Smudges plan={plan} frame={frame} />
        <MaskedInk plan={plan} frame={frame} />
        {plan.travels.map((travel, i) => (
          <Packet key={i} travel={travel} frame={frame} />
        ))}
        {plan.erases.map((sweep, i) => (
          <Eraser key={i} sweep={sweep} frame={frame} />
        ))}
        {pen === NIB ? active.map((stroke, i) => <Nib key={i} stroke={stroke} frame={frame} />) : null}
        {pen === HAND ? <Hands plan={plan} frame={frame} fps={fps} /> : null}
      </svg>
    </AbsoluteFill>
  );
};
