import { ROLE_INK } from "../roles";
import { DARK, type Theme } from "../theme";

export const dark: Theme = {
  name: DARK,
  label: "Dark tablet",
  background: { color: "#050505" },
  ink: ROLE_INK,
  stroke: { widthScale: 1, opacity: 1 },
  nib: { color: "#FFFFFF", radius: 0.9, glow: true },
  packet: { radius: 11, glow: 2 },
  fill: null,
};
