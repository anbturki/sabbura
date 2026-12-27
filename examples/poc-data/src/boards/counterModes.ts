import { CENTER, INK, pause, write } from "sabbura";
import { COUNTER_MODES } from "../fx/counter";
import type { FxStep } from "../fx/plan";
import { draw, pen, WRITE } from "./common";
import { counterStep } from "./traffic";

const COLUMN = [480, 960, 1440] as const;

/** The three counter modes side by side for comparison; they tick one after another. */
export const COUNTER_MODES_BOARD: FxStep[] = COUNTER_MODES.flatMap((mode, i): FxStep[] => {
  const x = COLUMN[i] ?? 960;
  return [draw(write(mode, { x, baseline: 380, size: 44, align: CENTER, ...pen(INK.yellow) }), WRITE), counterStep(mode, x + 40, 560), pause(0.5)];
});
