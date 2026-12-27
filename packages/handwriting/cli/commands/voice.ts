import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ELEVENLABS_API_KEY, looksLikeKey } from "../../setup/secrets";
import { elevenLabsApi } from "../../setup/services";
import type { NarrationPhrase, VoiceSpec } from "../../src/narration";
import type { Settings } from "../../src/settings";
import { CIRCLE, type Phrase, type Word } from "../../src/timeline";
import { roundSeconds, saveMedia, takeTimeline, timelinePath, wordsIn } from "../media";
import { log, print } from "../output";
import { loadNarration, readJson, UserError, writeJson, type Project, type Video } from "../project";
import { ffmpeg } from "../run";

const OUTPUT_FORMAT = "mp3_44100_128";
const VOICE_FILE = "voice.mp3";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isNumbers = (value: unknown): value is number[] => Array.isArray(value) && value.every((n) => typeof n === "number");
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((s) => typeof s === "string");

type Alignment = { characters: string[]; starts: number[]; ends: number[] };
const isAlignment = (value: unknown): value is Alignment =>
  isRecord(value) && isStrings(value.characters) && isNumbers(value.starts) && isNumbers(value.ends);

type Voice = Required<Omit<VoiceSpec, "name">>;

/** The video's own VOICE, or the voice of the settings. */
const voiceOf = (story: Record<string, unknown>, { narration }: Settings): Voice => {
  const own = (isRecord(story.VOICE) ? story.VOICE : {}) as Partial<VoiceSpec>;
  const id = own.id ?? narration.voiceId;
  if (!id) throw new UserError("No voice is chosen yet. Run: sabbura setup");
  return { id, model: own.model ?? narration.model, seed: own.seed ?? narration.seed, leadIn: own.leadIn ?? narration.leadIn };
};

const parseSpeech = (body: unknown): { audio: string; alignment: Alignment } => {
  const given = isRecord(body) && isRecord(body.alignment) ? body.alignment : {};
  const alignment = { characters: given.characters, starts: given.character_start_times_seconds, ends: given.character_end_times_seconds };
  if (!isRecord(body) || typeof body.audio_base64 !== "string" || !isAlignment(alignment)) throw new Error("ElevenLabs sent an answer without audio or word times");
  return { audio: body.audio_base64, alignment };
};

const speak = async (text: string, voice: Voice, api: string, key: string | undefined) => {
  if (!key) throw new UserError(`${ELEVENLABS_API_KEY} is not set. Run: sabbura setup`);
  if (!looksLikeKey(key)) throw new UserError(`${ELEVENLABS_API_KEY} has characters a key never has; copy it again`);
  const response = await fetch(`${api}/v1/text-to-speech/${encodeURIComponent(voice.id)}/with-timestamps?output_format=${OUTPUT_FORMAT}`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ text, model_id: voice.model, seed: voice.seed }),
  });
  if (!response.ok) throw new UserError(`ElevenLabs answered HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return parseSpeech(await response.json());
};

/** Groups characters into space-separated words, giving each to its phrase. */
const wordsOf = (alignment: Alignment, narration: NarrationPhrase[]): Word[] => {
  const phraseOfWord = narration.flatMap((phrase, index) => wordsIn(phrase.text).map(() => index));
  const words: Word[] = [];
  let current: { text: string; start: number; end: number } | undefined;
  const flush = () => {
    if (!current) return;
    const phrase = phraseOfWord[words.length];
    if (phrase === undefined) throw new Error(`more spoken words than the script has (at "${current.text}")`);
    words.push({ scene: 0, phrase, text: current.text, start: roundSeconds(current.start), end: roundSeconds(current.end) });
    current = undefined;
  };
  alignment.characters.forEach((char, i) => {
    const start = alignment.starts[i] ?? 0;
    const end = alignment.ends[i] ?? start;
    if (/\s/.test(char)) return flush();
    current = current ? { ...current, text: current.text + char, end } : { text: char, start, end };
  });
  flush();
  if (words.length !== phraseOfWord.length) throw new Error(`heard ${words.length} words, the script has ${phraseOfWord.length}`);
  return words;
};

const spanOf = (words: Word[], phrase: number) => {
  const own = words.filter((word) => word.phrase === phrase);
  return { start: own[0]?.start ?? 0, end: own[own.length - 1]?.end ?? 0 };
};

type Pacing = { narration: NarrationPhrase[]; leadIn: number; pause: number };

/** Cuts the raw speech halfway between phrases, adds each phrase's pause and delays the whole by the lead-in. */
const paceFilter = (raw: Word[], { narration, leadIn, pause }: Pacing) => {
  const spans = narration.map((_, index) => spanOf(raw, index));
  const cuts = spans.slice(0, -1).map((span, i) => (span.end + (spans[i + 1]?.start ?? span.end)) / 2);
  const parts = narration.map((phrase, i) => {
    const start = `atrim=start=${cuts[i - 1] ?? 0}`;
    const trim = cuts[i] === undefined ? start : `${start}:end=${cuts[i]}`;
    const pad = i === narration.length - 1 ? 0 : (phrase.pauseAfter ?? pause);
    return `[0:a]${trim},asetpts=PTS-STARTPTS,apad=pad_dur=${pad}[p${i}]`;
  });
  const joined = narration.map((_, i) => `[p${i}]`).join("");
  return `${parts.join(";")};${joined}concat=n=${narration.length}:v=0:a=1,adelay=${Math.round(leadIn * 1000)}:all=1[out]`;
};

const pacedWords = (raw: Word[], { narration, leadIn, pause }: Pacing) => {
  const shifts = narration.map((_, index) => narration.slice(0, index).reduce((sum, phrase) => sum + (phrase.pauseAfter ?? pause), leadIn));
  return raw.map((word) => {
    const shift = shifts[word.phrase] ?? leadIn;
    return { ...word, start: roundSeconds(word.start + shift), end: roundSeconds(word.end + shift) };
  });
};

/**
 * Reads the video's script aloud with ElevenLabs. The paid answer is kept, so changing only the pauses costs nothing.
 */
export const voice = async (project: Project, video: Video, dry: boolean) => {
  const story = await loadNarration(project, video);
  const narration = (story.NARRATION ?? []) as NarrationPhrase[];
  if (narration.length === 0) throw new UserError(`${video.slug}/src/narration.ts has no NARRATION to say`);
  const text = narration.map((phrase) => phrase.text).join(" ");
  if (dry) {
    print(`${text}\n${text.length} characters, ${wordsIn(text).length} words`);
    return;
  }
  const { settings } = project;
  const spoken = voiceOf(story, settings);
  const raw = join(video.dir, "src", "data", "voice-raw.mp3");
  const cachePath = join(video.dir, "src", "data", "voice.json");
  const request = { text, voice: spoken.id, model: spoken.model, seed: spoken.seed, format: OUTPUT_FORMAT };
  const hash = createHash("sha256").update(JSON.stringify(request)).digest("hex");
  const cached = existsSync(cachePath) && existsSync(raw) ? await readJson(cachePath) : undefined;

  let alignment: Alignment;
  if (isRecord(cached) && cached.hash === hash && isAlignment(cached.alignment)) {
    log.info("The words did not change, so the saved voice is used again (nothing was sent)");
    alignment = cached.alignment;
  } else {
    log.info(`Sending ${text.length} characters to ElevenLabs (${spoken.model})`);
    const speech = await speak(text, spoken, elevenLabsApi(settings.narration.region), project.secrets[ELEVENLABS_API_KEY]?.value);
    alignment = speech.alignment;
    await mkdir(join(video.dir, "src", "data"), { recursive: true });
    await writeFile(raw, Buffer.from(speech.audio, "base64"));
    await writeJson(cachePath, { hash, voice: spoken.id, model: spoken.model, seed: spoken.seed, characters: text.length, alignment });
  }

  const pacing = { narration, leadIn: spoken.leadIn, pause: settings.narration.pause };
  const heard = wordsOf(alignment, narration);
  await mkdir(join(video.dir, "public"), { recursive: true });
  const out = join(video.dir, "public", VOICE_FILE);
  await ffmpeg(project, video, ["-i", raw, "-filter_complex", paceFilter(heard, pacing), "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "128k", out]);

  const words = pacedWords(heard, pacing);
  const phrases = narration.map((line, index): Phrase => ({ scene: 0, index, text: line.text, camera: line.camera ?? CIRCLE, ...spanOf(words, index) }));
  const duration = roundSeconds((words[words.length - 1]?.end ?? 0) + settings.narration.tail);
  await writeJson(timelinePath(video), takeTimeline({ fps: settings.frame.fps, duration, words, phrases }));
  await saveMedia(video, { voice: VOICE_FILE, presenter: null });
  log.success(`${words.length} words, ${duration} s: ${out}`);
};
