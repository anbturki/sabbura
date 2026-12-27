import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Media } from "../src/video";
import { cameraFromPhrases, CIRCLE, type Phrase, type Word, type WordTimeline } from "../src/timeline";
import { readJson, writeJson, type Video } from "./project";

export const timelinePath = (video: Video) => join(video.dir, "src", "data", "timeline.json");

/** Changes only the given parts of src/data/media.json. */
export const saveMedia = async (video: Video, media: Media) => {
  const path = join(video.dir, "src", "data", "media.json");
  const before = existsSync(path) ? ((await readJson(path)) as Media) : { voice: null, presenter: null, aspect: null };
  await writeJson(path, { ...before, ...media });
};

export const roundSeconds = (seconds: number) => Math.round(seconds * 1000) / 1000;
export const wordsIn = (text: string) => text.split(/\s+/).filter((word) => word.length > 0);

export type Take = { fps: number; duration: number; words: Word[]; phrases: Phrase[]; recorded?: number };

/** The timeline of one take. `recorded` is the length of a recording that plays from the first frame. */
export const takeTimeline = ({ fps, duration, words, phrases, recorded }: Take): WordTimeline => ({
  duration,
  fps,
  voStart: phrases[0]?.start ?? 0,
  scenes: [{ id: 0, start: 0, end: duration }],
  phrases,
  words,
  clips: recorded === undefined ? [] : [{ index: 0, at: 0, from: 0, frames: Math.floor(recorded * fps) }],
  camera: phrases.length > 0 ? cameraFromPhrases(phrases, duration) : [{ mode: CIRCLE, start: 0, end: duration }],
});
