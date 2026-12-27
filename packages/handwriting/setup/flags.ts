import type { ParseArgsConfig } from "node:util";
import { BOARD_COLOR_NAMES, type BoardColorName } from "../src/palette";
import {
  FRAME_RATES,
  isInsideFolder,
  LANGUAGES,
  NARRATION_SOURCES,
  SHAPES,
  TRANSCRIPTION_PROVIDERS,
  type FrameRate,
  type Language,
  type NarrationSource,
  type Shape,
  type TranscriptionProvider,
} from "../src/settings";
import { INK_NAMES, type InkName } from "../src/palette";

export const SETUP_OPTIONS = {
  shape: { type: "string" },
  fps: { type: "string" },
  language: { type: "string" },
  board: { type: "string" },
  pen: { type: "string" },
  accent: { type: "string" },
  narration: { type: "string" },
  voice: { type: "string" },
  "voice-model": { type: "string" },
  transcription: { type: "string" },
  "videos-dir": { type: "string" },
  teleprompter: { type: "boolean" },
  yes: { type: "boolean", short: "y" },
  help: { type: "boolean", short: "h" },
} as const satisfies ParseArgsConfig["options"];

export type RawFlags = { [K in keyof typeof SETUP_OPTIONS]?: (typeof SETUP_OPTIONS)[K]["type"] extends "boolean" ? boolean : string };

export type Flags = {
  shape?: Shape;
  fps?: FrameRate;
  language?: Language;
  board?: BoardColorName;
  pen?: InkName;
  accent?: InkName;
  narration?: NarrationSource;
  voice?: string;
  voiceModel?: string;
  transcription?: TranscriptionProvider;
  videosDir?: string;
  teleprompter?: boolean;
};

const choice = <T extends string | number>(flag: string, value: string | undefined, allowed: readonly T[]): T | undefined => {
  if (value === undefined) return undefined;
  const found = allowed.find((option) => String(option) === value);
  if (found === undefined) throw new Error(`--${flag} must be one of ${allowed.join(", ")} (not "${value}")`);
  return found;
};

export const parseFlags = (raw: RawFlags): Flags => {
  const videosDir = raw["videos-dir"];
  if (videosDir !== undefined && !isInsideFolder(videosDir)) throw new Error("--videos-dir must be a folder inside the project, such as videos");
  return {
    shape: choice("shape", raw.shape, SHAPES),
    fps: choice("fps", raw.fps, FRAME_RATES),
    language: choice("language", raw.language, LANGUAGES),
    board: choice("board", raw.board, BOARD_COLOR_NAMES),
    pen: choice("pen", raw.pen, INK_NAMES),
    accent: choice("accent", raw.accent, INK_NAMES),
    narration: choice("narration", raw.narration, NARRATION_SOURCES),
    voice: raw.voice,
    voiceModel: raw["voice-model"],
    transcription: choice("transcription", raw.transcription, TRANSCRIPTION_PROVIDERS),
    videosDir,
    teleprompter: raw.teleprompter,
  };
};

export const SETUP_HELP = `  --language <${LANGUAGES.join("|")}>
  --shape <${SHAPES.join("|")}>
  --fps <${FRAME_RATES.join("|")}>
  --board <${BOARD_COLOR_NAMES.join("|")}>
  --pen <${INK_NAMES.join("|")}>
  --accent <same colours as --pen>
  --narration <${NARRATION_SOURCES.join("|")}>
  --voice <ElevenLabs voice id>   --voice-model <ElevenLabs model id>
  --transcription <${TRANSCRIPTION_PROVIDERS.join("|")}>
  --videos-dir <folder inside the project>
  --teleprompter, --no-teleprompter
  -y, --yes    ask nothing: use the flags, the saved settings and the defaults

Keys are read from the environment, never from a flag:
  ELEVENLABS_API_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN`;
