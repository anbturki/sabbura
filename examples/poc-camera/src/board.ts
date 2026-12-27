import {
  arrow,
  box,
  CENTER,
  cross,
  draw,
  INK,
  LEFT,
  line,
  pause,
  PEN_SPEED,
  textWidth,
  travel,
  write,
  type Align,
  type Ink,
  type Point,
  type Step,
} from "sabbura";
import { padded, type Region, type Size } from "./fx/camera";
import { focus, type CanvasStep } from "./fx/canvas-plan";
import { icon } from "./fx/icons";
import { nest } from "./fx/nest";

const pen = (color: Ink, width = 4.5) => ({ color, width });
/** Brisker than the engine default: the camera moves add their own time. */
const PACE = 1.8;
const WRITE = PEN_SPEED.write * PACE;
const SKETCH = PEN_SPEED.sketch * PACE;

const SAY_GAP = 0.1;

const say = (text: string, x: number, baseline: number, size: number, color: Ink, align: Align = CENTER): Step =>
  draw(write(text, { x, baseline, size, align, ...pen(color, size >= 50 ? 5 : 4.5) }), WRITE, SAY_GAP);

/** A curved arrow and the matching travel path (quadratic through `mid`). */
const curve = (from: Point, mid: Point, to: Point) => {
  const control: Point = [2 * mid[0] - (from[0] + to[0]) / 2, 2 * mid[1] - (from[1] + to[1]) / 2];
  return {
    points: [from, mid, to] as [Point, Point, Point],
    there: `M ${from[0]} ${from[1]} Q ${control[0]} ${control[1]} ${to[0]} ${to[1]}`,
    back: `M ${to[0]} ${to[1]} Q ${control[0]} ${control[1]} ${from[0]} ${from[1]}`,
  };
};

export const BOARD: Size = { w: 3840, h: 2160 };
const WHOLE: Region = { x: 0, y: 0, ...BOARD };
export const START: Region = { x: 120, y: 60, w: 2100, h: 1181 };
const AROUND_RESOLVER: Region = { x: 560, y: 280, w: 2100, h: 1181 };

const TITLE = "How DNS works";
const TITLE_SIZE = 80;
const TITLE_X = 240;

const BROWSER = { x: 480, y: 820 };
const RESOLVER = { x: 1000, y: 620, w: 700, h: 540 };
const ROOT = { x: 2300, y: 420 };
const TLD = { x: 3300, y: 1000 };
const AUTH = { x: 2400, y: 1640 };
const GLOBE = { x: 1640, y: 250 };
const CLOUD = { x: 1380, y: 270 };
const SERVER_SIZE = 200;

const INSIDE = nest({ x: RESOLVER.x + 30, y: RESOLVER.y + 140, w: 640, h: 360 });

const DIVE = padded(INSIDE.region, 1.2);

const ASK = { from: [660, 800] as Point, to: [975, 800] as Point };
const REPLY = { from: [975, 1010] as Point, to: [660, 1010] as Point };
const TO_ROOT = curve([1720, 660], [1950, 480], [2160, 430]);
const TO_TLD = curve([1720, 880], [2440, 860], [3170, 980]);
const TO_AUTH = curve([1720, 1110], [1980, 1480], [2260, 1620]);

const COLUMNS = [180, 640] as const;
const row = (cells: readonly [string, string], baseline: number, color: Ink) =>
  INSIDE.strokes(cells.flatMap((text, i) => write(text, { x: COLUMNS[i] ?? 0, baseline, size: 42, ...pen(color) })));
const inner = (text: string, x: number, baseline: number, color: Ink) =>
  draw(INSIDE.strokes(write(text, { x, baseline, size: 46, ...pen(color) })), WRITE);

const cacheTable: CanvasStep[] = [
  draw(INSIDE.strokes(box(140, 450, 1040, 330, pen(INK.white))), SKETCH),
  inner("cache", 150, 400, INK.gray),
];

const checkCache: CanvasStep[] = [
  inner("example.com?", 1280, 530, INK.white),
  travel(INSIDE.path("M 160 500 L 160 760"), INK.blue, 0.7),
  draw(INSIDE.strokes(cross(1310, 630, 50, pen(INK.red))), SKETCH, 0.2),
  inner("not cached", 1360, 650, INK.red),
  draw(INSIDE.strokes(arrow([[1290, 760], [1760, 760]], pen(INK.green))), SKETCH),
  travel(INSIDE.path("M 1290 760 L 1760 760"), INK.green, 0.6),
];

const saveAnswer: CanvasStep[] = [draw(row(["example.com", "93.184.216.34"], 640, INK.green), WRITE)];

export const BOARD_SCRIPT: CanvasStep[] = [
  pause(0.4),
  draw(write(TITLE, { x: TITLE_X, baseline: 260, size: TITLE_SIZE, ...pen(INK.white, 5.5) }), WRITE),
  draw(line([TITLE_X, 300], [TITLE_X + textWidth(TITLE, TITLE_SIZE), 294], pen(INK.yellow, 5)), SKETCH),
  draw([...icon("cloud", CLOUD.x, CLOUD.y, 200, pen(INK.gray)), ...icon("globe", GLOBE.x, GLOBE.y, 130, pen(INK.gray))], SKETCH),
  pause(0.2),

  draw(icon("browser", BROWSER.x, BROWSER.y, 260, pen(INK.white, 5)), SKETCH),
  say("Browser", BROWSER.x, 1060, 64, INK.white),

  draw(box(RESOLVER.x, RESOLVER.y, RESOLVER.w, RESOLVER.h, pen(INK.white, 5)), SKETCH),
  say("Resolver", RESOLVER.x + 40, RESOLVER.y + 100, 60, INK.white, LEFT),
  draw(icon("magnifier", RESOLVER.x + RESOLVER.w - 80, RESOLVER.y + 75, 80, pen(INK.white)), SKETCH),

  draw(arrow([ASK.from, ASK.to], pen(INK.green)), SKETCH),
  travel(`M ${ASK.from[0]} ${ASK.from[1]} L ${ASK.to[0]} ${ASK.to[1]}`, INK.green, 0.7),

  focus(DIVE, 1.4, 0.2),
  ...cacheTable,
  ...checkCache,
  pause(0.3),
  focus(AROUND_RESOLVER, 1.3),

  draw(icon("server", ROOT.x, ROOT.y, SERVER_SIZE, pen(INK.white, 5)), SKETCH),
  say("Root", ROOT.x, ROOT.y + 190, 56, INK.white),
  draw(arrow(TO_ROOT.points, pen(INK.green)), SKETCH),
  travel(TO_ROOT.there, INK.green, 0.7),
  travel(TO_ROOT.back, INK.pink, 0.6, 0.1),
  say("ask .com", ROOT.x, ROOT.y + 250, 38, INK.pink),

  draw(icon("server", TLD.x, TLD.y, SERVER_SIZE, pen(INK.white, 5)), SKETCH),
  say(".com", TLD.x, TLD.y + 190, 56, INK.white),
  draw(arrow(TO_TLD.points, pen(INK.green)), SKETCH),
  travel(TO_TLD.there, INK.green, 0.7),
  travel(TO_TLD.back, INK.pink, 0.6, 0.1),
  say("ask ns1", TLD.x, TLD.y + 250, 38, INK.pink),

  draw(icon("server", AUTH.x, AUTH.y, SERVER_SIZE, pen(INK.white, 5)), SKETCH),
  say("Nameserver", AUTH.x, AUTH.y + 190, 56, INK.white),
  draw(arrow(TO_AUTH.points, pen(INK.green)), SKETCH),
  travel(TO_AUTH.there, INK.green, 0.7),
  travel(TO_AUTH.back, INK.pink, 0.6, 0.1),
  say("93.184.216.34", AUTH.x, AUTH.y + 250, 38, INK.pink),

  draw(arrow([REPLY.from, REPLY.to], pen(INK.pink)), SKETCH, 0.2),
  travel(`M ${REPLY.from[0]} ${REPLY.from[1]} L ${REPLY.to[0]} ${REPLY.to[1]}`, INK.pink, 0.7),


  focus(DIVE, 1.4, 0.2),
  ...saveAnswer,
  pause(0.3),
  focus(WHOLE, 2.4, 0.2),
  pause(2),
];
