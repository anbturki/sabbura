import rough from "roughjs";
import type { Drawable, Options } from "roughjs/bin/core";
import { toStrokes, type Pen, type Stroke } from "sabbura";

/** Same seed and feel as the engine's shapes, so fx strokes match them and render identically in every tab. */
export const ROUGH: Options = { seed: 7, roughness: 1.1, bowing: 1.2, disableMultiStroke: true, disableMultiStrokeFill: true };
export const generator = rough.generator();

export const strokesOf = (drawable: Drawable, pen: Pen): Stroke[] =>
  generator.toPaths(drawable).flatMap((info) => toStrokes(info.d, pen));
