import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { log } from "../output";
import { scratchDir, UserError, type Project, type Video } from "../project";
import { hasBrowser, remotion } from "../run";
import { shapeVideo } from "../shape";
import { BROWSER_NOTE } from "./dev";

const SCALE = 0.5;
const QUIET = { quiet: true };
/** Many frames tile four to a row so the sheet stays readable. */
const columnsFor = (count: number) => (count > 6 ? 4 : 3);

const COMPOSITION = /^(\S+)\s+\d+\s+(\d+)x(\d+)\s+(\d+)/gm;

const contactSheet = (files: string[], columns: number, width: number, height: number) => {
  const rows = Math.ceil(files.length / columns);
  return `import { Composition, Img, registerRoot, staticFile } from "remotion";
const files = ${JSON.stringify(files)};
const Sheet = () => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(${columns}, ${width}px)", background: "black" }}>
    {files.map((file) => <Img key={file} src={staticFile(file)} style={{ width: ${width}, height: ${height} }} />)}
  </div>
);
registerRoot(() => <Composition id="Sheet" component={Sheet} durationInFrames={1} fps={1} width={${width * columns}} height={${height * rows}} />);
`;
};

/** Renders evenly spaced stills and one picture with all of them. */
export const sheet = async (project: Project, video: Video, options: { composition?: string; count: number }) => {
  await shapeVideo(project, video);
  if (!hasBrowser(project, video)) log.info(BROWSER_NOTE);
  const scratch = await scratchDir(project.root);
  const bundle = join(scratch, `bundle-${process.pid}`);
  const entry = join(scratch, `sheet-${process.pid}.tsx`);
  try {
    await remotion(project, video, ["bundle", video.entry, `--out-dir=${bundle}`, `--public-dir=${join(video.dir, "public")}`], QUIET);
    const listing = await remotion(project, video, ["compositions", bundle], QUIET);
    const all = [...listing.matchAll(COMPOSITION)];
    const found = options.composition === undefined ? all[0] : all.find((match) => match[1] === options.composition);
    if (!found) throw new UserError(`No composition ${options.composition ?? ""} in ${video.slug}. There is: ${all.map((match) => match[1]).join(", ")}`);
    const [, id = "", width, height, frames] = found;
    const stills = join(video.dir, "out", "stills", options.composition === undefined ? "" : id);
    await mkdir(stills, { recursive: true });
    const last = Number(frames) - 1;
    const files: string[] = [];
    for (let i = 1; i <= options.count; i++) {
      const frame = Math.max(0, Math.min(last, Math.round((Number(frames) * i) / options.count) - 1));
      const file = `sheet-${String(i).padStart(2, "0")}-f${frame}.png`;
      await remotion(project, video, ["still", bundle, id, join(stills, file), `--frame=${frame}`, `--scale=${SCALE}`], QUIET);
      files.push(file);
    }
    await writeFile(entry, contactSheet(files, Math.min(options.count, columnsFor(options.count)), Number(width) * SCALE, Number(height) * SCALE));
    await remotion(project, video, ["still", entry, "Sheet", join(stills, "sheet.png"), `--public-dir=${stills}`], QUIET);
    log.success(`${files.length} stills in one picture: ${join(stills, "sheet.png")}`);
  } finally {
    await rm(bundle, { recursive: true, force: true });
    await rm(entry, { force: true });
  }
};
