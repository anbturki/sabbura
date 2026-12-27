import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { refuseLinks } from "./no-links";
import { ARABIC, ELEVENLABS, ENGLISH, type Language, type Settings } from "../src/settings";
import { PEN_SFX, soundFile } from "../src/defaults";
import {
  ENGINE_PACKAGE,
  ENGINE_VERSION,
  REACT_TYPES_VERSION,
  REACT_VERSION,
  REMOTION_VERSION,
  TELEPROMPTER_PACKAGE,
  TELEPROMPTER_VERSION,
  TYPESCRIPT_VERSION,
} from "./packages";
import { penScratch } from "./pen-scratch";
import board from "./templates/board.ts.tmpl" with { type: "text" };
import gitignore from "./templates/gitignore.tmpl" with { type: "text" };
import entry from "./templates/index.ts.tmpl" with { type: "text" };
import narration from "./templates/narration.ts.tmpl" with { type: "text" };
import readme from "./templates/README.md.tmpl" with { type: "text" };
import remotionConfig from "./templates/remotion.config.ts.tmpl" with { type: "text" };
import root from "./templates/Root.tsx.tmpl" with { type: "text" };

export type Files = Record<string, string | Uint8Array>;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const slugProblem = (slug: string) => (SLUG.test(slug) ? undefined : "Use small English letters, digits and single dashes, such as my-video");

/** Empty for a title with no Latin letters or digits, such as an Arabic one. */
export const slugOf = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const PACKAGE_MANAGERS = ["npm", "bun", "pnpm", "yarn"] as const;
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];
const [NPM, BUN] = PACKAGE_MANAGERS;

export const packageManager = (agent = process.env.npm_config_user_agent ?? ""): PackageManager =>
  PACKAGE_MANAGERS.find((name) => agent.startsWith(`${name}/`)) ?? NPM;

/** How to call the `sabbura` command, and a script, with each package manager. */
export const execPrefix = (manager: PackageManager) => {
  if (manager === NPM) return "npx sabbura";
  if (manager === BUN) return "bunx sabbura";
  return `${manager} sabbura`;
};
export const runPrefix = (manager: PackageManager) => `${manager} run`;

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`__${name}__`, () => value), template);

const manifest = (name: string, withTeleprompter: boolean) => ({
  name,
  version: "0.0.0",
  private: true,
  type: "module",
  scripts: {
    dev: "sabbura dev",
    render: "sabbura render",
    setup: "sabbura setup",
    typecheck: "tsc --noEmit",
    teleprompter: withTeleprompter ? "sabbura teleprompter" : undefined,
  },
  dependencies: {
    "@remotion/cli": REMOTION_VERSION,
    [ENGINE_PACKAGE]: ENGINE_VERSION,
    [TELEPROMPTER_PACKAGE]: withTeleprompter ? TELEPROMPTER_VERSION : undefined,
    react: REACT_VERSION,
    "react-dom": REACT_VERSION,
    remotion: REMOTION_VERSION,
  },
  devDependencies: { "@types/react": REACT_TYPES_VERSION, typescript: TYPESCRIPT_VERSION },
});

const TSCONFIG = {
  compilerOptions: {
    target: "ES2023",
    lib: ["ES2023", "DOM", "DOM.Iterable"],
    module: "Preserve",
    moduleResolution: "Bundler",
    jsx: "react-jsx",
    types: ["react"],
    strict: true,
    noEmit: true,
    resolveJsonModule: true,
    skipLibCheck: true,
  },
  exclude: ["node_modules", "**/out"],
};

/** The files of a project around its videos. The settings file is written apart, by config-file.ts. */
export const projectFiles = (name: string, settings: Settings, manager: PackageManager): Files => ({
  "package.json": json(manifest(name, settings.teleprompter.enabled)),
  "tsconfig.json": json(TSCONFIG),
  "remotion.config.ts": remotionConfig,
  ".gitignore": gitignore,
  "README.md": fill(readme, { PROJECT: name, RUN: runPrefix(manager), EXEC: execPrefix(manager), VIDEOS: settings.videosDir }),
});

type Sample = { labels: [string, string]; phrases: { text: string; cue: string }[] };
const SAMPLES: Record<Language, Sample> = {
  [ENGLISH]: {
    labels: ["idea", "video"],
    phrases: [
      { text: "Every video starts with an idea.", cue: "idea" },
      { text: "Write it down, and the pen draws it.", cue: "pen" },
      { text: "That is all.", cue: "all" },
    ],
  },
  [ARABIC]: {
    labels: ["فكرة", "فيديو"],
    phrases: [
      { text: "كل فيديو يبدأ بفكرة.", cue: "بفكرة" },
      { text: "اكتبها، والقلم يرسمها.", cue: "والقلم" },
      { text: "هذا كل شيء.", cue: "هذا" },
    ],
  },
};

const compositionId = (slug: string) =>
  slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

/** One new video under `videosDir`, with a sample board and script in the settings' language. */
export const videoFiles = (slug: string, title: string, settings: Settings): Files => {
  const { labels, phrases } = SAMPLES[settings.language];
  const folder = posix.join(settings.videosDir.replaceAll("\\", "/"), slug);
  const up = posix.relative(posix.join(folder, "src"), ".");
  // A person's own recording says other words, so only a made voice gets cues from the sample script.
  const cue = (i: number) => (settings.narration.source === ELEVENLABS ? `, { at: ${JSON.stringify(phrases[i]?.cue)} }` : "");
  const values = {
    ENGINE: ENGINE_PACKAGE,
    CONFIG: `${up}/sabbura.config`,
    ID: compositionId(slug),
    FIRST: labels[0],
    SECOND: labels[1],
    CUE_1: cue(0),
    CUE_2: cue(1),
    CUE_3: cue(2),
    PHRASES: phrases.map(({ text }) => `  { text: ${JSON.stringify(text)} },`).join("\n"),
    TITLE: JSON.stringify(title),
  };
  const cards = phrases.map(({ text }, i) => ({ scene: 1, label: String(i + 1), text }));
  const files: Files = {
    "src/index.ts": fill(entry, values),
    "src/Root.tsx": fill(root, values),
    "src/board.ts": fill(board, values),
    "src/narration.ts": fill(narration, values),
    "src/data/media.json": json({ voice: null, presenter: null, aspect: null }),
    "src/data/timeline.json": json(null),
    "src/data/shaped.json": json({}),
    [`public/${soundFile(PEN_SFX)}`]: penScratch(),
  };
  if (settings.teleprompter.enabled) files["teleprompter.json"] = json({ slug, title, phrases: false, cards });
  return Object.fromEntries(Object.entries(files).map(([path, content]) => [posix.join(folder, path), content]));
};

/** Writes files that do not exist yet; a file already there belongs to the person. */
export const writeFiles = async (folder: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) {
    const target = join(folder, path);
    refuseLinks(folder, target);
    if (existsSync(target)) continue;
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
};
