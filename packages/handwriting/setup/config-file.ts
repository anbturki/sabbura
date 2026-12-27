import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { generateCode, parseModule } from "magicast";
import type { Settings, SettingsInput } from "../src/settings";
import { refuseLinks } from "./no-links";
import { ENGINE_PACKAGE } from "./packages";

export const CONFIG_FILE = "sabbura.config.ts";
export const CONFIG_DOCS = "https://sabbura.aliturki.com/docs/configuration";

/** What the wizard decides; every other setting is left to its default or to what the person wrote. */
const decided = (settings: Settings): SettingsInput => ({
  language: settings.language,
  videosDir: settings.videosDir,
  frame: settings.frame,
  board: { color: settings.board.color },
  pen: { color: settings.pen.color, accent: settings.pen.accent },
  narration: settings.narration.voiceId
    ? { source: settings.narration.source, voiceId: settings.narration.voiceId, model: settings.narration.model }
    : { source: settings.narration.source },
  transcription: { provider: settings.transcription.provider },
  teleprompter: { enabled: settings.teleprompter.enabled },
});

const literal = (value: unknown): string => {
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  return `{ ${Object.entries(value).map(([key, inner]) => `${key}: ${literal(inner)}`).join(", ")} }`;
};

export const newConfig = (settings: Settings) => `import { defineConfig } from "${ENGINE_PACKAGE}";

// Every setting and its default: ${CONFIG_DOCS}
export default defineConfig({
${Object.entries(decided(settings))
  .map(([key, value]) => `  ${key}: ${literal(value)},`)
  .join("\n")}
});
`;

type ConfigNode = Record<string, unknown>;
const isNode = (value: unknown): value is ConfigNode => typeof value === "object" && value !== null;

const updated = (source: string, settings: Settings) => {
  const file = parseModule(source);
  const exported: unknown = file.exports.default;
  const input: unknown = isNode(exported) && exported.$type === "function-call" ? (exported.$args as unknown[])[0] : undefined;
  if (!isNode(input)) throw new Error(`${CONFIG_FILE} must end with "export default defineConfig({ ... })"; change it by hand, or put that line back`);
  for (const [key, value] of Object.entries(decided(settings))) {
    if (!isNode(value)) {
      if (input[key] !== value) input[key] = value;
      continue;
    }
    const group = input[key];
    if (!isNode(group)) {
      input[key] = value;
      continue;
    }
    for (const [name, inner] of Object.entries(value)) if (group[name] !== inner) group[name] = inner;
  }
  return `${generateCode(file).code.trimEnd()}\n`;
};

/** The file as it will be: a new one, or the person's own with only the wizard's answers changed. */
export const configText = async (root: string, settings: Settings) => {
  const path = join(root, CONFIG_FILE);
  if (!existsSync(path)) return newConfig(settings);
  return updated(await readFile(path, "utf8"), settings);
};

export const checkConfigFile = (root: string) => refuseLinks(root, join(root, CONFIG_FILE));

export const saveConfig = async (root: string, text: string) => {
  checkConfigFile(root);
  await writeFile(join(root, CONFIG_FILE), text);
};
