import { ellipse, roughPath, type Point } from "./shapes";
import type { Pen, Stroke } from "./stroke";

/** What a half-length figure is doing; each pose carries the face that goes with it. */
export const FIGURE_POSES = ["stand", "scratch", "idea", "shrug", "point", "laptop", "read", "cheer", "think", "wave", "run"] as const;
export type FigurePose = (typeof FIGURE_POSES)[number];
export const [STAND, SCRATCH, IDEA, SHRUG, POINT, LAPTOP, READ, CHEER, THINK, WAVE, RUN] = FIGURE_POSES;

const FACES = ["calm", "smile", "puzzled", "unsure"] as const;
type Face = (typeof FACES)[number];
const [CALM, SMILE, PUZZLED, UNSURE] = FACES;

/** Paths in a 100 x 150 box: head centred at (50, 28), shoulders at (20, 84) and (80, 84). */
type Sketch = { face: Face; paths: string[] };
const BODY = "M 8 150 C 8 88 22 62 50 60 C 78 62 92 88 92 150 Z";
/** Shoulders down to where a held prop starts, so the prop is not crossed by the body. */
const BUST = "M 10 108 C 10 84 22 62 50 60 C 78 62 90 84 90 108";

const POSES: Record<FigurePose, Sketch> = {
  [STAND]: { face: CALM, paths: [BODY] },
  [SCRATCH]: {
    face: PUZZLED,
    paths: [BODY, "M 82 86 Q 116 70 82 14", "M 76 18 Q 84 6 92 16", "M 92 -6 Q 98 -12 104 -4", "M 98 6 Q 104 0 110 8"],
  },
  [IDEA]: { face: SMILE, paths: [BODY, "M 82 86 Q 108 66 100 20", "M 100 20 L 99 4"] },
  [SHRUG]: { face: UNSURE, paths: [BODY, "M 18 88 Q -4 104 -4 74", "M -12 70 L 2 68", "M 82 88 Q 104 104 104 74", "M 98 68 L 112 70"] },
  [POINT]: { face: CALM, paths: [BODY, "M 82 88 Q 104 90 130 82", "M 130 82 L 142 79"] },
  [LAPTOP]: { face: CALM, paths: [BUST, "M 6 108 L 94 108 L 94 144 L 6 144 Z", "M -6 150 L 106 150", "M 44 126 L 56 126"] },
  [READ]: { face: SMILE, paths: [BUST, "M 50 116 L 6 104 L 6 140 L 50 150 L 94 140 L 94 104 Z", "M 50 116 L 50 150", "M 16 118 L 40 124", "M 60 124 L 84 118"] },
  [CHEER]: { face: SMILE, paths: [BODY, "M 18 88 Q 0 66 4 26", "M 82 88 Q 100 66 96 26"] },
  [THINK]: { face: UNSURE, paths: [BODY, "M 82 88 Q 112 104 92 70 Q 80 54 62 50"] },
  [WAVE]: { face: SMILE, paths: [BODY, "M 82 88 Q 108 70 108 34", "M 114 24 Q 120 32 118 42", "M 122 20 Q 130 32 126 46"] },
  [RUN]: { face: SMILE, paths: ["M 30 150 Q 22 92 50 60 Q 82 66 84 150 Z", "M 24 92 Q 0 100 -6 120", "M 80 88 Q 104 76 118 92", "M -20 70 L -46 70", "M -16 92 L -40 92", "M -12 114 L -34 114"] },
};

const FACE_PATHS: Record<Face, string[]> = {
  [CALM]: ["M 41 25 L 41 28", "M 59 25 L 59 28", "M 43 39 L 57 39"],
  [SMILE]: ["M 41 25 L 41 28", "M 59 25 L 59 28", "M 41 36 Q 50 45 59 36"],
  [PUZZLED]: ["M 41 25 L 41 28", "M 59 25 L 59 28", "M 36 17 L 46 19", "M 54 15 L 64 12", "M 42 40 Q 46 37 50 40 Q 54 43 58 40"],
  [UNSURE]: ["M 41 25 L 41 28", "M 59 25 L 59 28", "M 36 15 L 46 18", "M 54 18 L 64 15", "M 44 40 L 56 38"],
};

export type FigureOptions = { flip?: boolean };

/**
 * A half-length person drawn the way a whiteboard explainer sketches one: head, face, shoulders, then the arms of
 * the pose. `size` is the height from the top of the head to the waist; `flip` mirrors it to face the other way.
 */
export const figure = (pose: FigurePose, cx: number, top: number, size: number, pen: Pen, { flip = false }: FigureOptions = {}): Stroke[] => {
  const scale = size / 150;
  const at = (u: number, v: number): Point => [cx + (flip ? 50 - u : u - 50) * scale, top + v * scale];
  const place = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, u: string, v: string) => at(Number(u), Number(v)).join(" "));
  const sketch = POSES[pose];
  const detail = { ...pen, width: Math.max(2.5, pen.width * 0.8) };
  return [
    ...ellipse(cx, top + 28 * scale, 44 * scale, 44 * scale, pen),
    ...FACE_PATHS[sketch.face].flatMap((d) => roughPath(place(d), detail, 0.2)),
    ...sketch.paths.flatMap((d) => roughPath(place(d), pen)),
  ];
};
