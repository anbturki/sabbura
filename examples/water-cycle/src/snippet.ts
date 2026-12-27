import { arrow, box, CENTER, check, draw, INK, write } from "sabbura";

const white = { color: INK.white, width: 4.5 };
const green = { color: INK.green, width: 4.5 };

export const steps = [
  draw(write("board.ts", { x: 170, baseline: 116, size: 48, align: CENTER, ...white }), 800),
  draw(box(40, 40, 260, 120, white), 1600),
  draw(arrow([[330, 100], [470, 100]], green), 1600),
  draw(write("video.mp4", { x: 640, baseline: 116, size: 48, align: CENTER, ...white }), 800),
  draw(check(830, 100, 60, green), 1600),
];
