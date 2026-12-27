import { Board } from "sabbura";
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { EFFECT_KINDS, type FxPlan, type Layer } from "./layers";

const [FADE, WIPE] = EFFECT_KINDS;
const BOARD = "#050505";
const ERASER_PAD = 36;
const EASE = Easing.inOut(Easing.sin);

type LayerState = { opacity: number; wiped: number; wiping: boolean };

const progress = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, Math.max(end, start + 0.01)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE,
  });

const stateAt = (layer: Layer, frame: number): LayerState => {
  let state: LayerState = { opacity: 1, wiped: 0, wiping: false };
  for (const effect of layer.effects) {
    if (frame < effect.start) break;
    const p = progress(frame, effect.start, effect.end);
    switch (effect.kind) {
      case FADE:
        state = { ...state, opacity: state.opacity + (effect.to - state.opacity) * p };
        break;
      case WIPE:
        state = { ...state, wiped: p, wiping: p > 0 && p < 1 };
        break;
    }
  }
  return state;
};

/** Left edge of what is still visible while the eraser sweeps: everything left of it is gone. */
const wipeEdge = (layer: Layer, wiped: number) => {
  const from = layer.bounds.x1 - ERASER_PAD;
  const to = layer.bounds.x2 + ERASER_PAD;
  return from + (to - from) * wiped;
};

const Eraser: React.FC<{ layer: Layer; edge: number }> = ({ layer, edge }) => {
  const top = layer.bounds.y1 - ERASER_PAD;
  const height = layer.bounds.y2 - layer.bounds.y1 + ERASER_PAD * 2;
  return (
    <div
      style={{
        position: "absolute",
        left: edge - ERASER_PAD,
        top,
        width: ERASER_PAD * 2,
        height,
        borderRadius: ERASER_PAD,
        background: "radial-gradient(closest-side, rgba(242,242,238,0.24), rgba(242,242,238,0))",
      }}
    />
  );
};

/**
 * Each layer is an engine `<Board>` of its own. `lighten` blending makes the black board
 * behind every layer except the first a no-op, so layers stack like ink on one surface.
 */
export const LayeredBoard: React.FC<{ plan: FxPlan; showNib?: boolean }> = ({ plan, showNib = true }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: BOARD }}>
      {plan.layers.map((layer) => {
        const { opacity, wiped, wiping } = stateAt(layer, frame);
        const edge = wipeEdge(layer, wiped);
        const clipPath = wiped > 0 ? `inset(0 0 0 ${Math.max(0, edge)}px)` : undefined;
        const gone = wiped >= 1 || opacity <= 0.001;
        return (
          <React.Fragment key={layer.tag}>
            {gone ? null : (
              <AbsoluteFill style={{ opacity, clipPath, mixBlendMode: "lighten" }}>
                <Board plan={layer.plan} showNib={showNib} />
              </AbsoluteFill>
            )}
            {wiping ? <Eraser layer={layer} edge={edge} /> : null}
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};
