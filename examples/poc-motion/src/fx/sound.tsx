import React from "react";
import { Html5Audio, staticFile } from "remotion";
import { penSpeedOf } from "./ink";
import type { TimedStroke } from "./types";

/** Pen speed (px/s) that plays the scratch at full volume. Text tops out near it; fast shape strokes clip to 1. */
const FULL_SPEED = 1100;
const CURVE = 0.6;
const SMOOTHING = 0.45;

/** Per-frame loudness 0..1: silent while the pen is lifted, louder the faster the nib moves. */
export const penEnvelope = (pen: TimedStroke[], fps: number, endFrame: number): number[] => {
  const raw = Array.from({ length: endFrame }, () => 0);
  for (const stroke of pen) {
    for (let f = Math.floor(stroke.start); f < Math.ceil(stroke.end) && f < endFrame; f++) {
      const speed = penSpeedOf(stroke, f) * fps;
      raw[f] = Math.max(raw[f] ?? 0, Math.pow(Math.min(1, speed / FULL_SPEED), CURVE));
    }
  }
  let level = 0;
  return raw.map((target) => {
    level += (target - level) * (1 - SMOOTHING);
    return level;
  });
};

/** Plays a procedurally made scratch loop (public/<file>) shaped by the pen envelope. */
export const PenSound: React.FC<{ envelope: number[]; file: string; gain?: number }> = ({ envelope, file, gain = 0.6 }) => (
  <Html5Audio src={staticFile(file)} volume={(frame) => (envelope[frame] ?? 0) * gain} />
);
