import { write, type Stroke, type TextOptions } from "sabbura";

/** Several lines of handwritten text, `lineGap` px between baselines; `baseline` is the first line's. */
export const writeLines = (lines: string[], options: TextOptions, lineGap = options.size * 1.45): Stroke[] =>
  lines.flatMap((text, i) => write(text, { ...options, baseline: options.baseline + i * lineGap }));
