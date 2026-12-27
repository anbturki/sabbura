import { getBoundingBox } from "@remotion/paths";
import type { Region } from "../../src/camera";
import { STEP_KINDS, type Step } from "../../src/schedule";
import { print } from "../output";
import type { Project, Video } from "../project";
import { loadSynced } from "./check";

const [DRAW, , , , TOGETHER] = STEP_KINDS;
/** Strokes closer than this join one piece; boxes must overlap by more than this on both axes to count. */
const TOUCH = 6;
const MIN_OVERLAP = 0;
/** Ink wholly inside a drawing this many times its area, with this margin, is in that frame. */
const FRAME_AREA = 2;
const FRAME_MARGIN = 6;

type Box = { x1: number; y1: number; x2: number; y2: number };
type Piece = { step: number; cue: string; text: boolean; box: Box };

const near = (a: Box, b: Box, pad: number) => a.x1 - pad <= b.x2 && b.x1 - pad <= a.x2 && a.y1 - pad <= b.y2 && b.y1 - pad <= a.y2;
const union = (a: Box, b: Box): Box => ({ x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1), x2: Math.max(a.x2, b.x2), y2: Math.max(a.y2, b.y2) });

const clusters = (boxes: Box[]): Box[] => {
  const merged = [...boxes];
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < merged.length && !changed; i++)
      for (let j = i + 1; j < merged.length && !changed; j++) {
        const a = merged[i];
        const b = merged[j];
        if (a && b && near(a, b, TOUCH)) {
          merged[i] = union(a, b);
          merged.splice(j, 1);
          changed = true;
        }
      }
  }
  return merged;
};

const drawSteps = (steps: Step[]): Step[] => steps.flatMap((step) => (step.kind === TOGETHER ? drawSteps(step.steps) : [step]));

const piecesOf = (steps: Step[]): Piece[] =>
  drawSteps(steps).flatMap((step, index) => {
  if (step.kind !== DRAW) return [];
  const cue = typeof step.at === "string" ? step.at : (step.at?.words ?? "");
  const boxesOf = (text: boolean) =>
    step.strokes.filter((stroke) => (stroke.text ?? false) === text).map((stroke) => getBoundingBox(stroke.fill ?? stroke.d)).map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 }));
  return [true, false].flatMap((text) => clusters(boxesOf(text)).map((box) => ({ step: index, cue, text, box })));
});

const describe = (piece: Piece) => `step ${piece.step}${piece.cue ? ` (${piece.cue})` : ""} ${piece.text ? "words" : "drawing"} [${Math.round(piece.box.x1)},${Math.round(piece.box.y1)} - ${Math.round(piece.box.x2)},${Math.round(piece.box.y2)}]`;
const overlap = (a: Box, b: Box) => Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > MIN_OVERLAP && Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > MIN_OVERLAP;

const area = (box: Box) => (box.x2 - box.x1) * (box.y2 - box.y1);
const inside = (inner: Box, outer: Box) =>
  inner.x1 - outer.x1 >= FRAME_MARGIN && outer.x2 - inner.x2 >= FRAME_MARGIN && inner.y1 - outer.y1 >= FRAME_MARGIN && outer.y2 - inner.y2 >= FRAME_MARGIN && area(outer) >= FRAME_AREA * area(inner);
/** Ink wholly inside a frame (a card, a bubble) sits in it rather than on it. */
const framed = (a: Piece, b: Piece) => (!b.text && inside(a.box, b.box)) || (!a.text && inside(b.box, a.box));

/**
 * Lists ink that collides: drawings of different steps whose boxes overlap, words touching a drawing, and ink outside
 * `stage`. Some overlaps are wanted (a cross over an icon), so read each line before moving anything.
 */
export const overlaps = async (project: Project, video: Video, exportName: string, stage?: Region) => {
  const pieces = piecesOf((await loadSynced(project, video, exportName)).steps);
  const lines: string[] = [];
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i];
      const b = pieces[j];
      const clash = a && b && (a.step !== b.step || a.text !== b.text) && overlap(a.box, b.box) && !framed(a, b);
      if (a && b && clash) lines.push(`overlap  ${describe(a)}  x  ${describe(b)}`);
    }
  if (stage) {
    const { x, y, w, h } = stage;
    for (const piece of pieces) if (piece.box.x1 < x || piece.box.y1 < y || piece.box.x2 > x + w || piece.box.y2 > y + h) lines.push(`outside  ${describe(piece)}`);
  }
  for (const line of lines) print(line);
  print(`${lines.length} issue(s) in ${pieces.length} pieces`);
};
