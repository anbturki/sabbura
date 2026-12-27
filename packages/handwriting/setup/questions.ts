import * as p from "@clack/prompts";
import { BLACK_BOARD, BLUEPRINT_BOARD, BOARD_COLOR_NAMES, SLATE_BOARD, type BoardColorName } from "../src/palette";
import {
  ARABIC,
  CLOUDFLARE,
  ELEVENLABS,
  ENGLISH,
  FRAME_RATES,
  FRAME_SIZES,
  isInsideFolder,
  LANDSCAPE,
  LANGUAGES,
  NARRATION_SOURCES,
  NO_NARRATION,
  NO_TRANSCRIPTION,
  readablePens,
  RECORDING,
  SHAPES,
  SQUARE,
  TRANSCRIPTION_PROVIDERS,
  VERTICAL,
  type Language,
  type NarrationSource,
  type Settings,
  type Shape,
  type TranscriptionProvider,
} from "../src/settings";
import type { InkName } from "../src/palette";
import type { Flags } from "./flags";
import { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, ELEVENLABS_API_KEY, FROM_ENVIRONMENT, looksLikeAccountId, TYPED, type Secret, type Secrets } from "./secrets";
import { checkElevenLabs, transcribeAudio, type Voices } from "./services";
import { silence } from "./wav";

export class Cancelled extends Error {}

const answer = <T>(value: T): Exclude<T, symbol> => {
  if (p.isCancel(value)) throw new Cancelled();
  return value as Exclude<T, symbol>;
};

type Labels<T extends string> = Record<T, { label: string; hint?: string }>;

const LANGUAGE_LABELS: Labels<Language> = {
  [ENGLISH]: { label: "English", hint: "left to right" },
  [ARABIC]: { label: "Arabic", hint: "right to left" },
};
const sizeOf = (shape: Shape) => `${FRAME_SIZES[shape].w}x${FRAME_SIZES[shape].h}`;
const SHAPE_LABELS: Labels<Shape> = {
  [LANDSCAPE]: { label: `Landscape, ${sizeOf(LANDSCAPE)}`, hint: "YouTube, slides" },
  [VERTICAL]: { label: `Vertical, ${sizeOf(VERTICAL)}`, hint: "Shorts, Reels, TikTok" },
  [SQUARE]: { label: `Square, ${sizeOf(SQUARE)}`, hint: "feeds" },
};
const BOARD_LABELS: Labels<BoardColorName> = {
  [BLACK_BOARD]: { label: "Black" },
  [SLATE_BOARD]: { label: "Slate", hint: "the green of a school board" },
  [BLUEPRINT_BOARD]: { label: "Blueprint blue" },
};
const NARRATION_LABELS: Labels<NarrationSource> = {
  [NO_NARRATION]: { label: "None", hint: "the video only has the sound of the pen" },
  [RECORDING]: { label: "My own recording", hint: "voice, or a video of you talking" },
  [ELEVENLABS]: { label: "ElevenLabs", hint: "a made voice; needs an API key and uses its credits" },
};
const TRANSCRIPTION_LABELS: Labels<TranscriptionProvider> = {
  [NO_TRANSCRIPTION]: { label: "None", hint: "drawings keep their own pace instead of following your words" },
  [CLOUDFLARE]: { label: "Cloudflare Workers AI", hint: "drawings start on the word you say; about $0.0005 a minute" },
};

const choose = async <T extends string>(message: string, names: readonly T[], labels: Labels<T>, current: T): Promise<T> => {
  const options = names.map((value) => ({ value, ...labels[value] }));
  return answer(await p.select<string>({ message, options, initialValue: current })) as T;
};

const pens = (names: InkName[], message: string, current: InkName) => {
  const options = names.map((value) => ({ value, label: value }));
  const known = names.includes(current) ? current : names[0];
  return p.select<string>({ message, options, initialValue: known }).then((value) => answer(value) as InkName);
};

const [KEEP, REPLACE, SKIP] = ["keep", "replace", "skip"] as const;
type AfterFailure = typeof REPLACE | typeof SKIP;

const askSecret = async (message: string, saved: Secret | undefined): Promise<Secret> => {
  if (saved) {
    const options = [
      { value: KEEP, label: saved.source === FROM_ENVIRONMENT ? "Use the one from your environment (it is not saved)" : "Keep the saved one" },
      { value: REPLACE, label: "Enter another one" },
    ];
    if (answer(await p.select<string>({ message, options, initialValue: KEEP })) === KEEP) return saved;
  }
  const typed = answer(await p.password({ message, validate: (value) => (value?.trim() ? undefined : "Paste it here, or press Ctrl+C to stop") }));
  return { value: typed.trim(), source: TYPED };
};

const afterFailure = async (skipLabel: string): Promise<AfterFailure> => {
  const options = [
    { value: REPLACE, label: "Enter it again" },
    { value: SKIP, label: skipLabel },
  ];
  return answer(await p.select<string>({ message: "What now?", options, initialValue: REPLACE })) as AfterFailure;
};

const checking = async <T extends { ok: true } | { ok: false; reason: string }>(interactive: boolean, service: string, check: () => Promise<T>): Promise<T> => {
  if (!interactive) return check();
  const spinner = p.spinner();
  spinner.start(`Checking with ${service}`);
  const result = await check();
  if (result.ok) spinner.stop(`${service} accepted it`);
  else spinner.error(result.reason);
  return result;
};

type Context = { current: Settings; saved: Secrets; flags: Flags; interactive: boolean };
type Narrator = { key: Secret; voiceId: string; model: string };

const pickVoice = async ({ current, flags, interactive }: Context, { voices, models }: Voices, language: Language) => {
  const firstVoice = voices[0];
  if (!firstVoice) throw new Error("this ElevenLabs account has no voices; add one to it first");
  const wantedVoice = flags.voice ?? current.narration.voiceId;
  const knownVoice = voices.find((voice) => voice.id === wantedVoice);
  if (flags.voice && !knownVoice) throw new Error(`--voice ${flags.voice} is not a voice of this ElevenLabs account`);
  const speaks = models.filter((model) => model.languages.length === 0 || model.languages.includes(language));
  const wantedModel = flags.voiceModel ?? current.narration.model;
  const knownModel = speaks.find((model) => model.id === wantedModel);
  if (flags.voiceModel && !knownModel) throw new Error(`--voice-model ${flags.voiceModel} cannot speak this language; use one of ${speaks.map((model) => model.id).join(", ")}`);
  const model = knownModel ?? speaks[0];
  if (!model) throw new Error("this ElevenLabs account has no model for this language");
  if (!interactive) return { voiceId: (knownVoice ?? firstVoice).id, model: model.id };
  const voiceId =
    flags.voice ??
    answer(
      await p.autocomplete<string>({
        message: "Which voice? Type to search",
        options: voices.map((voice) => ({ value: voice.id, label: voice.name, hint: voice.about })),
        initialValue: (knownVoice ?? firstVoice).id,
        maxItems: 8,
      }),
    );
  const modelId =
    flags.voiceModel ??
    answer(await p.select<string>({ message: "Which ElevenLabs model?", options: speaks.map(({ id, name }) => ({ value: id, label: name, hint: id })), initialValue: model.id }));
  return { voiceId, model: modelId };
};

/** Undefined when the person goes on without ElevenLabs. */
const askElevenLabs = async (context: Context, language: Language): Promise<Narrator | undefined> => {
  const { current, saved, interactive } = context;
  let known = saved[ELEVENLABS_API_KEY];
  if (!interactive && !known) throw new Error(`--narration ${ELEVENLABS} needs ${ELEVENLABS_API_KEY} in the environment`);
  if (interactive) {
    p.note("ElevenLabs reads your script aloud. Make a key at https://elevenlabs.io/app/settings/api-keys\nwith these permissions: Text to Speech, Voices (read) and Models (read).", "ElevenLabs");
  }
  for (;;) {
    const key = interactive || !known ? await askSecret("ElevenLabs API key", known) : known;
    const result = await checking(interactive, "ElevenLabs", () => checkElevenLabs(key.value, current.narration.region));
    if (result.ok) return { key, ...(await pickVoice(context, result.value, language)) };
    if (!interactive) throw new Error(result.reason);
    if ((await afterFailure("Go on without a voice (run sabbura setup later to add it)")) === SKIP) return undefined;
    known = undefined;
  }
};

const CHECK_SECONDS = 0.5;

const askAccountId = async (saved: Secret | undefined): Promise<Secret> => {
  const typed = await p.text({
    message: saved?.source === FROM_ENVIRONMENT ? "Cloudflare account ID (from your environment; it is not saved)" : "Cloudflare account ID",
    initialValue: saved?.value,
    validate: (value) => (looksLikeAccountId(value?.trim() ?? "") ? undefined : "An account ID is 32 letters and digits"),
  });
  const value = answer(typed).trim();
  return saved?.value === value ? saved : { value, source: TYPED };
};

/** Undefined when the person goes on without word timings. */
const askCloudflare = async ({ current, saved, interactive }: Context, language: Language) => {
  let account = saved[CLOUDFLARE_ACCOUNT_ID];
  let token = saved[CLOUDFLARE_API_TOKEN];
  if (!interactive && !(account && token)) throw new Error(`--transcription ${CLOUDFLARE} needs ${CLOUDFLARE_ACCOUNT_ID} and ${CLOUDFLARE_API_TOKEN} in the environment`);
  if (interactive) {
    p.note(
      "Cloudflare listens to your recording and tells when each word is said.\nOpen https://dash.cloudflare.com/?to=/:account/ai/workers-ai and choose Use REST API:\nthe page makes a token (Workers AI Read and Edit) and shows your account ID.\nThe check sends half a second of silence.",
      "Cloudflare Workers AI",
    );
  }
  for (;;) {
    const accountId = interactive || !account ? await askAccountId(account) : account;
    const key = interactive || !token ? await askSecret("Cloudflare API token", token) : token;
    const check = () => transcribeAudio({ accountId: accountId.value, token: key.value }, current.transcription.model, silence(CHECK_SECONDS), language);
    const result = await checking(interactive, "Cloudflare", check);
    if (result.ok) return { accountId, token: key };
    if (!interactive) throw new Error(result.reason);
    if ((await afterFailure("Go on without word timings (run sabbura setup later to add them)")) === SKIP) return undefined;
    account = accountId;
    token = undefined;
  }
};

export type Answers = { settings: Settings; secrets: Secrets };

/** Asks for every setting a flag does not give, starting from the current ones. Nothing is written here. */
export const askSettings = async (context: Context): Promise<Answers> => {
  const { current, flags, interactive } = context;
  const secrets: Secrets = {};
  const ask = async <T>(given: T | undefined, saved: T, question: () => Promise<T>): Promise<T> => {
    if (given !== undefined) return given;
    return interactive ? question() : saved;
  };

  const language = await ask(flags.language, current.language, () => choose("Which language do you write in?", LANGUAGES, LANGUAGE_LABELS, current.language));
  const shape = await ask(flags.shape, current.frame.shape, () => choose("What shape is the video?", SHAPES, SHAPE_LABELS, current.frame.shape));
  const fps = await ask(flags.fps, current.frame.fps, async () => {
    const options = FRAME_RATES.map((value) => ({ value: value as number, label: `${value} frames a second` }));
    const picked = answer(await p.select<number>({ message: "Frame rate", options, initialValue: current.frame.fps }));
    return FRAME_RATES.find((rate) => rate === picked) ?? current.frame.fps;
  });
  const board = await ask(flags.board, current.board.color, () => choose("Board colour", BOARD_COLOR_NAMES, BOARD_LABELS, current.board.color));
  const readable = readablePens(board);
  const pen = await ask(flags.pen, current.pen.color, () => pens(readable, "Main pen", current.pen.color));
  const accent = await ask(flags.accent, current.pen.accent, () => pens(readable, "Second pen, for what matters most", current.pen.accent));
  for (const color of [pen, accent]) {
    if (!readable.includes(color)) p.log.warn(`The ${color} pen is hard to read on the ${board} board`);
  }

  let narration = await ask(flags.narration, current.narration.source, () => choose("Who speaks?", NARRATION_SOURCES, NARRATION_LABELS, current.narration.source));
  let voice = { voiceId: current.narration.voiceId, model: current.narration.model };
  if (narration === ELEVENLABS) {
    const narrator = await askElevenLabs(context, language);
    if (narrator) {
      voice = { voiceId: narrator.voiceId, model: narrator.model };
      secrets[ELEVENLABS_API_KEY] = narrator.key;
    } else narration = NO_NARRATION;
  }

  const asksTimings = narration === RECORDING;
  let transcription = await ask(flags.transcription, current.transcription.provider, async () => {
    if (!asksTimings) return current.transcription.provider;
    return choose("Should the drawings follow your words?", TRANSCRIPTION_PROVIDERS, TRANSCRIPTION_LABELS, current.transcription.provider);
  });
  if (transcription === CLOUDFLARE && (asksTimings || flags.transcription === CLOUDFLARE)) {
    const access = await askCloudflare(context, language);
    if (access) {
      secrets[CLOUDFLARE_ACCOUNT_ID] = access.accountId;
      secrets[CLOUDFLARE_API_TOKEN] = access.token;
    } else transcription = NO_TRANSCRIPTION;
  }

  const videosDir = await ask(flags.videosDir, current.videosDir, async () => {
    const validate = (value: string | undefined) => (value === undefined || value === "" || isInsideFolder(value) ? undefined : "Use a folder inside the project, such as videos");
    const typed = await p.text({ message: "Where should your videos be kept? (a folder inside the project)", initialValue: current.videosDir, defaultValue: current.videosDir, validate });
    return answer(typed).trim();
  });
  const teleprompter = await ask(flags.teleprompter, current.teleprompter.enabled, async () =>
    answer(await p.confirm({ message: "Add the teleprompter? It shows your script line by line while you record", initialValue: current.teleprompter.enabled })),
  );

  const settings: Settings = {
    ...current,
    language,
    videosDir,
    frame: { shape, fps },
    board: { ...current.board, color: board },
    pen: { ...current.pen, color: pen, accent },
    narration: { ...current.narration, source: narration, ...voice },
    transcription: { ...current.transcription, provider: transcription },
    teleprompter: { ...current.teleprompter, enabled: teleprompter },
  };
  return { settings, secrets };
};

const FIRST_TITLE: Record<Language, string> = { [ENGLISH]: "My first board", [ARABIC]: "سبورتي الأولى" };

export const askTitle = async (language?: Language): Promise<string> => {
  const placeholder = FIRST_TITLE[language ?? ENGLISH];
  return answer(await p.text({ message: "What is the video called? It is written on the board", placeholder, defaultValue: placeholder })).trim();
};
export const defaultTitle = (language: Language) => FIRST_TITLE[language];

export const askSlug = async (validate: (value: string) => string | undefined, initialValue: string): Promise<string> =>
  answer(await p.text({ message: "Folder name for this video (small English letters, digits and -)", initialValue, validate: (value) => validate(value ?? "") }));
