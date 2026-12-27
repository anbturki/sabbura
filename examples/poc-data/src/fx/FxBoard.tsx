import { getPointAtLength } from "@remotion/paths";
import { Board } from "sabbura";
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { OUT_FRAMES, REVEALS, type FxPlan, type TransientStroke } from "./types";

const [DRAW] = REVEALS;
const PEN_EASE = Easing.inOut(Easing.sin);
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const progressOf = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, Math.max(end, start + 0.01)], [0, 1], { ...CLAMP, easing: PEN_EASE });

const opacityOf = (stroke: TransientStroke, frame: number) => {
  const fadeIn = stroke.reveal === DRAW ? 1 : progressOf(frame, stroke.start, stroke.end);
  const fadeOut = stroke.out === undefined ? 1 : interpolate(frame, [stroke.out, stroke.out + OUT_FRAMES], [1, 0], CLAMP);
  return fadeIn * fadeOut;
};

const TransientInk: React.FC<{ stroke: TransientStroke; frame: number }> = ({ stroke, frame }) => {
  const gone = stroke.out !== undefined && frame >= stroke.out + OUT_FRAMES;
  if (frame < stroke.start || gone) return null;
  const drawn = stroke.reveal === DRAW ? progressOf(frame, stroke.start, stroke.end) : 1;
  return (
    <path
      d={stroke.d}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={`${stroke.length} ${stroke.length + 2}`}
      strokeDashoffset={stroke.length * (1 - drawn)}
      opacity={opacityOf(stroke, frame)}
    />
  );
};

/** The engine's Board, plus a layer for strokes that can be erased again (counters). */
export const FxBoard: React.FC<{ plan: FxPlan }> = ({ plan }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const active = plan.transient.find((s) => s.reveal === DRAW && frame >= s.start && frame < s.end);
  const nib = active ? getPointAtLength(active.d, active.length * progressOf(frame, active.start, active.end)) : null;
  return (
    <AbsoluteFill>
      <Board plan={plan} showNib={!active} />
      <AbsoluteFill>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <defs>
            <filter id="fx-nib-glow" x="-200%" y="-200%" width="500%" height="500%">
              <feGaussianBlur stdDeviation="3" />
            </filter>
          </defs>
          {plan.transient.map((stroke, i) => (
            <TransientInk key={i} stroke={stroke} frame={frame} />
          ))}
          {active && nib ? <circle cx={nib.x} cy={nib.y} r={active.width * 0.9} fill="#FFFFFF" opacity={0.85} filter="url(#fx-nib-glow)" /> : null}
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
