import {
  applySettings,
  arrow,
  CENTER,
  curve,
  draw,
  icon,
  INK,
  line,
  lineWidth,
  pause,
  registerShaped,
  segmentsOf,
  write,
  writeLine,
  type Pen,
  type Point,
  type Step,
  type Stroke,
} from "sabbura";
import settings from "../../../sabbura.config";
import shaped from "./data/shaped.json";
import type { Labels } from "./labels";

registerShaped(shaped);
const { width, writeSpeed, sketchSpeed } = applySettings(settings);

const WHITE: Pen = { color: INK.white, width: 4.5 };
const YELLOW: Pen = { color: INK.yellow, width: 5 };
const BLUE: Pen = { color: INK.blue, width: 5 };
const GREEN: Pen = { color: INK.green, width: 5 };
const PINK: Pen = { color: INK.pink, width: 5 };

const TITLE_SIZE = 84;
const LABEL_SIZE = 46;

type Place = (x: number) => number;

const wave = (place: Place, y: number, from: number, to: number): Stroke[] => {
  const steps = Math.round((to - from) / 60);
  const points = Array.from({ length: steps + 1 }, (_, i): Point => [place(from + i * 60), y + (i % 2 === 0 ? 0 : -18)]);
  return curve(points, BLUE);
};

const steam = (place: Place, x: number, bottom: number, top: number): Stroke[] => {
  const middle = (bottom + top) / 2;
  return arrow([[place(x), bottom], [place(x + 22), (bottom + middle) / 2], [place(x - 12), middle], [place(x + 6), top]], GREEN);
};

const RAIN_COLUMNS = [1330, 1390, 1450, 1510, 1570, 1630];
const rain = (place: Place): Stroke[] =>
  RAIN_COLUMNS.flatMap((x, i) => {
    const top = i % 2 === 0 ? 470 : 500;
    return [0, 62].flatMap((down) => line([place(x), top + down], [place(x - 14), top + down + 38], BLUE));
  });

/** The same board in any language. `mirrored` turns it around for a language that reads from the right. */
export const waterCycle = (labels: Labels, mirrored: boolean): Step[] => {
  const place: Place = (x) => (mirrored ? width - x : x);
  const label = (text: string, x: number, baseline: number, pen: Pen) => write(text, { x: place(x), baseline, size: LABEL_SIZE, align: CENTER, ...pen });
  const title = segmentsOf(labels.title);
  const half = lineWidth(title, TITLE_SIZE) / 2;
  const middle = width / 2;

  return [
    pause(0.4),
    draw(writeLine(title, { x: middle, baseline: 128, size: TITLE_SIZE, align: CENTER, ...WHITE }), writeSpeed * 1.4),
    draw(line([middle - half, 166], [middle + half, 160], PINK), sketchSpeed),
    draw([...wave(place, 840, 130, 910), ...wave(place, 886, 160, 880), ...wave(place, 932, 200, 860)], sketchSpeed * 1.4),
    draw(label(labels.sea, 520, 1046, BLUE), writeSpeed),
    draw(icon("sun", place(270), 330, 210, YELLOW), sketchSpeed),
    draw(label(labels.sun, 340, 550, YELLOW), writeSpeed * 1.2),
    draw([...steam(place, 670, 800, 560), ...steam(place, 760, 800, 530), ...steam(place, 850, 800, 560)], sketchSpeed),
    draw(label(labels.up, 1060, 700, GREEN), writeSpeed * 1.2),
    draw(icon("cloud", place(820), 370, 260, WHITE), sketchSpeed),
    draw(label(labels.cloud, 1125, 285, WHITE), writeSpeed * 1.2),
    draw(arrow([[place(990), 390], [place(1120), 372], [place(1270), 386]], WHITE), sketchSpeed),
    draw(icon("cloud", place(1480), 340, 330, WHITE), sketchSpeed),
    draw(rain(place), sketchSpeed),
    draw(label(labels.rain, 1780, 560, BLUE), writeSpeed * 1.2),
    draw(curve([[place(1180), 930], [place(1330), 780], [place(1400), 820], [place(1560), 660], [place(1690), 800], [place(1830), 930]], WHITE), sketchSpeed),
    draw(arrow([[place(1400), 905], [place(1250), 962], [place(1100), 950], [place(960), 912]], PINK), sketchSpeed),
    draw(label(labels.back, 1290, 1030, PINK), writeSpeed * 1.2),
    pause(2.5),
  ];
};
