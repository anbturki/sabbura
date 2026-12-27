import { cameraFromPhrases, type Phrase, type Word, type WordTimeline } from "../../src/timeline";
import { roundSeconds, timelinePath } from "../media";
import { log } from "../output";
import { readJson, writeJson, type Video } from "../project";

type Edits = { kept: [number, number][]; outputSeconds: number };

const toRaw = (seconds: number, kept: [number, number][]) => {
  let elapsed = 0;
  for (const [start, end] of kept) {
    if (seconds <= elapsed + (end - start)) return start + (seconds - elapsed);
    elapsed += end - start;
  }
  return kept[kept.length - 1]?.[1] ?? seconds;
};

const fromRaw = (raw: number, kept: [number, number][]) => {
  let elapsed = 0;
  for (const [start, end] of kept) {
    if (raw < start) return elapsed;
    if (raw <= end) return elapsed + (raw - start);
    elapsed += end - start;
  }
  return elapsed;
};

/**
 * Carries word times across a new cut of the same recording, instead of listening to it again. The edits files hold
 * the `kept` ranges of the raw take, as voice/clean_voice.py writes them.
 */
export const retime = async (video: Video, timelineFile: string, oldEditsFile: string, newEditsFile: string, hold: number) => {
  const before = (await readJson(timelineFile)) as WordTimeline;
  const oldEdits = (await readJson(oldEditsFile)) as Edits;
  const newEdits = (await readJson(newEditsFile)) as Edits;
  const carry = (seconds: number) => roundSeconds(fromRaw(toRaw(seconds, oldEdits.kept), newEdits.kept));

  const words: Word[] = before.words.map((word) => ({ ...word, start: carry(word.start), end: carry(word.end) }));
  const phrases: Phrase[] = before.phrases.map((phrase) => ({ ...phrase, start: carry(phrase.start), end: carry(phrase.end) }));
  const duration = roundSeconds(newEdits.outputSeconds + hold);
  const timeline: WordTimeline = {
    ...before,
    duration,
    voStart: phrases[0]?.start ?? 0,
    scenes: [{ id: 0, start: 0, end: duration }],
    phrases,
    words,
    clips: [{ index: 0, at: 0, from: 0, frames: Math.floor(newEdits.outputSeconds * before.fps) }],
    camera: cameraFromPhrases(phrases, duration),
  };
  await writeJson(timelinePath(video), timeline);
  log.success(`${words.length} words moved from ${before.duration} s to ${duration} s`);
};
