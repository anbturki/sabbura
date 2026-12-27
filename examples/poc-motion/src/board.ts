import { box, CENTER, draw, INK, line, loop, pause, PEN_SPEED, textWidth, write, type Ink, type Point } from "sabbura";
import type { FlowConfig, FlowStage } from "./fx/flow";
import { fadeOut, highlighter } from "./fx/highlight";
import { breathe, gear, marchingArrow, statusDot } from "./fx/living";
import { note } from "./fx/note";
import { dimOff, dimOn, mark, type FxStep } from "./fx/plan";

const pen = (color: Ink, width = 4.5) => ({ color, width });
const { write: WRITE, sketch: SKETCH } = PEN_SPEED;
const LABEL = WRITE * 1.5;

const MARKS = ["spike", "fix", "queue", "scale", "calm"] as const;
const [SPIKE, FIX, QUEUE, SCALE, CALM] = MARKS;

const TITLE = "Queues absorb spikes";
const TITLE_SIZE = 50;
const titleHalf = textWidth(TITLE, TITLE_SIZE) / 2;

const MID_Y = 525;
const PRODUCER = { x: 150, w: 200, h: 90 };
const PRODUCER_YS = [330, 480, 630];
const producerX = PRODUCER.x + PRODUCER.w / 2;

const WORKER = { x: 1480, w: 270, h: 140 };
const [W1_CY, W2_CY, W3_CY] = [MID_Y, 345, 705];
const WORKER_CYS = [W1_CY, W2_CY, W3_CY];
const GEAR_R = 34;
const gearAt = (cy: number): Point => [WORKER.x + 64, cy];

const SLOT = 44;
const SLOTS = 12;
const QUEUE_BOX = { x: 690, y: MID_Y - 32, w: SLOT * SLOTS, h: 64 };
const queueX = QUEUE_BOX.x + QUEUE_BOX.w / 2;
const queueHead = QUEUE_BOX.x + QUEUE_BOX.w;

const QUEUE_LABEL = { text: "queue", x: queueX, baseline: 628, size: 40, align: CENTER };
const TAKEAWAY = { text: "spike in, steady stream out", x: 960, baseline: 950, size: 44, align: CENTER };
const FOCUS = { x: 640, y: 262, w: 630, h: 462 };

const busy = (server: number) => ({ signal: `busy:${server}` });

const producer = (y: number): FxStep[] => [
  draw(box(PRODUCER.x, y, PRODUCER.w, PRODUCER.h, pen(INK.white)), SKETCH),
  draw(write("app", { x: producerX, baseline: y + PRODUCER.h / 2 + 13, size: 34, align: CENTER, ...pen(INK.white) }), LABEL, 0.05),
];

const worker = (cy: number, server: number): FxStep[] => {
  const y = cy - WORKER.h / 2;
  const [gx, gy] = gearAt(cy);
  return [
    draw(breathe(box(WORKER.x, y, WORKER.w, WORKER.h, pen(INK.white)), busy(server)), SKETCH),
    draw(gear(gx, gy, GEAR_R, pen(INK.blue, 4), busy(server)), SKETCH, 0.05),
    draw(write("worker", { x: WORKER.x + 172, baseline: cy + 12, size: 34, align: CENTER, ...pen(INK.white) }), LABEL, 0.05),
    draw(statusDot(WORKER.x + WORKER.w - 18, y + 18, pen(INK.green)), SKETCH, 0.05),
  ];
};

const toWorker = (cy: number) => {
  const from: Point = [queueHead + 18, MID_Y];
  const to: Point = [WORKER.x - 16, cy];
  if (cy === MID_Y) return marchingArrow([from, to], pen(INK.green, 4), 18);
  const bend: Point = [1360, (MID_Y + cy) / 2 + (cy - MID_Y) * 0.12];
  return marchingArrow([from, bend, to], pen(INK.green, 4), 18);
};

const queueStrokes = () => [
  ...box(QUEUE_BOX.x, QUEUE_BOX.y, QUEUE_BOX.w, QUEUE_BOX.h, pen(INK.white)),
  ...Array.from({ length: SLOTS - 1 }, (_, i) => QUEUE_BOX.x + SLOT * (i + 1)).flatMap((x) =>
    line([x, QUEUE_BOX.y + 8], [x + 1, QUEUE_BOX.y + QUEUE_BOX.h - 8], pen(INK.white, 3.5)),
  ),
];

export const BOARD_SCRIPT: FxStep[] = [
  pause(0.4),
  draw(write(TITLE, { x: 960, baseline: 130, size: TITLE_SIZE, align: CENTER, ...pen(INK.white) }), WRITE),
  draw(line([960 - titleHalf, 162], [960 + titleHalf, 156], pen(INK.yellow)), SKETCH),
  pause(0.4),

  ...PRODUCER_YS.flatMap(producer),
  draw(write("producers", { x: producerX, baseline: 790, size: 32, align: CENTER, ...pen(INK.yellow) }), LABEL),
  ...worker(W1_CY, 0),
  draw(fadeOut(marchingArrow([[PRODUCER.x + PRODUCER.w + 20, MID_Y], [WORKER.x - 16, MID_Y]], pen(INK.green, 4), 18), { at: FIX }), SKETCH),
  mark(SPIKE),
  draw(fadeOut(write("traffic spike", { x: 900, baseline: 470, size: 32, align: CENTER, ...pen(INK.green) }), { at: FIX }), WRITE),
  pause(0.9),
  draw(fadeOut(write("overloaded!", { x: 1330, baseline: 440, size: 34, align: CENTER, ...pen(INK.red) }), { at: FIX }), WRITE),
  pause(1.0),

  mark(FIX),
  draw(queueStrokes(), SKETCH, 0.6),
  mark(QUEUE),
  draw(marchingArrow([[PRODUCER.x + PRODUCER.w + 20, MID_Y], [QUEUE_BOX.x - 18, MID_Y]], pen(INK.green, 4), 18), SKETCH),
  draw(toWorker(MID_Y), SKETCH),
  draw(write(QUEUE_LABEL.text, { ...QUEUE_LABEL, ...pen(INK.white) }), LABEL),
  draw(write("waits in order", { x: queueX, baseline: 682, size: 30, align: CENTER, ...pen(INK.yellow) }), LABEL),
  note({ cx: queueX, cy: 362, w: 330, h: 140, rotate: -4, lines: ["nothing", "gets dropped"], size: 28 }, LABEL, 0.4),
  pause(0.4),

  ...worker(W2_CY, 1),
  ...worker(W3_CY, 2),
  draw([...toWorker(W2_CY), ...toWorker(W3_CY)], SKETCH),
  mark(SCALE),
  draw(write("more workers", { x: WORKER.x + WORKER.w / 2, baseline: 860, size: 32, align: CENTER, ...pen(INK.yellow) }), LABEL),
  pause(1.2),
  mark(CALM),

  dimOn(FOCUS),
  draw(highlighter(QUEUE_LABEL), WRITE * 0.5, 0.4),
  draw(fadeOut(loop(queueX, MID_Y, QUEUE_BOX.w / 2 + 80, 60, pen(INK.yellow)), { after: 1.2 }), SKETCH, 0.2),
  pause(1.6),
  dimOff(),

  draw(write(TAKEAWAY.text, { ...TAKEAWAY, ...pen(INK.yellow) }), WRITE, 0.4),
  draw(fadeOut(line([960 - textWidth(TAKEAWAY.text, 44) / 2, 978], [960 + textWidth(TAKEAWAY.text, 44) / 2, 973], pen(INK.yellow)), { after: 1 }), SKETCH),
  pause(2),
];

const slot = (i: number): Point => [queueHead - SLOT * (i + 0.5), MID_Y];
const pile = (i: number): Point => {
  const r = 15 * Math.sqrt(i + 0.3);
  const angle = i * 2.39996;
  return [WORKER.x - 30 - Math.abs(r * Math.cos(angle)), MID_Y + r * Math.sin(angle)];
};

const ALL_WORKERS = [0, 1, 2];
const stage = (mark: (typeof MARKS)[number], perSecond: number, line: FlowStage["line"], servers: number[], stress = false): FlowStage => ({
  mark,
  perSecond,
  line,
  servers,
  stress,
});

export const FLOW: FlowConfig = {
  seed: "poc-motion",
  sources: PRODUCER_YS.map((y): Point => [PRODUCER.x + PRODUCER.w + 6, y + PRODUCER.h / 2]),
  servers: WORKER_CYS.map((cy) => ({ at: gearAt(cy), seconds: 0.9 })),
  stages: [
    stage(SPIKE, 2.1, pile, [0], true),
    stage(FIX, 0.9, pile, [0], true),
    stage(QUEUE, 0.9, slot, [0]),
    stage(SCALE, 1.2, slot, ALL_WORKERS),
    stage(CALM, 0.5, slot, ALL_WORKERS),
  ],
  speed: 800,
  radius: 10,
};
