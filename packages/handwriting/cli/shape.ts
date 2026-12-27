import * as hb from "harfbuzzjs";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FONTS, OUTLINE, type FontName } from "../src/fonts";
import { RIGHT_TO_LEFT, type ShapedCache, type ShapedFont, type ShapedRun } from "../src/outline";
import { loadVideo, type Project, type Video } from "./project";

/** Both cli/ and dist/ sit beside src/. */
const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "fonts", "outline");

const shapeFont = async (name: FontName, texts: Set<string>): Promise<ShapedFont> => {
  const spec = FONTS[name];
  if (spec.kind !== OUTLINE) throw new Error(`"${name}" is not an outline font`);
  const file = await readFile(join(FONT_DIR, spec.file));
  const face = new hb.Face(new hb.Blob(new Uint8Array(file).buffer));
  const font = new hb.Font(face);
  const variations = (spec.variations ?? []).map((setting) => {
    const variation = hb.Variation.fromString(setting);
    if (!variation) throw new Error(`"${name}" has an invalid variation "${setting}"`);
    return variation;
  });
  if (variations.length > 0) font.setVariations(variations);
  const glyphs: Record<string, string> = {};
  const shape = (text: string) => {
    const buffer = new hb.Buffer();
    buffer.addText(text);
    const rtl = RIGHT_TO_LEFT.test(text);
    buffer.setDirection(rtl ? hb.Direction.RTL : hb.Direction.LTR);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    const positions = buffer.getGlyphPositions();
    let pen = 0;
    const placed = buffer.getGlyphInfos().map((info, i) => {
      const position = positions[i];
      glyphs[String(info.codepoint)] ??= font.glyphToPath(info.codepoint);
      const mark = face.getGlyphClass(info.codepoint) === hb.GlyphClass.MARK;
      const glyph = { id: info.codepoint, x: pen + (position?.xOffset ?? 0), y: position?.yOffset ?? 0, mark };
      pen += position?.xAdvance ?? 0;
      return glyph;
    });
    return { run: { advance: pen, rtl, glyphs: placed } satisfies ShapedRun, ids: placed.map((g) => g.id) };
  };
  const runs: Record<string, ShapedRun> = {};
  for (const text of [...texts].sort()) runs[text] = shape(text).run;
  const measureGlyph = shape(spec.measure).ids[0];
  const extents = measureGlyph === undefined ? undefined : font.glyphExtents(measureGlyph);
  if (!extents) throw new Error(`"${name}" has no glyph for its measure "${spec.measure}"`);
  return { upem: face.upem, measure: Math.abs(extents.height), glyphs, runs };
};

const EMPTY = "{}\n";

/**
 * Shapes every Arabic string a video writes (joining, lam-alef, marks) with HarfBuzz into src/data/shaped.json.
 * It finds the strings by loading the video, so there is no list to keep. Returns how many there are.
 */
export const shapeVideo = async (project: Project, video: Video): Promise<number> => {
  const out = join(video.dir, "src", "data", "shaped.json");
  if (existsSync(dirname(out)) && !existsSync(out)) await writeFile(out, EMPTY);
  const { wanted = new Map<FontName, Set<string>>() } = await loadVideo(project, video, true);
  const cache: ShapedCache = {};
  for (const [name, texts] of wanted) cache[name] = await shapeFont(name, texts);
  const text = `${JSON.stringify(cache)}\n`;
  const before = existsSync(out) ? await readFile(out, "utf8") : EMPTY;
  if (text !== before) {
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, text);
  }
  return [...wanted.values()].reduce((sum, texts) => sum + texts.size, 0);
};
