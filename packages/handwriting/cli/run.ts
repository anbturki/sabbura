import { spawn, type StdioOptions } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SECRET_NAMES, type SecretName } from "../setup/secrets";
import { packageDir, scratchDir, UserError, type Project, type Video } from "./project";

const FORWARDED = ["SIGTERM", "SIGHUP"] as const;

type RunOptions = { cwd: string; stdio?: StdioOptions; env?: NodeJS.ProcessEnv };

/** Runs a program to its end and gives back what it printed, when its output is piped. */
export const run = (command: string, args: string[], { cwd, stdio = "inherit", env = process.env }: RunOptions): Promise<string> =>
  new Promise((done, fail) => {
    const child = spawn(command, args, { cwd, stdio, env });
    // Ctrl+C reaches the child by itself; a signal sent to this process alone does not.
    const stop = (signal: NodeJS.Signals) => child.kill(signal);
    for (const signal of FORWARDED) process.once(signal, stop);
    let out = "";
    let problems = "";
    child.stdout?.on("data", (chunk: Buffer) => (out += chunk.toString()));
    child.stderr?.on("data", (chunk: Buffer) => (problems += chunk.toString()));
    child.on("error", fail);
    child.on("close", (code, signal) => {
      for (const forwarded of FORWARDED) process.off(forwarded, stop);
      if (code === 0 || signal === "SIGINT" || signal === "SIGTERM") done(out);
      else fail(new UserError(problems.trim() || out.trim() || `${args[1] ?? command} stopped with code ${code ?? signal}`));
    });
  });

const PIPED: StdioOptions = ["ignore", "pipe", "pipe"];

const remotionCli = (project: Project, video: Video) => {
  const dir = packageDir(video.dir, "@remotion/cli") ?? packageDir(project.root, "@remotion/cli");
  if (!dir) throw new UserError("The project's packages are not installed yet. Run: npm install");
  return join(dir, "remotion-cli.js");
};

/** The folder whose node_modules holds Remotion: the project, or the video when it is a package of its own. */
const remotionRoot = (project: Project, video: Video) => (existsSync(join(video.dir, "package.json")) ? video.dir : project.root);

export const hasBrowser = (project: Project, video: Video) => existsSync(join(remotionRoot(project, video), "node_modules", ".remotion"));

/** Both cli/ and dist/ are one level below the package, but only dist/ holds the built file. */
const LOCAL_ONLY = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "local-only.js");

const isSecret = (name: string) => SECRET_NAMES.includes(name as SecretName);
const withoutKeys = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !isSecret(name)));

const flagOf = (arg: string) => arg.split("=")[0] ?? arg;

/** Sabbura's own options, minus the ones the person gave after `--`. */
const merged = (args: string[], extra: string[]) => {
  const given = new Set(extra.filter((arg) => arg.startsWith("--")).map(flagOf));
  return [...args.filter((arg) => !given.has(flagOf(arg))), ...extra];
};

const start = (project: Project, video: Video, args: string[], quiet: boolean) => {
  const cwd = remotionRoot(project, video);
  return run(process.execPath, ["--import", pathToFileURL(LOCAL_ONLY).href, remotionCli(project, video), ...args], { cwd, stdio: quiet ? PIPED : "inherit", env: withoutKeys() });
};

/** Remotion puts the project's .env on its pages, so it is given an empty file instead. */
const emptyEnvFile = async (project: Project) => {
  const file = join(await scratchDir(project.root), "empty.env");
  await writeFile(file, "");
  return file;
};

export const remotion = async (project: Project, video: Video, args: string[], { extra = [], quiet = false }: { extra?: string[]; quiet?: boolean } = {}) =>
  start(project, video, merged([...args, `--env-file=${await emptyEnvFile(project)}`], extra), quiet);

/** Remotion brings its own ffmpeg, so nothing else has to be installed. */
export const ffmpeg = (project: Project, video: Video, args: string[]) => start(project, video, ["ffmpeg", "-v", "error", "-y", ...args], true);
export const ffprobe = async (project: Project, video: Video, args: string[]) => (await start(project, video, ["ffprobe", "-v", "error", ...args], true)).trim();
