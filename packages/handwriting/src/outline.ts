import { getBoundingBox, getLength, getPointAtLength, getSubpaths, parsePath, reduceInstructions, serializeInstructions, type ReducedInstruction } from "@remotion/paths";
import { FONT_NAMES, type FontName } from "./fonts";
import type { Ink, Stroke } from "./stroke";

/** One shaped glyph in font units (y up), in the order HarfBuzz returns them: visual, left to right. */
export type ShapedGlyph = { id: number; x: number; y: number; mark: boolean };
export type ShapedRun = { advance: number; rtl: boolean; glyphs: ShapedGlyph[] };
export type ShapedFont = {
  upem: number;
  /** Height of the font's `measure` glyph, in font units. */
  measure: number;
  /** SVG outline per glyph id, font units, y up. */
  glyphs: Record<string, string>;
  runs: Record<string, ShapedRun>;
};
/** What `sabbura shape` writes to a video's src/data/shaped.json. */
export type ShapedCache = Record<string, ShapedFont>;

/** How a filled glyph appears: `brush` traces one edge of each contour, right to left; `sweep` wipes each word right to left. */
export const OUTLINE_REVEALS = ["brush", "sweep"] as const;
export type OutlineReveal = (typeof OUTLINE_REVEALS)[number];
export const [BRUSH, SWEEP] = OUTLINE_REVEALS;

/** Arabic and Hebrew blocks: text with any of these shapes right to left and defaults to an Arabic font. */
export const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

const shaped = new Map<FontName, ShapedFont>();
let wanted: Map<FontName, Set<string>> | undefined;

const fontName = (name: string): FontName => {
  const known = FONT_NAMES.find((font) => font === name);
  if (!known) throw new Error(`shaped.json has unknown font "${name}"`);
  return known;
};

/** Makes a video's shaped text available to `write`. Call once, at the top of the board module. */
export const registerShaped = (cache: ShapedCache) => {
  for (const [name, font] of Object.entries(cache)) shaped.set(fontName(name), font);
};

/** Switches missing runs from an error to a record of what to shape; `sabbura shape` reads the result. */
export const collectShapes = () => {
  wanted = new Map();
  return wanted;
};

const EMPTY_RUN: ShapedRun = { advance: 0, rtl: false, glyphs: [] };

const lookup = (font: FontName, text: string): { run: ShapedRun; data?: ShapedFont } => {
  if (wanted) {
    const texts = wanted.get(font) ?? new Set<string>();
    wanted.set(font, texts.add(text));
  }
  const data = shaped.get(font);
  const run = data?.runs[text];
  if (data && run) return { run, data };
  if (wanted) return { run: EMPTY_RUN };
  throw new Error(`"${text}" (${font}) is not shaped yet: run "sabbura shape" (sabbura dev and sabbura render do it for you)`);
};

/** Scales font units to board pixels about the origin, flipping y, then moves to (dx, dy). */
const toBoard = (d: string, scale: number, dx: number, dy: number) => {
  const at = (x: number, y: number) => ({ x: x * scale + dx, y: -y * scale + dy });
  const moved = reduceInstructions(parsePath(d)).map((ins): ReducedInstruction => {
    switch (ins.type) {
      case "M":
      case "L":
        return { type: ins.type, ...at(ins.x, ins.y) };
      case "C": {
        const cp1 = at(ins.cp1x, ins.cp1y);
        const cp2 = at(ins.cp2x, ins.cp2y);
        return { type: "C", cp1x: cp1.x, cp1y: cp1.y, cp2x: cp2.x, cp2y: cp2.y, ...at(ins.x, ins.y) };
      }
      case "Z":
        return ins;
    }
  });
  return serializeInstructions(moved);
};

const SAMPLE_STEP = 3;
type P = { x: number; y: number };

const samples = (contour: string): P[] => {
  const length = getLength(contour);
  const count = Math.max(12, Math.ceil(length / SAMPLE_STEP));
  return Array.from({ length: count }, (_, i) => getPointAtLength(contour, (length * i) / count)).filter((p): p is P => p !== null);
};

/** The contour's two far ends; the pen starts at the right one, or the top one for an upright stroke. */
const ends = (points: P[]) => {
  let best = { a: 0, b: 0, d: -1 };
  points.forEach((p, a) =>
    points.forEach((q, b) => {
      const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      if (d > best.d) best = { a, b, d };
    }),
  );
  const [p, q] = [points[best.a], points[best.b]];
  if (!p || !q) return { start: 0, end: 0 };
  const upright = Math.abs(p.y - q.y) > Math.abs(p.x - q.x);
  const pFirst = upright ? p.y < q.y : p.x > q.x;
  return pFirst ? { start: best.a, end: best.b } : { start: best.b, end: best.a };
};

const signedArea = (points: P[]) =>
  points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    return sum + p.x * q.y - q.x * p.y;
  }, 0) / 2;

/** The whole contour as one pen path, from its start end along the shorter side first, so the first pass runs right to left. */
const tracePath = (points: P[]): string => {
  const { start, end } = ends(points);
  const n = points.length;
  const forward = (end - start + n) % n;
  const step = forward <= n - forward ? 1 : -1;
  const path = Array.from({ length: n + 1 }, (_, i) => points[(start + step * i + n * 2) % n]).filter((p): p is P => p !== undefined);
  return path.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
};

export type OutlineOptions = { x: number; baseline: number; size: number; color: Ink; reveal?: OutlineReveal };

/**
 * The brush runs along both edges of a contour, each pass covering half its width inward, so a width of
 * the stroke's thickness covers it. Thickness is estimated per contour as area over half the perimeter;
 * the factor covers the swells, where a calligraphic stroke is much thicker than its average.
 */
const BRUSH_PER_THICKNESS = 2.5;
const MIN_BRUSH = 4;
const SWEEP_PAD = 0.25;

type PlacedGlyph = { d: string; mark: boolean };

const placeRun = (run: ShapedRun, data: ShapedFont, x: number, baseline: number, scale: number): PlacedGlyph[][] => {
  const words: PlacedGlyph[][] = [[]];
  const ordered = run.rtl ? [...run.glyphs].reverse() : run.glyphs;
  for (const glyph of ordered) {
    const outline = data.glyphs[String(glyph.id)] ?? "";
    if (outline === "") {
      words.push([]);
      continue;
    }
    words[words.length - 1]?.push({ d: toBoard(outline, scale, x + glyph.x * scale, baseline - glyph.y * scale), mark: glyph.mark });
  }
  return words.filter((word) => word.length > 0);
};

/** Bases first, then the dots and marks, the way a hand finishes a word. */
const writingOrder = (word: PlacedGlyph[]) => [...word.filter((g) => !g.mark), ...word.filter((g) => g.mark)];

/** Holes wind the other way from the glyph's biggest contour; their outer contour already covers them. */
const brushStrokes = (glyph: PlacedGlyph, color: Ink): Stroke[] => {
  const contours = getSubpaths(glyph.d).map((d) => {
    const points = samples(d);
    return { points, area: signedArea(points), length: getLength(d) };
  });
  const biggest = contours.reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a), contours[0] ?? { area: 0 });
  return contours
    .filter((contour) => Math.sign(contour.area) === Math.sign(biggest.area))
    .map((contour) => {
      const thickness = (2 * Math.abs(contour.area)) / contour.length;
      const d = tracePath(contour.points);
      return { d, length: getLength(d), color, width: Math.max(MIN_BRUSH, thickness * BRUSH_PER_THICKNESS), fill: glyph.d };
    })
    .filter((stroke) => stroke.length > 0.5);
};

const sweepStroke = (word: PlacedGlyph[], color: Ink, size: number): Stroke => {
  const fill = word.map((g) => g.d).join(" ");
  const box = getBoundingBox(fill);
  const pad = size * SWEEP_PAD;
  const y = (box.y1 + box.y2) / 2;
  const d = `M ${box.x2 + pad} ${y} L ${box.x1 - pad} ${y}`;
  return { d, length: getLength(d), color, width: box.y2 - box.y1 + 2 * pad, fill };
};

/** Width in pixels of shaped text at `size`. */
export const outlineWidth = (text: string, size: number, font: FontName) => {
  const { run, data } = lookup(font, text);
  return data ? run.advance * (size / data.measure) : 0;
};

/** Shaped, filled text as reveal strokes, laid out from its left edge at `x`. */
export const writeOutline = (text: string, font: FontName, options: OutlineOptions): Stroke[] => {
  const { x, baseline, size, color, reveal = BRUSH } = options;
  const { run, data } = lookup(font, text);
  if (!data) return [];
  const scale = size / data.measure;
  const words = placeRun(run, data, x, baseline, scale);
  switch (reveal) {
    case BRUSH:
      return words.flatMap((word) => writingOrder(word).flatMap((glyph) => brushStrokes(glyph, color)));
    case SWEEP:
      return words.map((word) => sweepStroke(word, color, size));
  }
};
