import { arrow, CENTER, line, RIGHT, write, type Pen, type Point, type Stroke } from "sabbura";
import { generator, ROUGH, strokesOf } from "./rough";

export type Span = readonly [number, number];

/** Maps a data value onto a pixel span, linearly. */
export const scale =
  (domain: Span, range: Span) =>
  (value: number): number =>
    range[0] + ((value - domain[0]) / (domain[1] - domain[0])) * (range[1] - range[0]);

export type Tick = { at: number; label: string };

export type AxisOptions = {
  from: Point;
  to: Point;
  ticks: Tick[];
  pen: Pen;
  labelPen: Pen;
  labelSize?: number;
  tickSize?: number;
  /** Arrowhead size at `to`; 0 for a plain line. */
  head?: number;
};

export type AxisParts = { axis: Stroke[]; ticks: Stroke[]; labels: Stroke[] };

/** A horizontal axis: the line (with an arrowhead), tick marks at each pixel x, and a label centred under each. */
export const xAxis = ({ from, to, ticks, pen, labelPen, labelSize = 30, tickSize = 14, head = 22 }: AxisOptions): AxisParts => {
  const y = from[1];
  return {
    axis: head > 0 ? arrow([from, to], pen, head) : line(from, to, pen),
    ticks: ticks.flatMap(({ at }) => line([at, y - tickSize], [at, y + tickSize], { ...pen, width: pen.width - 1 })),
    labels: ticks.flatMap(({ at, label }) => write(label, { x: at, baseline: y + tickSize + labelSize + 22, size: labelSize, align: CENTER, ...labelPen })),
  };
};

/** A vertical axis drawn bottom to top, ticks at each pixel y, labels right-aligned to its left. */
export const yAxis = ({ from, to, ticks, pen, labelPen, labelSize = 28, tickSize = 12, head = 22 }: AxisOptions): AxisParts => {
  const x = from[0];
  return {
    axis: head > 0 ? arrow([from, to], pen, head) : line(from, to, pen),
    ticks: ticks.flatMap(({ at }) => line([x - tickSize, at], [x + tickSize, at], { ...pen, width: pen.width - 1 })),
    labels: ticks.flatMap(({ at, label }) => write(label, { x: x - tickSize - 14, baseline: at + labelSize / 2, size: labelSize, align: RIGHT, ...labelPen })),
  };
};

/** A smooth hand-drawn curve through data points, as one stroke; low roughness so it stays true to the data. */
export const dataCurve = (points: Point[], pen: Pen, roughness = 0.35): Stroke[] =>
  strokesOf(generator.curve(points, { ...ROUGH, roughness, bowing: 0.4 }), pen);
