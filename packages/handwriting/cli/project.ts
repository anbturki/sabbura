import { build } from "esbuild";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Settings } from "../src/settings";
import { CONFIG_FILE } from "../setup/config-file";
import { refuseLinks } from "../setup/no-links";
import { readSecrets } from "../setup/keys-file";
import { ENGINE_PACKAGE } from "../setup/packages";
import type { Secrets } from "../setup/secrets";
import type * as Engine from "../src/index";

export type Project = { root: string; settings: Settings; videosDir: string; secrets: Secrets };
export type Video = { slug: string; dir: string; entry: string };

/** A problem the person can fix: shown without a stack trace. */
export class UserError extends Error {}

export const findRoot = (from = process.cwd()): string | undefined => {
  if (existsSync(join(from, CONFIG_FILE))) return from;
  const parent = dirname(from);
  return parent === from ? undefined : findRoot(parent);
};

const SCRATCH = join("node_modules", ".sabbura");

/** A folder for generated files that still finds the project's packages. */
export const scratchDir = async (root: string) => {
  const dir = join(root, SCRATCH);
  await mkdir(dir, { recursive: true });
  return dir;
};

const REQUIRE_SHIM = 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);';

/** Bundles TypeScript from the project and loads it here, so the commands see the same boards the video does. */
const load = async (root: string, contents: string, resolveDir: string): Promise<Record<string, unknown>> => {
  const file = join(await scratchDir(root), `load-${process.pid}-${Date.now()}.mjs`);
  try {
    await build({
      stdin: { contents, resolveDir, loader: "ts" },
      outfile: file,
      bundle: true,
      platform: "node",
      format: "esm",
      jsx: "automatic",
      banner: { js: REQUIRE_SHIM },
      define: { "process.env.NODE_ENV": '"production"' },
      logLevel: "silent",
    });
    return (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  } catch (cause) {
    throw new UserError(cause instanceof Error ? cause.message : String(cause));
  } finally {
    await rm(file, { force: true });
  }
};

export const loadSettings = async (root: string): Promise<Settings> => {
  const { default: settings } = await load(root, `export { default } from "./${CONFIG_FILE}";`, root);
  return settings as Settings;
};

export const openProject = async (): Promise<Project> => {
  const root = findRoot();
  if (!root) throw new UserError(`No ${CONFIG_FILE} here or in a folder above. Start a project with: npm create sabbura@latest my-video`);
  const settings = await loadSettings(root);
  return { root, settings, videosDir: resolve(root, settings.videosDir), secrets: readSecrets(root) };
};

const ENTRY = join("src", "index.ts");

export const listVideos = ({ videosDir }: Project): string[] => {
  if (!existsSync(videosDir)) return [];
  return readdirSync(videosDir, { withFileTypes: true })
    .filter((item) => item.isDirectory() && existsSync(join(videosDir, item.name, ENTRY)))
    .map((item) => item.name)
    .sort();
};

/** The named video, or the only one there is. */
export const openVideo = (project: Project, slug?: string): Video => {
  const all = listVideos(project);
  const chosen = slug ?? (all.length === 1 ? all[0] : undefined);
  if (chosen === undefined && all.length === 0) throw new UserError(`No videos in ${project.settings.videosDir}/ yet. Make one with: sabbura new my-video "My video"`);
  if (chosen === undefined) throw new UserError(`Which video? ${all.join(", ")}`);
  if (!all.includes(chosen)) throw new UserError(`No video "${chosen}" in ${project.settings.videosDir}/. There is: ${all.join(", ") || "none"}`);
  const dir = join(project.videosDir, chosen);
  return { slug: chosen, dir, entry: join(dir, ENTRY) };
};

export type LoadedVideo = { exports: Record<string, unknown>; wanted?: ReturnType<typeof Engine.collectShapes> };

/** Loads src/Root.tsx. With `collect`, missing Arabic is recorded in `wanted` instead of being an error. */
export const loadVideo = async (project: Project, video: Video, collect = false): Promise<LoadedVideo> => {
  const code = `import { collectShapes } from "${ENGINE_PACKAGE}";
export const wanted = ${collect ? "collectShapes()" : "undefined"};
export const exports = await import("./src/Root.tsx");`;
  return (await load(project.root, code, video.dir)) as LoadedVideo;
};

export const loadNarration = async (project: Project, video: Video) => {
  if (!existsSync(join(video.dir, "src", "narration.ts"))) throw new UserError(`${video.slug}/src/narration.ts is missing: it holds the words to say`);
  return load(project.root, 'export * from "./src/narration";', video.dir);
};

/** A dotted path into an export, such as `SHORTS.0.synced`. */
export const pick = (exports: Record<string, unknown>, path: string): unknown =>
  path.split(".").reduce<unknown>((value, key) => (typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined), exports);

/** The installed folder of a package the project uses. */
export const packageDir = (from: string, name: string): string | undefined => {
  try {
    return dirname(createRequire(join(from, "package.json")).resolve(`${name}/package.json`));
  } catch {
    return undefined;
  }
};

export const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));

export const writeJson = async (path: string, value: unknown) => {
  refuseLinks(dirname(path), path);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
};
