import { arrow, ellipse, INK, pause, RIGHT, write, type Point } from "sabbura";
import { dataCurve, scale, xAxis } from "../fx/chart";
import { pointAtX, splitAtX } from "../fx/sample";
import { writeLines } from "../fx/text";
import { milestone } from "../fx/timeline";
import type { FxStep } from "../fx/plan";
import { draw, pen, SKETCH, SMALL_WRITE, titleSteps, WRITE } from "./common";

const AXIS_Y = 830;
const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025] as const;
const year = scale([2019, 2025], [280, 1560]);
const users = scale([0, 100], [AXIS_Y - 25, 330]);

const DATA: [number, number][] = [
  [2019, 2],
  [2020, 5],
  [2021, 10],
  [2022, 20],
  [2023, 40],
  [2024, 68],
  [2025, 95],
];
const POINTS: Point[] = DATA.map(([y, v]) => [year(y), users(v)]);
const MILESTONE_TOP = 400;
const MILESTONES = [
  { at: 2020, lines: ["1,000", "users"] },
  { at: 2022, lines: ["mobile", "app"] },
  { at: 2024, lines: ["goes", "global"] },
] as const;

const axis = xAxis({
  from: [200, AXIS_Y],
  to: [1700, AXIS_Y],
  ticks: YEARS.map((y) => ({ at: year(y), label: String(y) })),
  pen: pen(INK.white),
  labelPen: pen(INK.gray, 4),
});

const [curve] = dataCurve(POINTS, pen(INK.blue, 5));
if (!curve) throw new Error("growth curve produced no stroke");
const pieces = splitAtX(curve, MILESTONES.map((m) => year(m.at)));
const markers = MILESTONES.map(({ at, lines }) =>
  milestone({ x: year(at), bottom: AXIS_Y - 18, top: MILESTONE_TOP, lines: [...lines], pen: pen(INK.gray, 3.5), labelPen: pen(INK.pink, 4) }),
);
const curveSteps = (i: number): FxStep => draw(pieces.slice(i, i + 1), 900, 0.1);

const SPOT = pointAtX(curve, year(2023));
const END = POINTS[POINTS.length - 1] ?? SPOT;

export const TIMELINE: FxStep[] = [
  pause(0.3),
  ...titleSteps("How an app grows"),
  pause(0.3),
  draw(axis.axis, SKETCH),
  draw(axis.ticks, SKETCH * 2, 0.05),
  draw(axis.labels, SMALL_WRITE * 1.3, 0.1),
  pause(0.3),
  ...markers.flatMap((m, i) => [curveSteps(i), draw(m.marker, SKETCH, 0.1), draw(m.label, SMALL_WRITE, 0.05)]),
  curveSteps(MILESTONES.length),
  draw(ellipse(SPOT[0], SPOT[1], 34, 34, pen(INK.yellow)), SKETCH),
  draw(writeLines(["growth", "speeds up"], { x: SPOT[0] - 40, baseline: SPOT[1] - 120, size: 32, align: RIGHT, ...pen(INK.yellow, 4) }, 44), WRITE),
  draw(arrow([[SPOT[0] - 50, SPOT[1] - 52], [SPOT[0] - 22, SPOT[1] - 22]], pen(INK.yellow, 4), 14), SKETCH),
  pause(0.2),
  draw(arrow([END, [END[0] + 70, END[1] - 70], [END[0] + 120, END[1] - 150]], pen(INK.yellow, 4.5)), SKETCH),
  draw(write("what next?", { x: END[0] + 95, baseline: END[1] - 180, size: 34, align: RIGHT, ...pen(INK.yellow, 4) }), WRITE),
  pause(1),
];
