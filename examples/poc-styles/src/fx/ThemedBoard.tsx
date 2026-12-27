import { getBoundingBox, getPointAtLength } from "@remotion/paths";
import type { Stroke } from "sabbura";
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { roleOf } from "./roles";
import { fillColor, type Theme } from "./theme";
import type { ThemedPlan, TimedFill } from "./themed-plan";

type Timed = Stroke & { start: number; end: number };

const PEN_EASE = Easing.inOut(Easing.sin);

const progressOf = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, Math.max(end, start + 0.01)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: PEN_EASE,
  });

const Ink: React.FC<{ stroke: Timed; frame: number; color: string; width: number }> = ({ stroke, frame, color, width }) => {
  if (frame < stroke.start) return null;
  const progress = progressOf(frame, stroke.start, stroke.end);
  return (
    <path
      d={stroke.d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={`${stroke.length} ${stroke.length + 2}`}
      strokeDashoffset={stroke.length * (1 - progress)}
    />
  );
};

const SolidFill: React.FC<{ fill: TimedFill; d: string; frame: number; color: string; clipId: string }> = ({ fill, d, frame, color, clipId }) => {
  if (frame < fill.start) return null;
  const bounds = getBoundingBox(d);
  const progress = progressOf(frame, fill.start, fill.end);
  return (
    <>
      <clipPath id={clipId}>
        <rect x={bounds.x1} y={bounds.y1} width={(bounds.x2 - bounds.x1) * progress} height={bounds.y2 - bounds.y1} />
      </clipPath>
      <path d={d} fill={color} clipPath={`url(#${clipId})`} />
    </>
  );
};

const Fills: React.FC<{ plan: ThemedPlan; theme: Theme; frame: number; prefix: string }> = ({ plan, theme, frame, prefix }) => {
  const look = theme.fill;
  if (!look) return null;
  return (
    <g opacity={look.opacity}>
      {plan.fills.map((fill, i) => {
        const color = fillColor(theme, fill.role);
        if (fill.solid) return <SolidFill key={i} fill={fill} d={fill.solid} frame={frame} color={color} clipId={`${prefix}-fill-${i}`} />;
        return fill.strokes.map((stroke, j) => <Ink key={`${i}-${j}`} stroke={stroke} frame={frame} color={color} width={stroke.width} />);
      })}
    </g>
  );
};

const Nib: React.FC<{ stroke: Timed; frame: number; theme: Theme; glowId: string }> = ({ stroke, frame, theme, glowId }) => {
  const at = getPointAtLength(stroke.d, stroke.length * progressOf(frame, stroke.start, stroke.end));
  if (!at) return null;
  const r = stroke.width * theme.stroke.widthScale * theme.nib.radius;
  return <circle cx={at.x} cy={at.y} r={r} fill={theme.nib.color} opacity={0.85} filter={theme.nib.glow ? `url(#${glowId})` : undefined} />;
};

/**
 * The engine's Board with a theme: background and texture, recoloured ink by role, a filter over the
 * whole ink layer, and a fill layer under it. `frame` overrides the clock, so a still can be shown anywhere.
 */
export const ThemedBoard: React.FC<{ plan: ThemedPlan; theme: Theme; frame?: number; showNib?: boolean }> = ({
  plan,
  theme,
  frame: frameOverride,
  showNib = true,
}) => {
  const current = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const frame = frameOverride ?? current;
  const prefix = `board-${theme.name}`;
  const ids = { texture: `${prefix}-texture`, ink: `${prefix}-ink`, nib: `${prefix}-nib`, packet: `${prefix}-packet` };
  const active = plan.strokes.find((stroke) => frame >= stroke.start && frame < stroke.end);
  const { Texture, color: background } = theme.background;
  const { Filter } = theme.stroke;
  return (
    <AbsoluteFill style={{ backgroundColor: background }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          {Filter ? <Filter id={ids.ink} width={width} height={height} /> : null}
          <filter id={ids.nib} x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <filter id={ids.packet} x="-300%" y="-300%" width="700%" height="700%">
            <feGaussianBlur stdDeviation={theme.packet.glow} result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {Texture ? <Texture id={ids.texture} width={width} height={height} /> : null}
        <Fills plan={plan} theme={theme} frame={frame} prefix={prefix} />
        <g opacity={theme.stroke.opacity} filter={Filter ? `url(#${ids.ink})` : undefined}>
          {plan.strokes.map((stroke, i) => (
            <Ink key={i} stroke={stroke} frame={frame} color={theme.ink[roleOf(stroke.color)]} width={stroke.width * theme.stroke.widthScale} />
          ))}
        </g>
        {plan.travels.map((travel, i) => {
          if (frame < travel.start || frame > travel.end) return null;
          const progress = progressOf(frame, travel.start, travel.end);
          const at = getPointAtLength(travel.path, travel.length * progress);
          if (!at) return null;
          const opacity = interpolate(progress, [0, 0.08, 0.92, 1], [0, 1, 1, 0]);
          return <circle key={i} cx={at.x} cy={at.y} r={theme.packet.radius} fill={theme.ink[roleOf(travel.color)]} opacity={opacity} filter={`url(#${ids.packet})`} />;
        })}
        {showNib && active ? <Nib stroke={active} frame={frame} theme={theme} glowId={ids.nib} /> : null}
      </svg>
    </AbsoluteFill>
  );
};
