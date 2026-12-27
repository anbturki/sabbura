import { arrow, box, CENTER, cylinder, draw, INK, LEFT, pause, PEN_SPEED, travel, write, type Ink } from "sabbura";
import { fillBlank } from "./fx/blank";
import { dim, restore, tag, wipe, type FxStep } from "./fx/layers";
import { answer, ask, type Question } from "./fx/question";
import { strikeText } from "./fx/strike";

const pen = (color: Ink, width = 4.5) => ({ color, width });
const { write: WRITE, sketch: SKETCH } = PEN_SPEED;
const LONG_LINE = WRITE * 1.5;

const LAYERS = ["actors", "slow", "fixed"] as const;
const [ACTORS, SLOW, FIXED] = LAYERS;

const QUESTION: Question = { text: "Why is the app slow?", x: 960, baseline: 130, size: 54, align: CENTER };

const APP = { x: 170, y: 390, w: 320, h: 150 };
const DB = { x: 1440, y: 350, w: 300, h: 240 };
const CACHE = { x: 800, y: 395, w: 320, h: 140 };
const centreX = (r: { x: number; w: number }) => r.x + r.w / 2;

const LANE = 465;
const APP_OUT = APP.x + APP.w + 30;
const DB_IN = DB.x - 30;
const CACHE_IN = CACHE.x - 20;
const CACHE_OUT = CACHE.x + CACHE.w + 20;
const STAGE_LABEL = { x: APP.x, baseline: 320, size: 36, align: LEFT };

const SLOW_LABEL = { x: (APP_OUT + DB_IN) / 2, baseline: 420, size: 48, align: CENTER };
const FAST_LABEL = { x: (APP_OUT + CACHE_IN) / 2, baseline: 420, size: 44, align: CENTER };

const lane = (from: number, to: number) => `M ${from} ${LANE} L ${to} ${LANE}`;

const roundTrip = (from: number, to: number, color: Ink, seconds: number, gap: number): FxStep[] => [
  travel(lane(from, to), color, seconds, gap),
  travel(lane(to, from), color, seconds, 0.05),
];

const sentence = fillBlank(
  { before: "the fastest query is the one you", answer: "skip" },
  { x: 960, baseline: 860, size: 46, align: CENTER },
  pen(INK.white),
  pen(INK.pink, 5),
);

const reply = answer(QUESTION, "every call hit the database", 34, pen(INK.yellow), pen(INK.green, 5));

export const BOARD_SCRIPT: FxStep[] = [
  pause(0.4),
  draw(ask(QUESTION, pen(INK.white)), LONG_LINE),
  pause(0.6),

  draw(tag(ACTORS, box(APP.x, APP.y, APP.w, APP.h, pen(INK.white))), SKETCH),
  draw(tag(ACTORS, write("App", { x: centreX(APP), baseline: 487, size: 48, align: CENTER, ...pen(INK.white) })), WRITE),
  draw(tag(ACTORS, cylinder(DB.x, DB.y, DB.w, DB.h, pen(INK.white))), SKETCH, 0.3),
  draw(tag(ACTORS, write("Database", { x: centreX(DB), baseline: 665, size: 36, align: CENTER, ...pen(INK.white) })), WRITE),
  draw(tag(SLOW, write("before", { ...STAGE_LABEL, ...pen(INK.yellow) })), WRITE),
  pause(0.3),

  draw(tag(SLOW, arrow([[APP_OUT, LANE], [DB_IN, LANE]], pen(INK.blue))), SKETCH),
  ...roundTrip(APP_OUT, DB_IN, INK.blue, 1.1, 0.2),
  draw(tag(SLOW, write("800 ms", { ...SLOW_LABEL, ...pen(INK.red) })), WRITE, 0.2),
  pause(0.4),
  draw(tag(SLOW, strikeText("800 ms", SLOW_LABEL, pen(INK.red, 5))), SKETCH),
  pause(0.4),

  dim([ACTORS, SLOW], 0.7),
  pause(0.3),
  wipe([SLOW], 1.1),
  restore([ACTORS], 0.5),
  pause(0.3),

  draw(tag(FIXED, write("after", { ...STAGE_LABEL, ...pen(INK.green) })), WRITE),
  draw(tag(FIXED, box(CACHE.x, CACHE.y, CACHE.w, CACHE.h, pen(INK.green))), SKETCH, 0.3),
  draw(tag(FIXED, write("Cache", { x: centreX(CACHE), baseline: 487, size: 44, align: CENTER, ...pen(INK.white) })), WRITE),
  draw(tag(FIXED, arrow([[APP_OUT, LANE], [CACHE_IN, LANE]], pen(INK.green))), SKETCH, 0.3),
  draw(tag(FIXED, arrow([[CACHE_OUT, LANE], [DB_IN, LANE]], pen(INK.gray, 3.5), 18)), SKETCH),
  draw(tag(FIXED, write("only on a miss", { x: (CACHE_OUT + DB_IN) / 2, baseline: 530, size: 28, align: CENTER, ...pen(INK.gray, 4) })), WRITE),
  ...roundTrip(APP_OUT, CACHE_IN, INK.green, 0.3, 0.3),
  ...roundTrip(APP_OUT, CACHE_IN, INK.green, 0.3, 0.1),
  draw(tag(FIXED, write("5 ms", { ...FAST_LABEL, ...pen(INK.green) })), WRITE, 0.2),
  pause(0.5),

  draw(sentence.sentence, LONG_LINE),
  pause(1.2),
  draw(sentence.answer, WRITE * 0.7),
  pause(0.6),

  draw(reply.mark, SKETCH, 0.2),
  draw(reply.text, LONG_LINE),
  pause(1.8),
];
