import { arrow, box, CENTER, cylinder, draw, line, loop, pause, PEN_SPEED, person, RIGHT, textWidth, travel, write } from "sabbura";
import { cylinderArea, fill, HACHURE, rectArea, SOLID } from "./fx/fill";
import { ANNOTATION, DETAIL, REQUEST, RESPONSE, ROLE_INK, rolePen as pen, SECONDARY, STRUCTURE } from "./fx/roles";
import type { FxStep } from "./fx/themed-plan";

const { write: WRITE, sketch: SKETCH } = PEN_SPEED;

const TITLE = "Client / Server Architecture";
const TITLE_SIZE = 50;
const titleHalf = textWidth(TITLE, TITLE_SIZE) / 2;

const CLIENT = { x: 180, y: 400, w: 380, h: 230 };
const clientX = CLIENT.x + CLIENT.w / 2;
const SERVER = { x: 1320, y: 360, w: 400, h: 300 };
const serverX = SERVER.x + SERVER.w / 2;
const DB = { x: 1430, y: 790, w: 180, h: 170 };

const REQUEST_PATH = "M 580 470 Q 950 410 1300 470";
const RESPONSE_PATH = "M 1300 590 Q 950 650 580 590";
const QUERY_DOWN = `M ${serverX} 670 L ${serverX} 780`;
const QUERY_UP = `M ${serverX} 780 L ${serverX} 670`;

export const FINAL_HOLD_SECONDS = 2.5;

export const BOARD_SCRIPT: FxStep[] = [
  pause(0.4),
  draw(write(TITLE, { x: 960, baseline: 130, size: TITLE_SIZE, align: CENTER, ...pen(STRUCTURE) }), WRITE),
  draw(line([960 - titleHalf, 162], [960 + titleHalf, 156], pen(ANNOTATION)), SKETCH),
  pause(0.5),

  draw(box(CLIENT.x, CLIENT.y, CLIENT.w, CLIENT.h, pen(STRUCTURE)), SKETCH),
  fill(rectArea(CLIENT, 6), SECONDARY, { style: HACHURE }),
  draw(write("Client", { x: clientX, baseline: 535, size: 52, align: CENTER, ...pen(STRUCTURE) }), WRITE),
  draw([290, 370, 450].flatMap((cx) => person(cx, 270, 90, pen(STRUCTURE, 4))), SKETCH),
  draw(write("users", { x: 235, baseline: 310, size: 30, align: RIGHT, ...pen(ANNOTATION) }), WRITE),
  draw(write("browser, mobile app", { x: clientX, baseline: 690, size: 30, align: CENTER, ...pen(ANNOTATION) }), WRITE),
  pause(0.4),

  draw(
    [
      ...box(SERVER.x, SERVER.y, SERVER.w, SERVER.h, pen(STRUCTURE)),
      ...line([SERVER.x + 10, 460], [SERVER.x + SERVER.w - 10, 462], pen(STRUCTURE)),
      ...line([SERVER.x + 10, 560], [SERVER.x + SERVER.w - 10, 558], pen(STRUCTURE)),
    ],
    SKETCH,
  ),
  fill(rectArea(SERVER, 6), ANNOTATION, { style: SOLID }),
  draw(write("Server", { x: serverX, baseline: 430, size: 46, align: CENTER, ...pen(STRUCTURE) }), WRITE),
  draw(write("app logic", { x: serverX, baseline: 524, size: 30, align: CENTER, ...pen(DETAIL) }), WRITE),
  draw(write("auth, rules", { x: serverX, baseline: 624, size: 30, align: CENTER, ...pen(DETAIL) }), WRITE),
  pause(0.4),

  draw(arrow([[580, 470], [950, 440], [1300, 470]], pen(REQUEST)), SKETCH),
  draw(write("request", { x: 940, baseline: 360, size: 40, align: CENTER, ...pen(REQUEST) }), WRITE),
  draw(write("GET /profile", { x: 940, baseline: 415, size: 28, align: CENTER, ...pen(STRUCTURE, 4) }), WRITE),
  travel(REQUEST_PATH, ROLE_INK[REQUEST]),

  draw(cylinder(DB.x, DB.y, DB.w, DB.h, pen(STRUCTURE)), SKETCH, 0.3),
  fill(cylinderArea(DB), REQUEST),
  draw(write("Database", { x: DB.x + DB.w + 30, baseline: 890, size: 34, ...pen(STRUCTURE) }), WRITE),
  draw(arrow([[serverX, 670], [serverX, 780]], pen(SECONDARY), 18), SKETCH),
  draw(write("query", { x: serverX + 24, baseline: 738, size: 30, ...pen(SECONDARY) }), WRITE),
  travel(QUERY_DOWN, ROLE_INK[SECONDARY], 0.6),
  travel(QUERY_UP, ROLE_INK[SECONDARY], 0.6, 0.1),

  draw(arrow([[1300, 590], [950, 620], [580, 590]], pen(RESPONSE)), SKETCH, 0.3),
  draw(write("response", { x: 940, baseline: 700, size: 40, align: CENTER, ...pen(RESPONSE) }), WRITE),
  draw(write("200 OK + data", { x: 940, baseline: 752, size: 28, align: CENTER, ...pen(STRUCTURE, 4) }), WRITE),
  travel(RESPONSE_PATH, ROLE_INK[RESPONSE]),
  pause(0.5),

  draw(write("client asks,", { x: CLIENT.x, baseline: 880, size: 44, ...pen(ANNOTATION) }), WRITE),
  draw(write("server answers.", { x: CLIENT.x, baseline: 950, size: 44, ...pen(ANNOTATION) }), WRITE),
  draw(loop(serverX, SERVER.y + SERVER.h / 2, 250, 200, pen(ANNOTATION)), SKETCH, 0.3),
  pause(FINAL_HOLD_SECONDS),
];

