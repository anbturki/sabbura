import React from "react";
import { HACHURE } from "../fill";
import { FILLS, type TextureProps, type Theme } from "../theme";

const DOT_GAP = 32;

const Dots: React.FC<TextureProps> = ({ id, width, height }) => (
  <>
    <pattern id={`${id}-dots`} width={DOT_GAP} height={DOT_GAP} patternUnits="userSpaceOnUse">
      <circle cx={DOT_GAP / 2} cy={DOT_GAP / 2} r={1.3} fill="#C9CDD3" />
    </pattern>
    <rect width={width} height={height} fill={`url(#${id}-dots)`} />
  </>
);

export const fills: Theme = {
  name: FILLS,
  label: "Colour fills",
  background: { color: "#FBFBF9", Texture: Dots },
  ink: {
    structure: "#1E1E1E",
    annotation: "#E8590C",
    request: "#2F9E44",
    response: "#C2255C",
    secondary: "#1971C2",
    error: "#E03131",
    detail: "#6C737B",
  },
  stroke: { widthScale: 0.9, opacity: 1 },
  nib: { color: "#1E1E1E", radius: 0.8, glow: false },
  packet: { radius: 11, glow: 2 },
  fill: {
    style: HACHURE,
    gap: 11,
    width: 2.6,
    roughness: 1.2,
    opacity: 1,
    palette: { secondary: "#A5D8FF", annotation: "#FFEC99", request: "#B2F2BB", response: "#FCC2D7", error: "#FFC9C9" },
  },
};
