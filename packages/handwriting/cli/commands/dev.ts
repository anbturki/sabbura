import { watch } from "node:fs";
import { join, resolve, sep } from "node:path";
import { log } from "../output";
import type { Project, Video } from "../project";
import { hasBrowser, remotion } from "../run";
import { shapeVideo } from "../shape";

const SETTLE_MS = 150;
const DATA = `data${sep}`;

/** Shapes new Arabic text as soon as a file is saved, so the preview never waits for a command. */
const reshapeOnSave = (project: Project, video: Video) => {
  let timer: NodeJS.Timeout | undefined;
  const reshape = () => shapeVideo(project, video).catch((cause: unknown) => log.warn(cause instanceof Error ? cause.message : String(cause)));
  return watch(join(video.dir, "src"), { recursive: true }, (_, file) => {
    if (file?.startsWith(DATA)) return;
    clearTimeout(timer);
    timer = setTimeout(() => void reshape(), SETTLE_MS);
  });
};

export const dev = async (project: Project, video: Video, extra: string[]) => {
  await shapeVideo(project, video);
  const watcher = reshapeOnSave(project, video);
  try {
    await remotion(project, video, ["studio", video.entry, `--public-dir=${join(video.dir, "public")}`, `--port=${project.settings.studio.port}`], { extra });
  } finally {
    watcher.close();
  }
};

export const BROWSER_NOTE = "The first render downloads a browser to draw with (about 95 MB). It stays in this project's node_modules.";

export const render = async (project: Project, video: Video, options: { composition?: string; out?: string }, extra: string[]) => {
  await shapeVideo(project, video);
  if (!hasBrowser(project, video)) log.info(BROWSER_NOTE);
  const out = options.out ? resolve(options.out) : join(video.dir, "out", `${options.composition ?? video.slug}.mp4`);
  const composition = options.composition === undefined ? [] : [options.composition];
  await remotion(project, video, ["render", video.entry, ...composition, `--output=${out}`, `--public-dir=${join(video.dir, "public")}`], { extra });
  log.success(`Your video is ${out}`);
};
