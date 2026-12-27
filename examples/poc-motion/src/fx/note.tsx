import React from "react";
import { spring } from "remotion";
import { CENTER, INK, write } from "sabbura";
import { PenPath } from "./ink";
import { noteStep, type FxStep, type TimedNote } from "./plan";
import type { FxContext } from "./types";

/** Paper and marker colours for notes: dark ink only exists on paper, so it is not part of the board's INK palette. */
export const PAPER = { yellow: INK.yellow, fold: "#C8C15A", band: "#000000", ink: "#2A281C" } as const;

export type NoteSpec = {
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** Resting tilt in degrees. */
  rotate: number;
  lines: string[];
  size: number;
};

const LINE_GAP = 1.55;
const FOLD = 26;
const POP = { damping: 10, stiffness: 170, mass: 0.7 } as const;

/** A sticky note that pops onto the board, settles at a tilt, then has its lines written on it. */
export const note = (spec: NoteSpec, speed: number, gap?: number): FxStep => {
  const top = spec.cy - ((spec.lines.length - 1) * spec.size * LINE_GAP) / 2 + spec.size * 0.5;
  const strokes = spec.lines.flatMap((text, i) =>
    write(text, { x: spec.cx, baseline: top + i * spec.size * LINE_GAP, size: spec.size, align: CENTER, color: INK.gray, width: 4 }),
  );
  return noteStep(spec, strokes, speed, gap);
};

const paperPath = ({ cx, cy, w, h }: NoteSpec) => {
  const x = cx - w / 2;
  const y = cy - h / 2;
  return `M ${x} ${y + 2} L ${x + w} ${y} L ${x + w + 1} ${y + h - FOLD} L ${x + w - FOLD} ${y + h + 1} L ${x - 1} ${y + h} Z`;
};

const foldPath = ({ cx, cy, w, h }: NoteSpec) => {
  const right = cx + w / 2;
  const bottom = cy + h / 2;
  return `M ${right + 1} ${bottom - FOLD} L ${right - FOLD + 4} ${bottom - FOLD + 4} L ${right - FOLD} ${bottom + 1} Z`;
};

export const NoteView: React.FC<{ note: TimedNote; ctx: FxContext }> = ({ note, ctx }) => {
  if (ctx.frame < note.start) return null;
  const { spec } = note;
  const pop = spring({ frame: ctx.frame - note.start, fps: ctx.fps, config: POP });
  const tilt = spec.rotate + (1 - pop) * 12;
  const lift = (1 - pop) * -24;
  const transform = `translate(${spec.cx} ${spec.cy + lift}) rotate(${tilt}) scale(${pop}) translate(${-spec.cx} ${-spec.cy})`;
  return (
    <g transform={transform}>
      <path d={paperPath(spec)} fill={PAPER.yellow} />
      <rect x={spec.cx - spec.w / 2} y={spec.cy - spec.h / 2} width={spec.w} height={spec.h * 0.16} fill={PAPER.band} opacity={0.06} />
      <path d={foldPath(spec)} fill={PAPER.fold} />
      {note.strokes.map((stroke, i) => (
        <PenPath key={i} stroke={stroke} frame={ctx.frame} color={PAPER.ink} />
      ))}
    </g>
  );
};
