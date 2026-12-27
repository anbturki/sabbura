import { lateCues, QUIET_GAP, quietStretches, type Synced } from "../../src/sync";
import { print } from "../output";
import { loadVideo, pick, UserError, type Project, type Video } from "../project";
import { shapeVideo } from "../shape";

const isSynced = (value: unknown): value is Synced => typeof value === "object" && value !== null && "report" in value && "steps" in value;

/** The result of `sync()` that src/Root.tsx exports under a name or a dotted path. */
export const loadSynced = async (project: Project, video: Video, exportName: string): Promise<Synced> => {
  await shapeVideo(project, video);
  const { exports } = await loadVideo(project, video);
  const found = pick(exports, exportName);
  if (!isSynced(found)) throw new UserError(`${video.slug}/src/Root.tsx does not export ${exportName}, the result of sync()`);
  return found;
};

/** Prints when each cued drawing starts against its spoken word, and where nothing new is drawn for long. */
export const check = async (project: Project, video: Video, exportName: string) => {
  const synced = await loadSynced(project, video, exportName);
  print(`${video.slug}: ${synced.seconds.toFixed(2)} s of board, ${synced.report.length} cues`);
  for (const cue of synced.report) {
    const late = cue.lateBy > 0 ? `  LATE ${cue.lateBy.toFixed(2)} s` : "";
    const fit = cue.speedUp > 1 ? `  sped up x${cue.speedUp.toFixed(2)}` : "";
    print(`  ${cue.word.padEnd(16)} spoken ${cue.spokenAt.toFixed(2)}  starts ${cue.startsAt.toFixed(2)}${late}${fit}`);
  }
  if (synced.report.length === 0) print("  no cues: the drawings keep their own pace");
  print(`late cues (> 0.2 s): ${lateCues(synced.report).length}`);
  const quiet = quietStretches(synced.report, synced.seconds);
  for (const stretch of quiet) print(`  QUIET ${stretch.from.toFixed(2)}-${stretch.to.toFixed(2)} s (${stretch.seconds.toFixed(1)} s with no new cued drawing)`);
  print(`quiet stretches (> ${QUIET_GAP} s): ${quiet.length}`);
};
