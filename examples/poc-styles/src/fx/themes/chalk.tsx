import React from "react";
import { Noise, Vignette } from "../textures";
import { CHALK, type FilterProps, type TextureProps, type Theme } from "../theme";

const SLATE = "#1E2B25";

const ChalkBoard: React.FC<TextureProps> = ({ id, width, height }) => (
  <>
    <Noise id={`${id}-smudge`} width={width} height={height} frequency="0.0022 0.0045" octaves={4} seed={3} rgb={[214, 226, 218]} gain={0.32} bias={-0.1} />
    <Noise id={`${id}-dust`} width={width} height={height} frequency="0.9" octaves={1} seed={8} rgb={[230, 236, 230]} gain={0.22} bias={-0.1} />
    <Vignette id={`${id}-shade`} width={width} height={height} color="#000000" strength={0.45} />
  </>
);

/** Wobbles the edge, then eats random gaps out of it, so a line reads as chalk dragged over a rough board. */
const ChalkStroke: React.FC<FilterProps> = ({ id, width, height }) => (
  <filter id={id} filterUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
    <feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves={2} seed={5} result="rough" />
    <feDisplacementMap in="SourceGraphic" in2="rough" scale={3.5} xChannelSelector="R" yChannelSelector="G" result="wobbly" />
    <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves={1} seed={9} result="grain" />
    <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.6 0 0 0 2.05" result="holes" />
    <feComposite in="wobbly" in2="holes" operator="in" />
  </filter>
);

export const chalk: Theme = {
  name: CHALK,
  label: "Chalkboard",
  background: { color: SLATE, Texture: ChalkBoard },
  ink: {
    structure: "#EEEDE4",
    annotation: "#EEDF8E",
    request: "#ADDFA2",
    response: "#EBA8CB",
    secondary: "#A6BCEA",
    error: "#EC9C88",
    detail: "#C9CCC2",
  },
  stroke: { widthScale: 1.45, opacity: 0.94, Filter: ChalkStroke },
  nib: { color: "#F4F1E6", radius: 0.7, glow: false },
  packet: { radius: 11, glow: 3 },
  fill: null,
};
