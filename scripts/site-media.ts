/**
 * Makes everything the site shows from the examples: the live board's strokes, and the videos with their pictures.
 * Usage: bun scripts/site-media.ts
 */
import { $ } from "bun";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { VIDEOS } from "../examples/water-cycle/src/Root";
import { steps } from "../examples/water-cycle/src/snippet";
import { plan, type Plan } from "../packages/handwriting/src";

const ROOT = join(import.meta.dir, "..");
const MEDIA = join(ROOT, "site", "public", "media");
/** 1280x720 from a 1920x1080 board. */
const SCALE = 2 / 3;
const CLI = join(ROOT, "packages", "handwriting", "dist", "cli.js");
const CLIPS = [
  { file: "water-cycle", video: "water-cycle", composition: "WaterCycle" },
  { file: "water-cycle-arabic", video: "water-cycle", composition: "WaterCycleArabic" },
  { file: "living-diagram", video: "poc-motion", composition: "PocMotion" },
] as const;

const DECIMALS = /-?\d+\.\d+/g;
const short = (path: string) => path.replace(DECIMALS, (number) => String(Math.round(Number(number) * 10) / 10));

const strokesOf = ({ strokes }: Plan, fps: number) =>
  strokes.map(({ d, fill, length, color, width, start, end }) => ({
    d: short(d),
    fill: fill === undefined ? undefined : short(fill),
    length: Math.ceil(length),
    color,
    width,
    start: Math.round((start / fps) * 100) / 100,
    seconds: Math.round(((end - start) / fps) * 100) / 100,
  }));

const SNIPPET_FPS = 30;
const write = (name: string, content: string) => Bun.write(join(ROOT, "site", "data", name), content);
for (const [language, { PLAN, fps }] of Object.entries(VIDEOS)) await write(`board-${language}.json`, JSON.stringify(strokesOf(PLAN, fps)));
await write("snippet.json", JSON.stringify(strokesOf(plan(steps, SNIPPET_FPS), SNIPPET_FPS)));
await write("snippet.txt", await Bun.file(join(ROOT, "examples", "water-cycle", "src", "snippet.ts")).text());

await mkdir(MEDIA, { recursive: true });
for (const { file, video, composition } of CLIPS) {
  const out = join(MEDIA, `${file}.mp4`);
  await $`node ${CLI} render ${video} --composition ${composition} --out ${out} -- --scale=${SCALE} --crf=24`.cwd(ROOT).quiet();
  await $`ffmpeg -v error -y -sseof -0.2 -i ${out} -frames:v 1 -q:v 3 ${join(MEDIA, `${file}.jpg`)}`;
}
