import { CENTER, line, write, type Pen, type Point, type Stroke } from "sabbura";
import { hachureRect, type HachureOptions } from "./hachure";
import { generator, ROUGH, strokesOf } from "./rough";

export type Bar = { label: string; value: number; display?: string; fill?: Pen };

export type BarChartOptions = {
  /** Left end of the base line and its y; bars grow up from it. */
  x: number;
  base: number;
  width: number;
  /** Pixel height of a bar whose value is `max`. */
  height: number;
  max: number;
  bars: Bar[];
  /** Share of each slot the bar fills, 0-1. */
  barShare?: number;
  outline: Pen;
  fill: Pen;
  valuePen: Pen;
  labelPen: Pen;
  valueSize?: number;
  labelSize?: number;
  hachure?: HachureOptions;
};

export type BarParts = { outline: Stroke[]; fill: Stroke[]; value: Stroke[]; label: Stroke[]; top: Point };
export type BarChartParts = { base: Stroke[]; bars: BarParts[] };

/** Inset so the scribble stays inside the outline's wobble. */
const FILL_INSET = 7;

/** A bar chart in parts, so a script can draw each bar's outline, scribble fill, value and label as separate beats. */
export const barChart = (options: BarChartOptions): BarChartParts => {
  const { x, base, width, height, max, bars, barShare = 0.55, outline, fill, valuePen, labelPen, valueSize = 38, labelSize = 32, hachure } = options;
  const slot = width / bars.length;
  const barWidth = slot * barShare;
  return {
    base: line([x, base], [x + width, base], outline),
    bars: bars.map((bar, i) => {
      const left = x + slot * i + (slot - barWidth) / 2;
      const top = base - (bar.value / max) * height;
      const centre = left + barWidth / 2;
      const sides: [number, number][] = [
        [left, base],
        [left, top],
        [left + barWidth, top],
        [left + barWidth, base],
      ];
      return {
        outline: strokesOf(generator.linearPath(sides, { ...ROUGH, roughness: 0.8 }), outline),
        fill: hachureRect(left + FILL_INSET, top + FILL_INSET, barWidth - FILL_INSET * 2, base - top - FILL_INSET * 1.5, bar.fill ?? fill, hachure),
        value: write(bar.display ?? String(bar.value), { x: centre, baseline: top - 32, size: valueSize, align: CENTER, ...valuePen }),
        label: write(bar.label, { x: centre, baseline: base + labelSize + 30, size: labelSize, align: CENTER, ...labelPen }),
        top: [centre, top],
      };
    }),
  };
};
