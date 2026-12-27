import { arrow, box, CENTER, INK, line, loop, pause, RIGHT, write, type Point } from "sabbura";
import { dataCurve, scale, xAxis, yAxis } from "../fx/chart";
import { count, DIGITS, thousands, type CounterMode, type Pulse } from "../fx/counter";
import { dashedLine } from "../fx/dashed";
import type { FxStep } from "../fx/plan";
import { firstCrossing } from "../fx/sample";
import { writeLines } from "../fx/text";
import { draw, pen, SKETCH, SMALL_WRITE, titleSteps, WRITE } from "./common";

const SERVER = { x: 300, y: 360, w: 300, h: 170 };
const serverY = SERVER.y + SERVER.h / 2;
const COUNTER_RIGHT = 520;
const COUNTER_BASELINE = 650;
const COUNTER_SIZE = 56;

export const TRAFFIC_VALUES = [1000, 2000, 4000, 7000, 12000, 20000, 32000, 50000].map(thousands);

export const counterStep = (mode: CounterMode, right: number, baseline: number, pulse?: Pulse): FxStep =>
  count(TRAFFIC_VALUES, {
    x: right,
    baseline,
    size: COUNTER_SIZE,
    mode,
    hold: 0.32,
    pulse,
    suffix: write("req/s", { x: right + 24, baseline, size: 38, ...pen(INK.gray, 4) }),
    ...pen(INK.green, 5),
  });

const PLOT = { left: 900, right: 1740, top: 300, bottom: 800 };
const time = scale([0, 10], [PLOT.left + 10, PLOT.right - 60]);
const load = scale([0, 100], [PLOT.bottom, PLOT.top + 20]);
const LIMIT_Y = load(80);
const LOAD: Point[] = [0, 12, 15, 22, 28, 40, 55, 70, 84, 92, 96].map((v, t) => [time(t), load(v)]);

const xs = xAxis({ from: [PLOT.left, PLOT.bottom], to: [PLOT.right, PLOT.bottom], ticks: [], pen: pen(INK.white), labelPen: pen(INK.gray, 4) });
const ys = yAxis({
  from: [PLOT.left, PLOT.bottom],
  to: [PLOT.left, PLOT.top],
  ticks: [50, 100].map((v) => ({ at: load(v), label: `${v}%` })),
  pen: pen(INK.white),
  labelPen: pen(INK.gray, 4),
});
const [loadLine] = dataCurve(LOAD, pen(INK.blue, 5));
if (!loadLine) throw new Error("load line produced no stroke");
const CROSS = firstCrossing(loadLine, LIMIT_Y) ?? [PLOT.right, LIMIT_Y];

export const TRAFFIC: FxStep[] = [
  pause(0.3),
  ...titleSteps("When traffic grows"),
  pause(0.3),
  draw(box(SERVER.x, SERVER.y, SERVER.w, SERVER.h, pen(INK.white)), SKETCH),
  draw(write("server", { x: SERVER.x + SERVER.w / 2, baseline: serverY + 18, size: 46, align: CENTER, ...pen(INK.white) }), WRITE),
  draw(arrow([[140, serverY], [SERVER.x - 20, serverY]], pen(INK.green)), SKETCH),
  counterStep(DIGITS, COUNTER_RIGHT, COUNTER_BASELINE, { path: `M 140 ${serverY} L ${SERVER.x - 20} ${serverY}`, color: INK.green, seconds: 0.3 }),
  pause(0.2),

  draw([...ys.axis, ...xs.axis], SKETCH, 0.2),
  draw(ys.ticks, SKETCH, 0.05),
  draw(ys.labels, SMALL_WRITE, 0.05),
  draw(write("CPU", { x: PLOT.left + 30, baseline: PLOT.top + 10, size: 30, ...pen(INK.gray, 4) }), SMALL_WRITE),
  draw(write("time", { x: PLOT.right, baseline: PLOT.bottom + 60, size: 30, align: RIGHT, ...pen(INK.gray, 4) }), SMALL_WRITE),
  draw(dashedLine([PLOT.left, LIMIT_Y], [PLOT.right - 20, LIMIT_Y], pen(INK.red, 4)), SKETCH * 2, 0.2),
  draw(write("limit", { x: PLOT.right - 20, baseline: LIMIT_Y + 50, size: 32, align: RIGHT, ...pen(INK.red, 4) }), WRITE),
  draw([loadLine], 950, 0.2),
  pause(0.3),
  draw(loop(CROSS[0], CROSS[1], 46, 40, pen(INK.yellow)), SKETCH),
  draw(writeLines(["add servers", "here"], { x: CROSS[0] - 90, baseline: CROSS[1] - 150, size: 34, align: RIGHT, ...pen(INK.yellow, 4) }, 46), WRITE),
  draw(arrow([[CROSS[0] - 80, CROSS[1] - 80], [CROSS[0] - 42, CROSS[1] - 38]], pen(INK.yellow, 4), 14), SKETCH),
  draw(line([SERVER.x + 30, COUNTER_BASELINE + 26], [COUNTER_RIGHT + 150, COUNTER_BASELINE + 22], pen(INK.yellow, 4)), SKETCH, 0.3),
  pause(1.4),
];
