import React from "react";
import { Noise } from "../textures";
import { PAPER, type TextureProps, type Theme } from "../theme";

const RULE_GAP = 54;
const FIRST_RULE = 130;
const MARGIN_X = 108;

const Notebook: React.FC<TextureProps> = ({ id, width, height }) => {
  const rules = Array.from({ length: Math.floor((height - FIRST_RULE) / RULE_GAP) + 1 }, (_, i) => FIRST_RULE + i * RULE_GAP);
  return (
    <>
      <Noise id={`${id}-grain`} width={width} height={height} frequency="0.75" octaves={2} seed={4} rgb={[120, 100, 60]} gain={0.14} bias={-0.04} />
      {rules.map((y) => (
        <line key={y} x1={0} x2={width} y1={y} y2={y} stroke="#8FB0DD" strokeWidth={1.6} opacity={0.7} />
      ))}
      <line x1={MARGIN_X} x2={MARGIN_X} y1={0} y2={height} stroke="#E07A7A" strokeWidth={2} opacity={0.85} />
    </>
  );
};

export const paper: Theme = {
  name: PAPER,
  label: "Paper notebook",
  background: { color: "#FBF6E7", Texture: Notebook },
  ink: {
    structure: "#1C1F2A",
    annotation: "#1F48B0",
    request: "#1C7A3E",
    response: "#B02A62",
    secondary: "#5A3EA8",
    error: "#C62828",
    detail: "#5F6470",
  },
  stroke: { widthScale: 0.8, opacity: 0.93 },
  nib: { color: "#1C1F2A", radius: 0.7, glow: false },
  packet: { radius: 9, glow: 1.5 },
  fill: null,
};
