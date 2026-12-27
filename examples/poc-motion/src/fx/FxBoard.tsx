import { getPointAtLength } from "@remotion/paths";
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Board } from "sabbura";
import { DimLayer, fadeOpacity, MarkerPath } from "./highlight";
import { FxDefs, PenPath, progressOf } from "./ink";
import { Blinking, Breathing, Marching, Spinning, type LiveProps } from "./living";
import { NoteView } from "./note";
import type { FxPlan } from "./plan";
import { BLINK, BREATHE, MARCH, MARKER, SPIN, type FxContext, type Signals, type TimedStroke } from "./types";

const BOARD_COLOR = "#050505";

const FxStrokeView: React.FC<LiveProps> = (props) => {
  const { fx } = props.stroke;
  if (!fx) return <PenPath stroke={props.stroke} frame={props.ctx.frame} opacity={props.opacity} />;
  switch (fx.kind) {
    case MARCH:
      return <Marching {...props} fx={fx} />;
    case BREATHE:
      return <Breathing {...props} fx={fx} />;
    case SPIN:
      return <Spinning {...props} fx={fx} />;
    case BLINK:
      return <Blinking {...props} fx={fx} />;
    case MARKER:
      return <MarkerPath {...props} fx={fx} />;
  }
};

const Nib: React.FC<{ stroke: TimedStroke; frame: number }> = ({ stroke, frame }) => {
  const at = getPointAtLength(stroke.d, stroke.length * progressOf(frame, stroke.start, stroke.end));
  if (!at) return null;
  return <circle cx={at.x} cy={at.y} r={stroke.width * 0.9} fill="#FFFFFF" opacity={0.85} filter="url(#fx-glow)" />;
};

const isActive = (frame: number) => (stroke: TimedStroke) => frame >= stroke.start && frame < stroke.end;

/** The engine Board for plain strokes, with an fx layer on top: living strokes, overlay, notes, dimming, one nib. */
export const FxBoard: React.FC<{ plan: FxPlan; signals?: Signals; overlay?: (frame: number) => React.ReactNode }> = ({
  plan,
  signals = {},
  overlay,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ctx: FxContext = { frame, fps, marks: plan.marks, signals };
  const active = isActive(frame);
  const noteWriting = plan.notes.find((note) => note.strokes.some(active));
  const nibStroke = (noteWriting?.strokes ?? plan.pen).find(active);
  const noteTilt = noteWriting ? `rotate(${noteWriting.spec.rotate} ${noteWriting.spec.cx} ${noteWriting.spec.cy})` : undefined;
  return (
    <AbsoluteFill style={{ backgroundColor: BOARD_COLOR }}>
      <Board plan={plan.base} showNib={false} />
      <AbsoluteFill>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <FxDefs width={width} height={height} />
          {plan.fx.map((stroke, i) => {
            const opacity = fadeOpacity(stroke, frame, fps);
            if (opacity <= 0) return null;
            return <FxStrokeView key={i} id={`fx-stroke-${i}`} stroke={stroke} ctx={ctx} opacity={opacity} />;
          })}
          {overlay?.(frame)}
          {plan.notes.map((note, i) => (
            <NoteView key={i} note={note} ctx={ctx} />
          ))}
          <DimLayer dims={plan.dims} ctx={ctx} board={BOARD_COLOR} />
          {nibStroke ? (
            <g transform={noteTilt}>
              <Nib stroke={nibStroke} frame={frame} />
            </g>
          ) : null}
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
