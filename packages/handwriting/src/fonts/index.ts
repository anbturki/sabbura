import { AREF_RUQAA, MARHEY, SHADOWS_INTO_LIGHT, type FontName } from "./names";
import shadowsIntoLight from "./vara/shadows-into-light.json";

export * from "./names";

type VaraPath = { d: string; mx: number; dy: number };
export type VaraGlyph = { paths: VaraPath[]; w: number };
/** A single-stroke font in Vara's JSON format (github.com/akzhy/Vara/tree/master/fonts). */
export type VaraFont = { c: Record<string, VaraGlyph>; p: { space: number } };

/** `vara`: single-stroke pen paths. `outline`: a filled OpenType font, shaped ahead of time by `sabbura shape`. */
export const FONT_KINDS = ["vara", "outline"] as const;
export type FontKind = (typeof FONT_KINDS)[number];
export const [VARA, OUTLINE] = FONT_KINDS;

export type VaraSpec = {
  kind: typeof VARA;
  data: VaraFont;
  /** Font units to lift a glyph the font draws below the line. */
  rise?: Record<string, number>;
};

export type OutlineSpec = {
  kind: typeof OUTLINE;
  /** Font file under src/fonts/outline/, read only by `sabbura shape`. */
  file: string;
  /** The glyph whose height `size` means, as "H" does for Latin. */
  measure: string;
  /** Axis settings for a variable font, e.g. "wght=450". */
  variations?: string[];
};

export type FontSpec = VaraSpec | OutlineSpec;

export const FONTS: Record<FontName, FontSpec> = {
  [SHADOWS_INTO_LIGHT]: { kind: VARA, data: shadowsIntoLight, rise: { "/": 16 } },
  [AREF_RUQAA]: { kind: OUTLINE, file: "aref-ruqaa.ttf", measure: "ا" },
  [MARHEY]: { kind: OUTLINE, file: "marhey.ttf", measure: "ا", variations: ["wght=450"] },
};
