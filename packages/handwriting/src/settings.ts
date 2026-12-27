import type { Size } from "./camera";
import { DEFAULT_HAND, PEN_SPEED, PEN_VOLUME, PRESENTER_CIRCLE } from "./defaults";
import { AREF_RUQAA, MARHEY } from "./fonts/names";
import { BLACK_BOARD, BOARD_COLOR_NAMES, BOARD_COLORS, INK, INK_NAMES, type BoardColorName, type InkName } from "./palette";

export const SHAPES = ["landscape", "vertical", "square"] as const;
export type Shape = (typeof SHAPES)[number];
export const [LANDSCAPE, VERTICAL, SQUARE] = SHAPES;

export const FRAME_SIZES: Record<Shape, Size> = {
  [LANDSCAPE]: { w: 1920, h: 1080 },
  [VERTICAL]: { w: 1080, h: 1920 },
  [SQUARE]: { w: 1080, h: 1080 },
};

export const FRAME_RATES = [24, 25, 30, 50, 60] as const;
export type FrameRate = (typeof FRAME_RATES)[number];

export const LANGUAGES = ["en", "ar"] as const;
export type Language = (typeof LANGUAGES)[number];
export const [ENGLISH, ARABIC] = LANGUAGES;

export const ARABIC_FONT_NAMES = [AREF_RUQAA, MARHEY] as const;
export type ArabicFontName = (typeof ARABIC_FONT_NAMES)[number];

export const NARRATION_SOURCES = ["none", "recording", "elevenlabs"] as const;
export type NarrationSource = (typeof NARRATION_SOURCES)[number];
export const [NO_NARRATION, RECORDING, ELEVENLABS] = NARRATION_SOURCES;

export const ELEVENLABS_REGIONS = ["global", "us", "eu", "in", "sg"] as const;
export type ElevenLabsRegion = (typeof ELEVENLABS_REGIONS)[number];

export const TRANSCRIPTION_PROVIDERS = ["none", "cloudflare"] as const;
export type TranscriptionProvider = (typeof TRANSCRIPTION_PROVIDERS)[number];
export const [NO_TRANSCRIPTION, CLOUDFLARE] = TRANSCRIPTION_PROVIDERS;

export const TRANSCRIPTION_MODELS = ["@cf/openai/whisper-large-v3-turbo"] as const;
export type TranscriptionModel = (typeof TRANSCRIPTION_MODELS)[number];

export type SettingsInput = {
  /** The folder of videos, inside the project. */
  videosDir?: string;
  language?: Language;
  frame?: { shape?: Shape; fps?: FrameRate };
  board?: { color?: BoardColorName; grid?: boolean };
  pen?: {
    color?: InkName;
    accent?: InkName;
    width?: number;
    /** Screen pixels per second for words, and for shapes. */
    writeSpeed?: number;
    sketchSpeed?: number;
    /** 0 draws ruler-straight shapes, 1 is the normal hand. */
    wobble?: number;
    /** Another number draws the same shapes with other small differences. */
    seed?: number;
    /** The bright dot at the tip of the pen. */
    nib?: boolean;
  };
  arabicFont?: ArabicFontName;
  sound?: { pen?: boolean; volume?: number };
  presenter?: { diameter?: number; margin?: number };
  narration?: {
    source?: NarrationSource;
    voiceId?: string;
    model?: string;
    seed?: number;
    region?: ElevenLabsRegion;
    /** Seconds of silence before the first word, between two phrases, and after the last word. */
    leadIn?: number;
    pause?: number;
    tail?: number;
  };
  transcription?: { provider?: TranscriptionProvider; model?: TranscriptionModel };
  studio?: { port?: number };
  teleprompter?: { enabled?: boolean; port?: number };
};

type Resolved<T> = { [K in keyof T]-?: NonNullable<T[K]> extends object ? Resolved<NonNullable<T[K]>> : NonNullable<T[K]> };
export type Settings = Resolved<SettingsInput>;

export const DEFAULT_SETTINGS: Settings = {
  videosDir: "videos",
  language: ENGLISH,
  frame: { shape: LANDSCAPE, fps: 30 },
  board: { color: BLACK_BOARD, grid: false },
  pen: {
    color: "white",
    accent: "yellow",
    width: 4.5,
    writeSpeed: PEN_SPEED.write,
    sketchSpeed: PEN_SPEED.sketch,
    wobble: DEFAULT_HAND.wobble,
    seed: DEFAULT_HAND.seed,
    nib: true,
  },
  arabicFont: AREF_RUQAA,
  sound: { pen: true, volume: PEN_VOLUME },
  presenter: PRESENTER_CIRCLE,
  narration: {
    source: NO_NARRATION,
    voiceId: "",
    model: "eleven_multilingual_v2",
    seed: 7,
    region: "global",
    leadIn: 1.6,
    pause: 0.5,
    tail: 1,
  },
  transcription: { provider: NO_TRANSCRIPTION, model: TRANSCRIPTION_MODELS[0] },
  studio: { port: 3029 },
  teleprompter: { enabled: false, port: 3021 },
};

const fail = (name: string, value: unknown, wanted: string): never => {
  throw new Error(`sabbura.config.ts: ${name} is ${JSON.stringify(value)}, but it must be ${wanted}`);
};

const oneOf = (name: string, value: unknown, allowed: readonly unknown[]) => {
  if (!allowed.includes(value)) fail(name, value, `one of ${allowed.join(", ")}`);
};

const between = (name: string, value: unknown, min: number, max: number) => {
  if (typeof value !== "number" || !(value >= min && value <= max)) fail(name, value, `a number from ${min} to ${max}`);
};

const port = (name: string, value: unknown) => {
  between(name, value, 1024, 65535);
  if (!Number.isInteger(value)) fail(name, value, "a whole number");
};

/** A folder inside the project, so its videos find the installed engine. */
export const isInsideFolder = (path: string) => path.trim() !== "" && !/^([/\\~]|[A-Za-z]:)/.test(path) && !path.split(/[/\\]/).includes("..");

const validate = (settings: Settings) => {
  if (!isInsideFolder(settings.videosDir)) fail("videosDir", settings.videosDir, "a folder inside the project, such as videos");
  oneOf("language", settings.language, LANGUAGES);
  oneOf("frame.shape", settings.frame.shape, SHAPES);
  oneOf("frame.fps", settings.frame.fps, FRAME_RATES);
  oneOf("board.color", settings.board.color, BOARD_COLOR_NAMES);
  oneOf("pen.color", settings.pen.color, INK_NAMES);
  oneOf("pen.accent", settings.pen.accent, INK_NAMES);
  between("pen.width", settings.pen.width, 0.5, 40);
  between("pen.writeSpeed", settings.pen.writeSpeed, 50, 20000);
  between("pen.sketchSpeed", settings.pen.sketchSpeed, 50, 20000);
  between("pen.wobble", settings.pen.wobble, 0, 5);
  between("pen.seed", settings.pen.seed, 1, 2 ** 31 - 1);
  oneOf("arabicFont", settings.arabicFont, ARABIC_FONT_NAMES);
  between("sound.volume", settings.sound.volume, 0, 1);
  between("presenter.diameter", settings.presenter.diameter, 40, 1080);
  between("presenter.margin", settings.presenter.margin, 0, 500);
  oneOf("narration.source", settings.narration.source, NARRATION_SOURCES);
  oneOf("narration.region", settings.narration.region, ELEVENLABS_REGIONS);
  between("narration.leadIn", settings.narration.leadIn, 0, 60);
  between("narration.pause", settings.narration.pause, 0, 60);
  between("narration.tail", settings.narration.tail, 0, 60);
  oneOf("transcription.provider", settings.transcription.provider, TRANSCRIPTION_PROVIDERS);
  oneOf("transcription.model", settings.transcription.model, TRANSCRIPTION_MODELS);
  port("studio.port", settings.studio.port);
  port("teleprompter.port", settings.teleprompter.port);
};

/** Fills in every setting left out of `sabbura.config.ts` and refuses values the engine does not know. */
export const defineConfig = (input: SettingsInput = {}): Settings => {
  const base = DEFAULT_SETTINGS;
  const settings: Settings = {
    videosDir: input.videosDir ?? base.videosDir,
    language: input.language ?? base.language,
    arabicFont: input.arabicFont ?? base.arabicFont,
    frame: { ...base.frame, ...input.frame },
    board: { ...base.board, ...input.board },
    pen: { ...base.pen, ...input.pen },
    sound: { ...base.sound, ...input.sound },
    presenter: { ...base.presenter, ...input.presenter },
    narration: { ...base.narration, ...input.narration },
    transcription: { ...base.transcription, ...input.transcription },
    studio: { ...base.studio, ...input.studio },
    teleprompter: { ...base.teleprompter, ...input.teleprompter },
  };
  validate(settings);
  return settings;
};

const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const MIN_CONTRAST = 3;

/** The pens that stay readable on a board (contrast 3:1, the WCAG 2.2 minimum for large text and graphics). */
export const readablePens = (board: BoardColorName): InkName[] =>
  INK_NAMES.filter((name) => (luminance(INK[name]) + 0.05) / (luminance(BOARD_COLORS[board]) + 0.05) >= MIN_CONTRAST);
