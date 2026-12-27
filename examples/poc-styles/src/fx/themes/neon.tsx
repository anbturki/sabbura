import React from "react";
import { Vignette } from "../textures";
import { NEON, type FilterProps, type TextureProps, type Theme } from "../theme";

const Haze: React.FC<TextureProps> = ({ id, width, height }) => (
  <>
    <radialGradient id={`${id}-glow`} cx="50%" cy="45%" r="70%">
      <stop offset="0%" stopColor="#2A1450" stopOpacity={0.55} />
      <stop offset="100%" stopColor="#2A1450" stopOpacity={0} />
    </radialGradient>
    <rect width={width} height={height} fill={`url(#${id}-glow)`} />
    <Vignette id={`${id}-shade`} width={width} height={height} color="#000000" strength={0.6} />
  </>
);

/** A tight halo and a wide one under the line, with a whitened core so the tube looks lit. */
const Glow: React.FC<FilterProps> = ({ id, width, height }) => (
  <filter id={id} filterUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
    <feGaussianBlur in="SourceGraphic" stdDeviation={3} result="near" />
    <feGaussianBlur in="SourceGraphic" stdDeviation={11} result="far" />
    <feColorMatrix in="SourceGraphic" type="matrix" values="0.6 0 0 0 0.4  0 0.6 0 0 0.4  0 0 0.6 0 0.4  0 0 0 1 0" result="core" />
    <feMerge>
      <feMergeNode in="far" />
      <feMergeNode in="far" />
      <feMergeNode in="near" />
      <feMergeNode in="core" />
    </feMerge>
  </filter>
);

export const neon: Theme = {
  name: NEON,
  label: "Neon",
  background: { color: "#08060F", Texture: Haze },
  ink: {
    structure: "#7FE9FF",
    annotation: "#FFE45C",
    request: "#3DFF8E",
    response: "#FF4FD2",
    secondary: "#5C9DFF",
    error: "#FF5A4D",
    detail: "#B49CFF",
  },
  stroke: { widthScale: 0.9, opacity: 1, Filter: Glow },
  nib: { color: "#FFFFFF", radius: 1, glow: true },
  packet: { radius: 11, glow: 7 },
  fill: null,
};
