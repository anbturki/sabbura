import { getBoundingBox } from "@remotion/paths";
import type { Region } from "./camera";
import { STEP_KINDS, type Step } from "./schedule";
import type { Stroke } from "./stroke";
import { transformPath } from "./transform";

const [DRAW, TRAVEL, PAUSE, FOCUS, TOGETHER, MARK] = STEP_KINDS;

export type RegionOptions = {
  /** A local area no stroke may enter, such as the presenter circle's corner. */
  keepOut?: Region;
  /** Names the region in errors. */
  name?: string;
};

const hits = (d: string, zone: Region) => {
  const box = getBoundingBox(d);
  return box.x2 > zone.x && box.x1 < zone.x + zone.w && box.y2 > zone.y && box.y1 < zone.y + zone.h;
};

/**
 * Places steps authored on a normal 1920x1080 board into `region` of a larger canvas: every stroke, fill,
 * travel path and focus moves by the region's corner. Throws when a stroke enters `keepOut`.
 */
export const onRegion = (region: Region, steps: Step[], { keepOut, name = "region" }: RegionOptions = {}): Step[] => {
  const move = (d: string) => transformPath(d, 1, region.x, region.y);
  const moveStroke = (stroke: Stroke): Stroke => {
    if (keepOut && hits(stroke.d, keepOut)) throw new Error(`${name}: a stroke enters the keep-out area (${JSON.stringify(getBoundingBox(stroke.d))})`);
    return { ...stroke, d: move(stroke.d), fill: stroke.fill === undefined ? undefined : move(stroke.fill) };
  };
  const place = (step: Step): Step => {
    switch (step.kind) {
      case DRAW:
        return { ...step, strokes: step.strokes.map(moveStroke) };
      case TRAVEL:
        return { ...step, path: move(step.path) };
      case FOCUS:
        return { ...step, region: { ...step.region, x: step.region.x + region.x, y: step.region.y + region.y } };
      case TOGETHER:
        return { ...step, steps: step.steps.map(place) };
      case PAUSE:
      case MARK:
        return step;
    }
  };
  return steps.map(place);
};
