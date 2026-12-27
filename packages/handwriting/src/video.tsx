import React from "react";
import { AbsoluteFill, Html5Audio, staticFile } from "remotion";
import { Board } from "./Board";
import { BOARD_COLORS } from "./palette";
import { Presenter } from "./Presenter";
import { plan, type CanvasOptions, type Step } from "./schedule";
import { FRAME_SIZES, type Settings } from "./settings";
import { penEnvelope, SoundEffects } from "./sfx";
import { sync } from "./sync";
import { atFps, loadTimeline, type RawTimeline } from "./timeline";

/** What `sabbura voice` and `sabbura transcribe` put in public/, as src/data/media.json names it. */
export type Media = { voice?: string | null; presenter?: string | null; aspect?: number | null };

export type VideoInput = {
  script: Step[];
  /** src/data/timeline.json: null until there is a narration, and then the `at` cues follow it. */
  timeline?: RawTimeline | null;
  media?: Media;
  canvas?: CanvasOptions;
};

/** A whole video from the settings and a board script: the board, the pen's sound, the narration and the presenter. */
export const makeVideo = (settings: Settings, { script, timeline, media = {}, canvas }: VideoInput) => {
  const { fps } = settings.frame;
  const { w: width, h: height } = FRAME_SIZES[settings.frame.shape];
  const TIMELINE = timeline ? atFps(loadTimeline(timeline), fps) : undefined;
  const hasWords = (TIMELINE?.words.length ?? 0) > 0;
  const SYNCED = sync(script, hasWords ? TIMELINE : undefined);
  const PLAN = plan(SYNCED.steps, fps, canvas ? { ...canvas, frame: { w: width, h: height } } : undefined);
  const FRAMES = Math.max(1, PLAN.endFrame, Math.ceil((TIMELINE?.duration ?? 0) * fps));
  const pen = settings.sound.pen ? penEnvelope(PLAN, FRAMES) : undefined;
  const presenter = media.presenter ?? undefined;

  const Video: React.FC = () => (
    <AbsoluteFill>
      <Board plan={PLAN} color={BOARD_COLORS[settings.board.color]} grid={settings.board.grid} showNib={settings.pen.nib} />
      <SoundEffects events={[]} pen={pen} penVolume={settings.sound.volume} />
      {media.voice ? <Html5Audio src={staticFile(media.voice)} /> : null}
      {TIMELINE && presenter ? (
        <Presenter timeline={TIMELINE} src={presenter} aspect={media.aspect ?? undefined} circle={settings.presenter} />
      ) : null}
    </AbsoluteFill>
  );

  return { Video, PLAN, SYNCED, TIMELINE, FRAMES, PEN: pen, fps, width, height };
};
