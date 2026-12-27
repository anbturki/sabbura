import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN } from "../../setup/secrets";
import { transcribeAudio, type CloudflareAccess } from "../../setup/services";
import { CIRCLE, FULL, type Phrase, type Word } from "../../src/timeline";
import { roundSeconds, saveMedia, takeTimeline, timelinePath } from "../media";
import { log, print } from "../output";
import { UserError, writeJson, type Project, type Video } from "../project";
import { ffmpeg, ffprobe } from "../run";

const WINDOW_SECONDS = 120;
const PRESENTER_FILE = "presenter.mp4";
const VOICE_FILE = "voice.m4a";
const LANGUAGE_CODE = /^[a-z]{2,3}$/;

export type RecordingOptions = { words: boolean; language?: string; full: number[]; hold: number };

const access = ({ secrets }: Project): CloudflareAccess => {
  const accountId = secrets[CLOUDFLARE_ACCOUNT_ID]?.value;
  const token = secrets[CLOUDFLARE_API_TOKEN]?.value;
  if (!accountId || !token) throw new UserError(`Word times need ${CLOUDFLARE_ACCOUNT_ID} and ${CLOUDFLARE_API_TOKEN}. Run: sabbura setup\nWithout them, add the recording alone with: sabbura recording`);
  return { accountId, token };
};

type Heard = { text: string; start: number; end: number }[];

const listen = async (project: Project, video: Video, file: string, seconds: number, language: string): Promise<Heard[]> => {
  const keys = access(project);
  const folder = await mkdtemp(join(tmpdir(), "sabbura-words-"));
  const phrases: Heard[] = [];
  try {
    for (let from = 0; from < seconds; from += WINDOW_SECONDS) {
      const part = join(folder, "part.mp3");
      await ffmpeg(project, video, ["-ss", String(from), "-t", String(WINDOW_SECONDS), "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "48k", part]);
      const result = await transcribeAudio(keys, project.settings.transcription.model, new Uint8Array(await readFile(part)), language);
      if (!result.ok) throw new UserError(result.reason);
      const segments = (result.value.segments ?? []).map((segment) =>
        (segment.words ?? []).map((word) => ({ text: word.word.trim(), start: word.start + from, end: word.end + from })),
      );
      phrases.push(...segments.filter((words) => words.length > 0));
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  return phrases;
};

/** The picture's width over its height, or undefined for a voice-only file. */
const aspectOf = async (project: Project, video: Video, file: string) => {
  const size = await ffprobe(project, video, ["-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]);
  const [width, height] = size.split(",").map(Number);
  return width && height ? width / height : undefined;
};

/** Puts your recording in the video, and with `words` also when each word is said, so `at` cues follow you. */
export const recording = async (project: Project, video: Video, path: string, options: RecordingOptions) => {
  const source = resolve(path);
  if (!existsSync(source)) throw new UserError(`There is no file ${source}`);
  const language = options.language ?? project.settings.language;
  if (!LANGUAGE_CODE.test(language)) throw new UserError(`--language is a code such as en or ar (not "${language}")`);
  if (options.words) access(project);

  const aspect = await aspectOf(project, video, source);
  const file = aspect === undefined ? VOICE_FILE : PRESENTER_FILE;
  const target = join(video.dir, "public", file);
  await mkdir(join(video.dir, "public"), { recursive: true });
  const streams = aspect === undefined ? ["-map", "0:a:0", "-c:a", "aac", "-b:a", "192k", "-f", "mp4"] : ["-map", "0:v:0", "-map", "0:a:0", "-c", "copy", "-movflags", "+faststart"];
  if (source !== target) await ffmpeg(project, video, ["-i", source, ...streams, target]);
  const recorded = Number(await ffprobe(project, video, ["-show_entries", "format=duration", "-of", "csv=p=0", target]));

  const heard = options.words ? await listen(project, video, target, recorded, language) : [];
  const words = heard.flatMap((phrase, index): Word[] =>
    phrase.map((word) => ({ scene: 0, phrase: index, text: word.text, start: roundSeconds(word.start), end: roundSeconds(word.end) })),
  );
  const phrases = heard.map((phrase, index): Phrase => ({
    scene: 0,
    index,
    text: phrase.map((word) => word.text).join(" "),
    camera: options.full.includes(index) ? FULL : CIRCLE,
    start: roundSeconds(phrase[0]?.start ?? 0),
    end: roundSeconds(phrase[phrase.length - 1]?.end ?? 0),
  }));
  const duration = roundSeconds(recorded + options.hold);
  await writeJson(timelinePath(video), takeTimeline({ fps: project.settings.frame.fps, duration, words, phrases, recorded }));
  await saveMedia(video, aspect === undefined ? { voice: file, presenter: null } : { voice: null, presenter: file, aspect });

  for (const phrase of phrases) print(`${phrase.index}  ${phrase.start.toFixed(2)}  ${phrase.text}`);
  const timing = options.words ? `${words.length} words in ${phrases.length} phrases, ` : "";
  log.success(`${timing}${recorded.toFixed(2)} s of recording: ${target}`);
};
