import React from "react";
import { Html5Audio, Sequence, staticFile, useVideoConfig } from "remotion";
import { PEN_SFX, PEN_VOLUME, soundFile } from "./defaults";
import type { Plan } from "./schedule";
import { HIGHLIGHT, LOOP, STRIKE, type SourceMarkKind, type TimedSourcePaper } from "./SourcePapers";

/** One-shot effects, each a file `public/sfx/<kind>.wav`, plus the looping pen scratch under the board's handwriting. */
export const SFX_KINDS = ["paper", "marker", "strike", "scribble"] as const;
export type SfxKind = (typeof SFX_KINDS)[number];
export const [PAPER_SFX, MARKER_SFX, STRIKE_SFX, SCRIBBLE_SFX] = SFX_KINDS;
export { PEN_SFX } from "./defaults";

export const sfxFile = (kind: SfxKind | typeof PEN_SFX) => soundFile(kind);

/** Shared with the Clavid export so both mixes match. */
export const SFX_STYLE = {
  volume: { [PAPER_SFX]: 0.28, [MARKER_SFX]: 0.22, [STRIKE_SFX]: 0.22, [SCRIBBLE_SFX]: 0.22 },
  penVolume: PEN_VOLUME,
  /** An effect plays at most this long past its mark, then fades. */
  tail: 0.25,
  fade: 0.12,
  penSmoothing: 0.5,
} as const;

const MARK_SOUND: Record<SourceMarkKind, SfxKind> = { [HIGHLIGHT]: MARKER_SFX, [STRIKE]: STRIKE_SFX, [LOOP]: SCRIBBLE_SFX };

export type SfxEvent = { kind: SfxKind; start: number; seconds: number };

/** A paper landing, and every stroke of every mark, in seconds. */
export const sfxEvents = (papers: TimedSourcePaper[]): SfxEvent[] =>
  papers
    .flatMap((paper) => [
      { kind: PAPER_SFX, start: paper.lands, seconds: 0.8 },
      ...paper.marks.flatMap((mark, m) =>
        (paper.strokes[m] ?? []).map((stroke) => ({ kind: MARK_SOUND[mark.kind], start: stroke.start, seconds: stroke.end - stroke.start })),
      ),
    ])
    .sort((a, b) => a.start - b.start);

/** Per-frame loudness 0..1 of the pen scratch: on while a board stroke is drawing, eased so lifts do not click. */
export const penEnvelope = (plan: Plan, frames: number): number[] => {
  const raw = Array.from({ length: frames }, () => 0);
  for (const stroke of plan.strokes) for (let f = Math.floor(stroke.start); f < Math.ceil(stroke.end) && f < frames; f++) raw[f] = 1;
  let level = 0;
  return raw.map((target) => {
    level += (target - level) * (1 - SFX_STYLE.penSmoothing);
    return level;
  });
};

export const SoundEffects: React.FC<{ events: SfxEvent[]; pen?: number[]; penVolume?: number }> = ({ events, pen, penVolume = SFX_STYLE.penVolume }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {events.map((event, i) => {
        const frames = Math.max(1, Math.round((event.seconds + SFX_STYLE.tail) * fps));
        const fade = SFX_STYLE.fade * fps;
        return (
          <Sequence key={i} from={Math.round(event.start * fps)} durationInFrames={frames} layout="none">
            <Html5Audio src={staticFile(sfxFile(event.kind))} volume={(f) => SFX_STYLE.volume[event.kind] * Math.min(1, (frames - f) / fade)} />
          </Sequence>
        );
      })}
      {pen ? <Html5Audio src={staticFile(sfxFile(PEN_SFX))} loop volume={(frame) => (pen[frame] ?? 0) * penVolume} /> : null}
    </>
  );
};
