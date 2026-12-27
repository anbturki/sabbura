import React from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { FxBoard } from "./FxBoard";
import type { FxPlan } from "./types";

/** Matches the engine Board's background, so a board fading out reads as the ink fading, not the board. */
const BOARD_BG = "#050505";

const FadingBoard: React.FC<{ plan: FxPlan; fade: number; last: boolean }> = ({ plan, fade, last }) => {
  const frame = useCurrentFrame();
  const opacity = last ? 1 : interpolate(frame, [plan.endFrame, plan.endFrame + fade], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity }}>
      <FxBoard plan={plan} />
    </AbsoluteFill>
  );
};

/** Total frames for boards shown one after another, each fading out over `fade` frames before the next starts. */
export const boardsLength = (plans: FxPlan[], fade: number): number =>
  plans.reduce((sum, plan, i) => sum + plan.endFrame + (i < plans.length - 1 ? fade : 0), 0);

/** Several boards in sequence: each one writes itself, holds, then fades to black before the next begins. */
export const BoardSequence: React.FC<{ plans: FxPlan[]; fade: number }> = ({ plans, fade }) => {
  const starts = plans.map((_, i) => boardsLength(plans.slice(0, i), fade) + (i > 0 ? fade : 0));
  return (
    <AbsoluteFill style={{ backgroundColor: BOARD_BG }}>
      {plans.map((plan, i) => {
        const last = i === plans.length - 1;
        return (
          <Sequence key={i} from={starts[i]} durationInFrames={plan.endFrame + (last ? 0 : fade)}>
            <FadingBoard plan={plan} fade={fade} last={last} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
