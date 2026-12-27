import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { FRAME_SIZES } from "../../src/settings";
import type { WordTimeline } from "../../src/timeline";
import { print } from "../output";
import { loadVideo, UserError, type Project, type Video } from "../project";
import { run } from "../run";
import { shapeVideo } from "../shape";

/**
 * Makes the copies of a recording that Clavid needs: the picture frozen through every hold, and the voice with silence
 * in the same places. Needs an ffmpeg on the PATH: Remotion's own has no tpad filter.
 */
export const presenterProxy = async (project: Project, video: Video, recordingFile: string) => {
  await shapeVideo(project, video);
  const { TIMELINE, FRAMES } = (await loadVideo(project, video)).exports as { TIMELINE?: WordTimeline; FRAMES?: number };
  if (!TIMELINE || FRAMES === undefined) throw new UserError(`${video.slug}/src/Root.tsx must export TIMELINE and FRAMES`);
  const { fps, clips } = TIMELINE;
  if (clips.length === 0) throw new UserError("This video has no recording yet. Add one with: sabbura recording");
  const { w, h } = FRAME_SIZES[project.settings.frame.shape];

  const s = (frames: number) => (frames / fps).toFixed(4);
  const parts = clips.map((clip, i) => {
    const holdUntil = clips[i + 1]?.at ?? FRAMES;
    const hold = Math.max(0, holdUntil - clip.at - clip.frames);
    const range = `start=${s(clip.from)}:end=${s(clip.from + clip.frames)}`;
    return {
      video: `[0:v]trim=${range},setpts=PTS-STARTPTS,scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h},fps=${fps},tpad=stop_mode=clone:stop_duration=${s(hold)}[v${i}]`,
      audio: `[0:a]atrim=${range},asetpts=PTS-STARTPTS,apad=pad_dur=${s(hold)}[a${i}]`,
    };
  });
  const labels = (kind: string) => clips.map((_, i) => `[${kind}${i}]`).join("");
  const graph = [
    ...parts.map((p) => p.video),
    ...parts.map((p) => p.audio),
    `${labels("v")}concat=n=${clips.length}:v=1:a=0[v]`,
    `${labels("a")}concat=n=${clips.length}:v=0:a=1[a]`,
  ].join(";");

  const out = join(video.dir, "out", "clavid");
  await mkdir(out, { recursive: true });
  const presenter = join(out, `${video.slug}-presenter.mp4`);
  const voice = join(out, `${video.slug}-voice.m4a`);
  const duration = s(FRAMES);
  const picture = ["-map", "[v]", "-t", duration, "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", presenter];
  const sound = ["-map", "[a]", "-t", duration, "-c:a", "aac", "-b:a", "192k", voice];
  const args = ["-loglevel", "error", "-y", "-i", resolve(video.dir, recordingFile), "-filter_complex", graph, ...picture, ...sound];
  await run("ffmpeg", args, { cwd: video.dir }).catch((cause: unknown) => {
    if (cause instanceof Error && "code" in cause && cause.code === "ENOENT") throw new UserError("Install ffmpeg first: this command needs it on the PATH");
    throw cause;
  });
  print(presenter);
  print(voice);
};
