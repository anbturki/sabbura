import {
  arrow,
  box,
  CENTER,
  cylinder,
  draw,
  INK,
  line,
  pause,
  PEN_SPEED,
  textWidth,
  travel,
  write,
  type Ink,
} from "sabbura";
import { divider, erase, split, SPLIT_X, wipePath, type FxStep, type LaneStep } from "./fx";

const pen = (color: Ink, width = 4.5) => ({ color, width });
const { write: WRITE, sketch: SKETCH } = PEN_SPEED;

const TITLE = "Monolith vs Microservices";
const TITLE_SIZE = 50;
const titleHalf = textWidth(TITLE, TITLE_SIZE) / 2;

const LEFT_X = 480;
const RIGHT_X = 1440;
const HEADER_BASELINE = 245;
const NOTE_SIZE = 36;
const PLUS_BASELINE = 800;
const MINUS_BASELINE = 870;

const MONO = { x: 230, y: 300, w: 500, h: 330 };
const ROW = MONO.h / 3;
const MODULES = ["users", "orders", "payments"] as const;

const SERVICE = { y: 300, w: 200, h: 100 };
const SERVICE_XS = [1040, 1310, 1580] as const;
const DB = { y: 480, w: 110, h: 100 };

const ERASE_AREA = { x: 130, y: 740, w: 1660, h: 290 };

const monolith: LaneStep[] = [
  draw(write("Monolith", { x: LEFT_X, baseline: HEADER_BASELINE, size: 44, align: CENTER, ...pen(INK.white) }), WRITE),
  draw(
    [
      ...box(MONO.x, MONO.y, MONO.w, MONO.h, pen(INK.white)),
      ...line([MONO.x + 10, MONO.y + ROW], [MONO.x + MONO.w - 10, MONO.y + ROW + 2], pen(INK.white, 3.5)),
      ...line([MONO.x + 10, MONO.y + 2 * ROW], [MONO.x + MONO.w - 10, MONO.y + 2 * ROW - 2], pen(INK.white, 3.5)),
    ],
    SKETCH,
  ),
  ...MODULES.map((name, i) =>
    draw(write(name, { x: LEFT_X, baseline: MONO.y + ROW * i + ROW / 2 + 14, size: 32, align: CENTER, ...pen(INK.gray, 4) }), WRITE, 0.1),
  ),
  draw(write("one app, one deploy", { x: LEFT_X, baseline: MONO.y + MONO.h + 60, size: 30, align: CENTER, ...pen(INK.yellow) }), WRITE),
  pause(0.4),
  draw(write("+ simple to start", { x: MONO.x, baseline: PLUS_BASELINE, size: NOTE_SIZE, ...pen(INK.green) }), WRITE),
  draw(write("- one bug stops it all", { x: MONO.x, baseline: MINUS_BASELINE, size: NOTE_SIZE, ...pen(INK.red) }), WRITE),
  pause(0.3),
];

const serviceX = (i: number) => (SERVICE_XS[i] ?? 0) + SERVICE.w / 2;
const QUERY_TOP = SERVICE.y + SERVICE.h + 10;
const QUERY_BOTTOM = DB.y - 12;

const microservices: LaneStep[] = [
  draw(write("Microservices", { x: RIGHT_X, baseline: HEADER_BASELINE, size: 44, align: CENTER, ...pen(INK.white) }), WRITE),
  ...MODULES.map((name, i) =>
    draw(
      [
        ...box(SERVICE_XS[i] ?? 0, SERVICE.y, SERVICE.w, SERVICE.h, pen(INK.white)),
        ...write(name, { x: serviceX(i), baseline: SERVICE.y + SERVICE.h / 2 + 14, size: 30, align: CENTER, ...pen(INK.white, 4) }),
      ],
      SKETCH,
    ),
  ),
  draw(
    MODULES.flatMap((_, i) => [
      ...arrow([[serviceX(i), QUERY_TOP], [serviceX(i), QUERY_BOTTOM]], pen(INK.blue), 16),
      ...cylinder(serviceX(i) - DB.w / 2, DB.y, DB.w, DB.h, pen(INK.white, 4)),
    ]),
    SKETCH,
  ),
  travel(`M ${serviceX(1)} ${QUERY_TOP} L ${serviceX(1)} ${QUERY_BOTTOM}`, INK.blue, 0.6),
  draw(write("own data each", { x: RIGHT_X, baseline: DB.y + DB.h + 60, size: 30, align: CENTER, ...pen(INK.yellow) }), WRITE),
  pause(0.4),
  draw(write("+ ship each part alone", { x: SERVICE_XS[0], baseline: PLUS_BASELINE, size: NOTE_SIZE, ...pen(INK.green) }), WRITE),
  draw(write("- many moving parts", { x: SERVICE_XS[0], baseline: MINUS_BASELINE, size: NOTE_SIZE, ...pen(INK.red) }), WRITE),
  pause(0.3),
];

const GROW_ARROW: [[number, number], [number, number], [number, number]] = [
  [MONO.x + MONO.w + 20, MONO.y + ROW * 1.5],
  [SPLIT_X, MONO.y + ROW * 1.5 - 50],
  [SERVICE_XS[0] - 20, SERVICE.y + SERVICE.h / 2],
];

export const BOARD_SCRIPT: FxStep[] = [
  pause(0.4),
  draw(write(TITLE, { x: 960, baseline: 110, size: TITLE_SIZE, align: CENTER, ...pen(INK.white) }), WRITE),
  draw(line([960 - titleHalf, 142], [960 + titleHalf, 136], pen(INK.yellow)), SKETCH),
  draw(divider(180, 1010, pen(INK.gray, 3.5)), SKETCH, 0.3),
  split(monolith, microservices),
  pause(0.6),
  erase(wipePath(ERASE_AREA), 2.8),
  pause(0.3),
  draw(arrow(GROW_ARROW, pen(INK.pink)), SKETCH),
  draw(write("Start as a monolith,", { x: 960, baseline: 840, size: 46, align: CENTER, ...pen(INK.yellow) }), WRITE),
  draw(write("split it when teams and load grow.", { x: 960, baseline: 920, size: 46, align: CENTER, ...pen(INK.pink) }), WRITE),
  pause(2.5),
];
