import { INK, loop, pause } from "sabbura";
import { barChart } from "../fx/barChart";
import type { FxStep } from "../fx/plan";
import { draw, pen, SKETCH, SMALL_WRITE, titleSteps, WRITE } from "./common";

const FILL_SPEED = 5000;
const BASE = 840;
const HEIGHT = 470;

const chart = barChart({
  x: 300,
  base: BASE,
  width: 1320,
  height: HEIGHT,
  max: 240,
  bars: [
    { label: "Mon", value: 120 },
    { label: "Tue", value: 180 },
    { label: "Wed", value: 150 },
    { label: "Thu", value: 240, fill: pen(INK.pink, 3) },
    { label: "Fri", value: 90 },
  ],
  outline: pen(INK.white),
  fill: pen(INK.blue, 3),
  valuePen: pen(INK.white, 4),
  labelPen: pen(INK.gray, 4),
});

const busiest = chart.bars[3];
if (!busiest) throw new Error("bar chart is missing its busiest bar");

export const BARS: FxStep[] = [
  pause(0.3),
  ...titleSteps("Sign-ups per day"),
  pause(0.3),
  draw(chart.base, SKETCH),
  draw(chart.bars.flatMap((bar) => bar.label), SMALL_WRITE, 0.1),
  ...chart.bars.flatMap((bar) => [draw(bar.outline, SKETCH, 0.15), draw(bar.fill, FILL_SPEED, 0.05), draw(bar.value, WRITE, 0.05)]),
  pause(0.4),
  draw(loop(busiest.top[0], busiest.top[1] - 52, 84, 36, pen(INK.yellow)), SKETCH),
  pause(1),
];
