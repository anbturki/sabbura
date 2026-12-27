import { existsSync } from "node:fs";
import { join } from "node:path";
import { slugOf, slugProblem, videoFiles, writeFiles } from "../../setup/scaffold";
import { log } from "../output";
import { openVideo, packageDir, UserError, type Project } from "../project";
import { shapeVideo } from "../shape";

export const newVideo = async (project: Project, slug: string, title = slug) => {
  const problem = slugProblem(slug);
  if (problem) throw new UserError(`"${slug}" cannot be a folder name. ${problem}${slugOf(slug) ? `. Try ${slugOf(slug)}` : ""}`);
  if (existsSync(join(project.videosDir, slug))) throw new UserError(`${project.settings.videosDir}/${slug} is already there`);
  await writeFiles(project.root, videoFiles(slug, title, project.settings));
  if (packageDir(project.root, "remotion")) await shapeVideo(project, openVideo(project, slug));
  log.success(`${project.settings.videosDir}/${slug} is ready. Change src/board.ts in it, and see it with: sabbura dev ${slug}`);
};
