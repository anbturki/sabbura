import React from "react";
import { Easing, Freeze, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { Region } from "./camera";
import { PRESENTER_CIRCLE, type PresenterCircle } from "./defaults";
import { INK } from "./stroke";
import { FULL, type CameraMode, type WordTimeline } from "./timeline";

const TRANSITION_SECONDS = 0.5;
const RING = 4;
/** The recording is framed head and shoulders with the face centred; the circle shows a square this share of its height. */
const CROP_SHARE = 2 / 3;
const FACE_Y = 0.5;
const PLACEHOLDER_BG = "#2A2A2A";
const PLACEHOLDER_INK = "#6E6E6E";

export { PRESENTER_CIRCLE, type PresenterCircle } from "./defaults";

export const presenterRect = (width: number, height: number, { diameter, margin }: PresenterCircle = PRESENTER_CIRCLE): Region => {
  return { x: width - margin - diameter, y: height - margin - diameter, w: diameter, h: diameter };
};

export type Pose = { box: Region; video: Region };

const circlePose = (width: number, height: number, aspect: number, corner?: PresenterCircle): Pose => {
  const box = presenterRect(width, height, corner);
  const videoH = box.h / CROP_SHARE;
  const videoW = videoH * aspect;
  return { box, video: { x: box.w / 2 - videoW / 2, y: box.h / 2 - videoH * FACE_Y, w: videoW, h: videoH } };
};

/** Covers the frame without stretching. */
const fullPose = (width: number, height: number, aspect: number): Pose => {
  const videoW = Math.max(width, height * aspect);
  const videoH = videoW / aspect;
  return { box: { x: 0, y: 0, w: width, h: height }, video: { x: (width - videoW) / 2, y: (height - videoH) * FACE_Y, w: videoW, h: videoH } };
};

const weight = (mode: CameraMode) => (mode === FULL ? 1 : 0);

/** 0 = circle, 1 = full screen; each camera change eases across TRANSITION_SECONDS centred on its start. */
export const fullness = (timeline: WordTimeline, seconds: number): number => {
  const [first, ...rest] = timeline.camera;
  if (!first) return 0;
  let value = weight(first.mode);
  let previous = first.mode;
  for (const segment of rest) {
    const t = interpolate(seconds, [segment.start - TRANSITION_SECONDS / 2, segment.start + TRANSITION_SECONDS / 2], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.inOut(Easing.cubic),
    });
    if (t > 0) value = weight(previous) + (weight(segment.mode) - weight(previous)) * t;
    previous = segment.mode;
  }
  return value;
};

const mix = (a: Region, b: Region, t: number): Region => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  w: a.w + (b.w - a.w) * t,
  h: a.h + (b.h - a.h) * t,
});

/** The presenter's box and the recording inside it at fullness `t` (0 circle, 1 full screen). */
export const presenterPose = (width: number, height: number, aspect: number, t: number, corner?: PresenterCircle): Pose => {
  const circle = circlePose(width, height, aspect, corner);
  const full = fullPose(width, height, aspect);
  return { box: mix(circle.box, full.box, t), video: mix(circle.video, full.video, t) };
};

/** Stands in for the recording until it exists: a head-and-shoulders silhouette and a label. */
const Placeholder: React.FC<{ video: Region }> = ({ video }) => (
  <svg style={{ position: "absolute", left: video.x, top: video.y, width: video.w, height: video.h }} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <rect width={1600} height={900} fill={PLACEHOLDER_BG} />
    <circle cx={800} cy={380} r={130} fill={PLACEHOLDER_INK} />
    <path d="M 520 900 Q 530 560 800 560 Q 1070 560 1080 900 Z" fill={PLACEHOLDER_INK} />
    <text x={800} y={670} textAnchor="middle" fill={PLACEHOLDER_BG} fontFamily="sans-serif" fontSize={44} letterSpacing={6}>
      PRESENTER
    </text>
  </svg>
);

export type PresenterProps = {
  timeline: WordTimeline;
  /** A file in public/: your recording, which normally also carries the narration. Without it a placeholder shows. */
  src?: string;
  /** Width over height of the recording. */
  aspect?: number;
  /** True when the narration comes from a separate audio track. */
  muted?: boolean;
  circle?: PresenterCircle;
};

/** The presenter as a circle in the bottom-right corner, growing to full screen during `full` camera segments. */
export const Presenter: React.FC<PresenterProps> = ({ timeline, src, aspect = 16 / 9, muted = false, circle: corner }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const t = fullness(timeline, frame / fps);
  const circle = circlePose(width, height, aspect, corner);
  const { box, video } = presenterPose(width, height, aspect, t, corner);
  const ring = 1 - t;
  const clips = timeline.clips.length > 0 ? timeline.clips : [{ index: 0, at: 0, from: 0, frames: durationInFrames }];
  const videoStyle: React.CSSProperties = { position: "absolute", left: video.x, top: video.y, width: video.w, height: video.h, maxWidth: "none" };
  return (
    <div
      style={{
        position: "absolute",
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        borderRadius: (circle.box.w / 2) * ring,
        overflow: "hidden",
        boxShadow: `0 0 0 ${RING}px rgba(242, 242, 238, ${0.9 * ring}), 0 18px 48px rgba(0, 0, 0, ${0.4 * ring})`,
        background: INK.gray,
      }}
    >
      {src === undefined ? (
        <Placeholder video={video} />
      ) : (
        <>
          {clips.map((clip) => (
            <Sequence key={clip.index} from={clip.at} durationInFrames={clip.frames} layout="none">
              <OffthreadVideo src={staticFile(src)} trimBefore={clip.from} muted={muted} style={videoStyle} />
            </Sequence>
          ))}
          {clips.map((clip, i) => {
            /** Between clips (a hold) and after the last one, the recording keeps its last frame, so the circle is never empty. */
            const holdFrom = clip.at + clip.frames;
            const holdUntil = clips[i + 1]?.at ?? durationInFrames;
            if (holdFrom >= holdUntil) return null;
            return (
              <Sequence key={`hold-${clip.index}`} from={holdFrom} durationInFrames={holdUntil - holdFrom} layout="none">
                <Freeze frame={clip.frames - 1}>
                  <OffthreadVideo src={staticFile(src)} trimBefore={clip.from} muted style={videoStyle} />
                </Freeze>
              </Sequence>
            );
          })}
        </>
      )}
    </div>
  );
};
