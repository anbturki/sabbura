import { CENTER, INK, line, textWidth, write, type Ink, type Stroke } from "sabbura";
import { drawLift } from "../fx/lift";
import type { FxStep } from "../fx/plan";

export const pen = (color: Ink, width = 4.5) => ({ color, width });

/** Faster than the engine's PEN_SPEED: three boards have to fit in about 45 s. */
export const WRITE = 1500;
export const SMALL_WRITE = 2200;
export const SKETCH = 2600;
const LIFT = 0.02;
const GAP = 0.08;

export const draw = (strokes: Stroke[], speed: number, gap = GAP): FxStep => drawLift(strokes, speed, LIFT, gap);

/** Title, yellow underline and a small gray "example data" note, so no chart reads as a factual claim. */
export const titleSteps = (title: string): FxStep[] => {
  const half = textWidth(title, 50) / 2;
  return [
    draw(write(title, { x: 960, baseline: 120, size: 50, align: CENTER, ...pen(INK.white) }), WRITE),
    draw(line([960 - half, 150], [960 + half, 145], pen(INK.yellow)), SKETCH),
    draw(write("example data", { x: 960, baseline: 200, size: 26, align: CENTER, ...pen(INK.gray, 3.5) }), SMALL_WRITE * 1.4),
  ];
};
