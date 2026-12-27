import { getBoundingBox, normalizePath, translatePath } from "@remotion/paths";
import { AREF_RUQAA, FONTS, OUTLINE, SHADOWS_INTO_LIGHT, VARA, type FontName, type VaraGlyph, type VaraSpec } from "./fonts";
import { outlineWidth, RIGHT_TO_LEFT, writeOutline, type OutlineReveal } from "./outline";
import { toStrokes, type Ink, type Pen, type Stroke } from "./stroke";
import { transformPath } from "./transform";

const LETTER_GAP = 3;
const MIN_GLYPH_WIDTH = 7;
const BASELINE_GLYPHS = "acemnorsuvwxz";
const CAP_GLYPH = "H";

export const ALIGNS = ["left", "center", "right"] as const;
export type Align = (typeof ALIGNS)[number];
export const [LEFT, CENTER, RIGHT] = ALIGNS;

export type TextOptions = Pen & {
  x: number;
  baseline: number;
  /** Capital height in pixels. */
  size: number;
  align?: Align;
  font?: FontName;
  /** Outline fonts only. */
  reveal?: OutlineReveal;
};

type Box = { x1: number; x2: number; y1: number; y2: number };
type PlacedGlyph = { paths: string[]; left: number };

const varaOf = (font: FontName): VaraSpec => {
  const spec = FONTS[font];
  if (spec.kind !== VARA) throw new Error(`"${font}" is not a single-stroke font`);
  return spec;
};

const glyphOf = (font: FontName, char: string): VaraGlyph | undefined => varaOf(font).data.c[char.charCodeAt(0)];

/** Vara stores each path relative to its own start; `dy` places it on the font's shared baseline. */
const rawPaths = (glyph: VaraGlyph, lift: number) =>
  glyph.paths.map((p) => translatePath(normalizePath(p.d), p.mx, p.dy - lift));

const boundsOf = (paths: string[]): Box => {
  const boxes = paths.map(getBoundingBox);
  return {
    x1: Math.min(...boxes.map((b) => b.x1)),
    x2: Math.max(...boxes.map((b) => b.x2)),
    y1: Math.min(...boxes.map((b) => b.y1)),
    y2: Math.max(...boxes.map((b) => b.y2)),
  };
};

const median = (font: FontName, values: number[]) => {
  const middle = [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  if (middle === undefined) throw new Error(`Font "${font}" has none of "${BASELINE_GLYPHS}" to find its baseline`);
  return middle;
};

/** Baseline and capital height read off the glyphs themselves, so a new font needs no hand-measured numbers. */
const measure = (font: FontName) => {
  const bottoms = BASELINE_GLYPHS.split("")
    .map((char) => glyphOf(font, char))
    .filter((glyph): glyph is VaraGlyph => glyph !== undefined)
    .map((glyph) => boundsOf(rawPaths(glyph, 0)).y2);
  const baseline = median(font, bottoms);
  const cap = glyphOf(font, CAP_GLYPH);
  const capHeight = cap ? baseline - boundsOf(rawPaths(cap, 0)).y1 : baseline / 3;
  return { baseline, capHeight };
};

const metricsCache = new Map<FontName, ReturnType<typeof measure>>();
const metricsOf = (font: FontName) => {
  const cached = metricsCache.get(font);
  if (cached) return cached;
  const measured = measure(font);
  metricsCache.set(font, measured);
  return measured;
};

const layoutLine = (text: string, font: FontName) => {
  const { baseline } = metricsOf(font);
  const { rise = {}, data } = varaOf(font);
  const placed: PlacedGlyph[] = [];
  let cursor = 0;
  for (const char of text) {
    const glyph = glyphOf(font, char);
    if (!glyph) {
      cursor += data.p.space;
      continue;
    }
    const paths = rawPaths(glyph, baseline + (rise[char] ?? 0));
    const { x1, x2 } = boundsOf(paths);
    const inked = x2 - x1;
    const advance = Math.max(inked, MIN_GLYPH_WIDTH);
    placed.push({ paths, left: cursor - x1 + (advance - inked) / 2 });
    cursor += advance + LETTER_GAP;
  }
  return { placed, width: cursor - LETTER_GAP };
};

const alignOffset = (align: Align, width: number) => {
  switch (align) {
    case LEFT:
      return 0;
    case CENTER:
      return -width / 2;
    case RIGHT:
      return -width;
  }
};

export const ARABIC_FONT: FontName = AREF_RUQAA;
let arabicFont: FontName = ARABIC_FONT;
/** Sets the font Arabic text gets when no font is given. Call it before the board script builds its strokes. */
export const setArabicFont = (font: FontName) => {
  arabicFont = font;
};
/** Arabic text gets the Arabic font unless a font is given; everything else the Latin hand. */
const defaultFont = (text: string, latin: FontName = SHADOWS_INTO_LIGHT) => (RIGHT_TO_LEFT.test(text) ? arabicFont : latin);

/** Single-line handwritten text as pen strokes, in writing order. */
const asText = (strokes: Stroke[]): Stroke[] => strokes.map((stroke) => ({ ...stroke, text: true }));

export const write = (text: string, options: TextOptions): Stroke[] => {
  const { x, baseline, size, align = LEFT, font = defaultFont(text), color, width, reveal } = options;
  if (FONTS[font].kind === OUTLINE) {
    const left = x + alignOffset(align, outlineWidth(text, size, font));
    return asText(writeOutline(text, font, { x: left, baseline, size, color, reveal }));
  }
  const scale = size / metricsOf(font).capHeight;
  const line = layoutLine(text, font);
  const originX = x + alignOffset(align, line.width * scale);
  const strokes: Stroke[] = [];
  for (const glyph of line.placed) {
    for (const path of glyph.paths) {
      strokes.push(...toStrokes(transformPath(translatePath(path, glyph.left, 0), scale, originX, baseline), { color, width }));
    }
  }
  return asText(strokes);
};

/** Rendered width of `text` at `size`, for laying out around it. */
export const textWidth = (text: string, size: number, font: FontName = defaultFont(text)) =>
  FONTS[font].kind === OUTLINE ? outlineWidth(text, size, font) : layoutLine(text, font).width * (size / metricsOf(font).capHeight);

export const DIRECTIONS = ["rtl", "ltr"] as const;
export type Direction = (typeof DIRECTIONS)[number];
export const [RTL, LTR] = DIRECTIONS;

/** One run of a mixed line. Arabic text defaults to the Arabic font (`setArabicFont`), anything else to the line's `font`. */
export type LineSegment = { text: string; color?: Ink; font?: FontName };
export type LineOptions = TextOptions & { direction?: Direction };

const WORD_GAP = 0.4;

const fontFor = (segment: LineSegment, latin: FontName) => segment.font ?? defaultFont(segment.text, latin);

const segmentWidths = (segments: LineSegment[], size: number, font: FontName) =>
  segments.map((segment) => textWidth(segment.text, size, fontFor(segment, font)));

/** Width of a mixed line, gaps included. */
export const lineWidth = (segments: LineSegment[], size: number, font: FontName = SHADOWS_INTO_LIGHT) => {
  const widths = segmentWidths(segments, size, font);
  return widths.reduce((sum, w) => sum + w, 0) + WORD_GAP * size * Math.max(0, widths.length - 1);
};

/** Splits a line into runs of right-to-left and other words, so mixed text such as a title can go to `writeLine` as it is. */
export const segmentsOf = (text: string): LineSegment[] =>
  text
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .reduce<LineSegment[]>((segments, word) => {
      const last = segments[segments.length - 1];
      const joins = last !== undefined && RIGHT_TO_LEFT.test(last.text) === RIGHT_TO_LEFT.test(word);
      if (!joins) return [...segments, { text: word }];
      return [...segments.slice(0, -1), { text: `${last.text} ${word}` }];
    }, []);

/**
 * A line mixing scripts, e.g. `[{ text: "الـ" }, { text: "client" }]`: segments are in reading order and,
 * for the default `RTL`, laid out right to left, so an Arabic line can carry Latin words. No bidi algorithm:
 * split the line into segments yourself.
 */
export const writeLine = (segments: LineSegment[], options: LineOptions): Stroke[] => {
  const { x, size, align = LEFT, font = SHADOWS_INTO_LIGHT, direction = RTL } = options;
  const widths = segmentWidths(segments, size, font);
  const total = lineWidth(segments, size, font);
  const left = x + alignOffset(align, total);
  let offset = 0;
  return segments.flatMap((segment, i) => {
    const w = widths[i] ?? 0;
    const at = direction === RTL ? left + total - offset - w : left + offset;
    offset += w + WORD_GAP * size;
    const color = segment.color ?? options.color;
    return write(segment.text, { ...options, x: at, align: LEFT, font: fontFor(segment, font), color });
  });
};
