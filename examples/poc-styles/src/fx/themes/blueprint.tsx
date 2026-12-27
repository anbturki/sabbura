import React from "react";
import { Noise, Vignette } from "../textures";
import { BLUEPRINT, type TextureProps, type Theme } from "../theme";

const MINOR = 24;
const MAJOR = MINOR * 5;

const Grid: React.FC<TextureProps> = ({ id, width, height }) => (
  <>
    <pattern id={`${id}-minor`} width={MINOR} height={MINOR} patternUnits="userSpaceOnUse">
      <path d={`M ${MINOR} 0 L 0 0 0 ${MINOR}`} fill="none" stroke="#FFFFFF" strokeOpacity={0.09} strokeWidth={1} />
    </pattern>
    <pattern id={`${id}-major`} width={MAJOR} height={MAJOR} patternUnits="userSpaceOnUse">
      <path d={`M ${MAJOR} 0 L 0 0 0 ${MAJOR}`} fill="none" stroke="#FFFFFF" strokeOpacity={0.2} strokeWidth={1.5} />
    </pattern>
    <Noise id={`${id}-mottle`} width={width} height={height} frequency="0.004" octaves={3} seed={6} rgb={[120, 170, 230]} gain={0.25} bias={-0.08} />
    <rect width={width} height={height} fill={`url(#${id}-minor)`} />
    <rect width={width} height={height} fill={`url(#${id}-major)`} />
    <Vignette id={`${id}-shade`} width={width} height={height} color="#061A3A" strength={0.5} />
  </>
);

export const blueprint: Theme = {
  name: BLUEPRINT,
  label: "Blueprint",
  background: { color: "#164A8A", Texture: Grid },
  ink: {
    structure: "#FFFFFF",
    annotation: "#9FE8FF",
    request: "#B4FFD2",
    response: "#FFC6EC",
    secondary: "#CFD8FF",
    error: "#FFA391",
    detail: "#B9D2EE",
  },
  stroke: { widthScale: 0.8, opacity: 0.96 },
  nib: { color: "#FFFFFF", radius: 1, glow: true },
  packet: { radius: 10, glow: 3 },
  fill: null,
};
