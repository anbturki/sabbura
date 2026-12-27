import { CENTER, type Pen, type Stroke } from "sabbura";
import { dashedLine } from "./dashed";
import { writeLines } from "./text";

export type MilestoneOptions = {
  x: number;
  /** Where the dashed marker starts (usually the axis) and where it stops, above. */
  bottom: number;
  top: number;
  lines: string[];
  pen: Pen;
  labelPen: Pen;
  labelSize?: number;
};

export type MilestoneParts = { marker: Stroke[]; label: Stroke[] };

/** A dashed vertical marker drawn upward from the axis, with a centred multi-line label stacked above its top. */
export const milestone = ({ x, bottom, top, lines, pen, labelPen, labelSize = 30 }: MilestoneOptions): MilestoneParts => {
  const lineGap = labelSize * 1.45;
  const firstBaseline = top - 26 - (lines.length - 1) * lineGap;
  return {
    marker: dashedLine([x, bottom], [x, top], pen),
    label: writeLines(lines, { x, baseline: firstBaseline, size: labelSize, align: CENTER, ...labelPen }, lineGap),
  };
};
