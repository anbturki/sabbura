#!/usr/bin/env node
/// <reference path="../../handwriting/setup/tmpl.d.ts" />
import * as p from "@clack/prompts";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { basename, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { CONFIG_FILE, newConfig, saveConfig } from "../../handwriting/setup/config-file";
import { environmentNote, readSecrets, saveSecrets } from "../../handwriting/setup/keys-file";
import { parseFlags, SETUP_HELP, SETUP_OPTIONS } from "../../handwriting/setup/flags";
import { ENGINE_VERSION } from "../../handwriting/setup/packages";
import { askSettings, askSlug, askTitle, Cancelled, defaultTitle } from "../../handwriting/setup/questions";
import {
  execPrefix,
  packageManager,
  projectFiles,
  runPrefix,
  slugOf,
  slugProblem,
  videoFiles,
  writeFiles,
  type PackageManager,
} from "../../handwriting/setup/scaffold";
import { DEFAULT_SETTINGS, ELEVENLABS, RECORDING } from "../../handwriting/src/settings";

const DEFAULT_FOLDER = "my-video";

const HELP = `Start a project for handwritten board videos.

  npm create sabbura@latest [folder] -- [options]
  bun create sabbura [folder] [options]

  --title "..."                 what the first video is called
  --video <folder>              the first video's folder name
${SETUP_HELP}
  --no-install                  only write the files`;

const OPTIONS = {
  ...SETUP_OPTIONS,
  title: { type: "string" },
  video: { type: "string" },
  install: { type: "boolean", default: true },
  version: { type: "boolean", short: "v" },
} as const;

const print = (text: string) => void process.stdout.write(`${text}\n`);

const install = (root: string, manager: PackageManager) =>
  new Promise<void>((done, fail) => {
    const child = spawn(manager, ["install"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done() : fail(new Error(`${manager} install did not finish. The project is written; try again with: cd ${relative(process.cwd(), root) || "."} && ${manager} install`))));
  });

const run = (root: string, manager: PackageManager, script: string) =>
  new Promise<void>((done) => {
    const child = spawn(manager, ["run", script], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
    child.on("close", () => done());
  });

const folderProblem = (folder: string) => {
  const root = resolve(folder);
  if (existsSync(root) && !statSync(root).isDirectory()) return `${folder} is a file, not a folder. Choose another name`;
  if (existsSync(resolve(root, CONFIG_FILE))) return `${folder} is already a Sabbura project, so it was left as it is. Change its settings with: cd ${folder} && npm install && npx sabbura setup`;
  if (existsSync(root) && readdirSync(root).some((name) => name !== ".git")) return `${folder} is not empty. Choose another folder`;
  return undefined;
};

const askFolder = async () => {
  const typed = await p.text({
    message: "Where should the project go?",
    placeholder: DEFAULT_FOLDER,
    defaultValue: DEFAULT_FOLDER,
    validate: (value) => folderProblem(value || DEFAULT_FOLDER),
  });
  if (p.isCancel(typed)) throw new Cancelled();
  return typed;
};

const main = async () => {
  const { positionals, values } = parseArgs({ options: OPTIONS, allowPositionals: true, allowNegative: true });
  if (values.help) return print(HELP);
  if (values.version) return print(ENGINE_VERSION);
  const interactive = !values.yes && process.stdin.isTTY === true;
  if (!interactive && !values.yes) throw new Error("This is not a terminal. Add --yes to use the flags and the defaults (see --help)");
  const flags = parseFlags(values);
  const manager = packageManager();

  if (interactive) p.intro("Sabbura: videos that write themselves on a blackboard. Ctrl+C stops, and nothing is written before the last answer");
  const folder = positionals[0] ?? (interactive ? await askFolder() : DEFAULT_FOLDER);
  const problem = folderProblem(folder);
  if (problem) throw new Error(problem);
  const root = resolve(folder);

  const typedTitle = values.title ?? (interactive ? await askTitle(flags.language) : undefined);
  const { settings, secrets } = await askSettings({ current: DEFAULT_SETTINGS, saved: readSecrets(undefined), flags, interactive });
  const title = typedTitle ?? defaultTitle(settings.language);
  const suggested = slugOf(title) || "first-video";
  const askedSlug = interactive && slugOf(title) === "" ? await askSlug(slugProblem, suggested) : suggested;
  const slug = values.video ?? askedSlug;
  const badSlug = slugProblem(slug);
  if (badSlug) throw new Error(`--video: ${badSlug}`);

  const name = slugOf(basename(root)) || DEFAULT_FOLDER;
  await mkdir(root, { recursive: true });
  await writeFiles(root, { ...projectFiles(name, settings, manager), ...videoFiles(slug, title, settings) });
  await saveConfig(root, newConfig(settings));
  await saveSecrets(root, secrets);
  p.log.success(`Wrote ${folder}`);
  const note = environmentNote(secrets);
  if (note) p.log.info(note);

  if (values.install) {
    p.log.step(`Installing with ${manager}`);
    await install(root, manager);
  }

  const here = relative(process.cwd(), root);
  const steps = [
    here === "" ? undefined : `cd ${here}`,
    values.install ? undefined : `${manager} install`,
    `${runPrefix(manager)} dev       see the video in the browser`,
    `${runPrefix(manager)} render    make the mp4`,
    settings.narration.source === ELEVENLABS ? `${execPrefix(manager)} voice    read src/narration.ts aloud` : undefined,
    settings.narration.source === RECORDING ? `${execPrefix(manager)} transcribe <file>    add your recording` : undefined,
    settings.teleprompter.enabled ? `${runPrefix(manager)} teleprompter    read your script while you record` : undefined,
  ];
  p.note(steps.filter((step) => step !== undefined).join("\n"), "Next");
  p.log.info("The first render downloads a browser to draw with (about 95 MB).\nRemotion, which makes the video, is free for people and small teams; larger companies need a licence: https://www.remotion.dev/license");

  if (interactive && values.install) {
    const open = await p.confirm({ message: "Open the video in the browser now?" });
    if (open === true) return run(root, manager, "dev");
  }
  p.outro(`What is drawn is in ${settings.videosDir}/${slug}/src/board.ts`);
};

main().catch((cause: unknown) => {
  if (cause instanceof Cancelled) p.cancel("Stopped. Nothing was written");
  else p.log.error(cause instanceof Error ? cause.message : String(cause));
  process.exitCode = 1;
});
