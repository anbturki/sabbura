import type { NarrationPhrase } from "../../src/narration";
import { CIRCLE, type Phrase, type Word } from "../../src/timeline";
import { roundSeconds, takeTimeline, timelinePath, wordsIn } from "../media";
import { log } from "../output";
import { loadNarration, UserError, writeJson, type Project, type Video } from "../project";

const letters = (word: string) => Math.max(1, word.replace(/[^\p{L}\p{N}]/gu, "").length);

/** Guesses when each word of the script will be said, so the cues work before there is a recording. */
export const estimate = async (project: Project, video: Video, wordsPerSecond: number) => {
  const { narration, frame } = project.settings;
  const script = ((await loadNarration(project, video)).NARRATION ?? []) as NarrationPhrase[];
  const all = script.flatMap((phrase) => wordsIn(phrase.text));
  if (all.length === 0) throw new UserError(`${video.slug}/src/narration.ts has no NARRATION to time`);
  const secondsPerLetter = all.length / wordsPerSecond / all.reduce((sum, word) => sum + letters(word), 0);

  const words: Word[] = [];
  const phrases: Phrase[] = [];
  let clock = narration.leadIn;
  script.forEach((phrase, index) => {
    const start = clock;
    for (const text of wordsIn(phrase.text)) {
      const end = clock + letters(text) * secondsPerLetter;
      words.push({ scene: 0, phrase: index, text, start: roundSeconds(clock), end: roundSeconds(end) });
      clock = end;
    }
    phrases.push({ scene: 0, index, text: phrase.text, camera: phrase.camera ?? CIRCLE, start: roundSeconds(start), end: roundSeconds(clock) });
    clock += phrase.pauseAfter ?? narration.pause;
  });
  const duration = roundSeconds(clock + narration.tail);
  await writeJson(timelinePath(video), takeTimeline({ fps: frame.fps, duration, words, phrases }));
  log.success(`${words.length} words in ${phrases.length} phrases, about ${duration} s at ${wordsPerSecond} words a second`);
};
