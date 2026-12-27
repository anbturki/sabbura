import { existsSync } from "node:fs";
import { join } from "node:path";
import { TELEPROMPTER_PACKAGE, TELEPROMPTER_VERSION } from "../../setup/packages";
import type { NarrationPhrase } from "../../src/narration";
import { loadNarration, openVideo, packageDir, UserError, writeJson, type Project } from "../project";
import { run } from "../run";
import { log } from "../output";

export const TELEPROMPTER_ACTIONS = ["open", "add", "page", "export", "mcp"] as const;
export type TeleprompterAction = (typeof TELEPROMPTER_ACTIONS)[number];
const [OPEN, ADD, PAGE, EXPORT, MCP] = TELEPROMPTER_ACTIONS;

const MANIFEST = "teleprompter.json";

const addScript = async (project: Project, slug: string | undefined) => {
  const video = openVideo(project, slug);
  const path = join(video.dir, MANIFEST);
  if (existsSync(path)) throw new UserError(`${path} is already there, with your changes. Edit it in the teleprompter`);
  const narration = ((await loadNarration(project, video)).NARRATION ?? []) as NarrationPhrase[];
  const cards = narration.map(({ text }, i) => ({ scene: 1, label: String(i + 1), text }));
  await writeJson(path, { slug: video.slug, title: video.slug, phrases: false, cards });
  log.success(`${cards.length} lines from src/narration.ts are in ${path}`);
};

export const teleprompter = async (project: Project, action: TeleprompterAction, slug: string | undefined, extra: string[]) => {
  if (action === ADD) return addScript(project, slug);
  const dir = packageDir(project.root, TELEPROMPTER_PACKAGE);
  if (!dir) throw new UserError(`The teleprompter is not installed. Add it with: npm install ${TELEPROMPTER_PACKAGE}@${TELEPROMPTER_VERSION}`);
  const cli = join(dir, "dist", "cli.js");
  const start = (...args: string[]) => run(process.execPath, [cli, ...args, ...extra], { cwd: project.root });
  const manifest = () => join(openVideo(project, slug).dir, MANIFEST);
  switch (action) {
    case OPEN:
      return start("serve", slug === undefined ? project.videosDir : manifest(), "--port", String(project.settings.teleprompter.port));
    case PAGE:
      return start("page", manifest());
    case EXPORT:
      return start("export", manifest());
    case MCP:
      return start("mcp", "--root", project.videosDir);
  }
};
