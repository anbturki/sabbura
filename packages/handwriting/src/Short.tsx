import React, { useEffect, useState } from "react";
import { AbsoluteFill, cancelRender, continueRender, delayRender, Easing, Img, interpolate, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { Region } from "./camera";
import type { Phrase, Word, WordTimeline } from "./timeline";

/** A vertical Short. Its player covers the bottom band (title, channel) and a column of buttons on the right. */
export const SHORT_FRAME = { w: 1080, h: 1920 } as const;
export const SHORT_LAYOUT = {
  /** Where the hook title settles after its opening beat. */
  titleTop: 110,
  /** The drawings live here, clear of the title and of the player's overlays. */
  stage: { x: 40, y: 360, w: 1000, h: 1020 } satisfies Region,
  captionY: 1440,
  captionWidth: 860,
} as const;

const COLORS = { text: "#F5F3EE", accent: "#FFE04A", shadow: "#050505", bar: "#FF5FC8", track: "rgba(255,255,255,0.12)", card: "#0D0F0C" } as const;
const HOOK_HOLD = 1.1;
const HOOK_MOVE = 0.6;
const CAPTION_WORDS = 4;
const CAPTION_CHARS = 26;

/** Loads a font file from public/ before the first frame renders. */
export const useWebFont = (family: string, file: string, descriptors?: FontFaceDescriptors) => {
  const [handle] = useState(() => delayRender(`font ${family}`));
  useEffect(() => {
    const face = new FontFace(family, `url(${staticFile(file)})`, descriptors);
    face
      .load()
      .then((loaded) => {
        document.fonts.add(loaded);
        continueRender(handle);
      })
      .catch((error: unknown) => cancelRender(error));
  }, [family, file, descriptors, handle]);
};

export type CaptionWord = { text: string; start: number; end: number };
export type CaptionChunk = { start: number; end: number; words: CaptionWord[] };

const spread = (text: string, phrase: Phrase, heard: Word[]): CaptionWord[] => {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  if (words.length === heard.length) return heard.map((word, i) => ({ text: words[i] ?? word.text, start: word.start, end: word.end }));
  const total = words.reduce((sum, word) => sum + word.length + 1, 0);
  const span = phrase.end - phrase.start;
  let clock = phrase.start;
  return words.map((word) => {
    const seconds = (span * (word.length + 1)) / total;
    const timed = { text: word, start: clock, end: clock + seconds };
    clock += seconds;
    return timed;
  });
};

const chunked = (words: CaptionWord[]): CaptionChunk[] => {
  const chunks: CaptionWord[][] = [];
  for (const word of words) {
    const last = chunks[chunks.length - 1];
    const chars = last ? last.reduce((sum, w) => sum + w.text.length + 1, 0) + word.text.length : 0;
    if (last && last.length < CAPTION_WORDS && chars <= CAPTION_CHARS) last.push(word);
    else chunks.push([word]);
  }
  return chunks.map((group) => ({ start: group[0]?.start ?? 0, end: group[group.length - 1]?.end ?? 0, words: group }));
};

/**
 * Caption chunks of a few words from a timeline's phrases. `textOf` gives the words as they should read (a
 * transcript mishears names); when it keeps the heard word count each word keeps its own time, else the phrase's
 * time is shared out by word length.
 */
export const captionChunks = (timeline: WordTimeline, textOf: (phrase: Phrase) => string): CaptionChunk[] =>
  timeline.phrases.flatMap((phrase) => {
    const heard = timeline.words.filter((word) => word.phrase === phrase.index && word.scene === phrase.scene);
    return chunked(spread(textOf(phrase), phrase, heard));
  });

/** The chunk being spoken, word by word, the current word lit. */
export const ShortCaptions: React.FC<{ chunks: CaptionChunk[]; font: string }> = ({ chunks, font }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;
  const index = chunks.findIndex((chunk, i) => now >= chunk.start && now < (chunks[i + 1]?.start ?? chunk.end + 0.6));
  const chunk = chunks[index];
  if (!chunk) return null;
  const pop = spring({ frame: frame - Math.round(chunk.start * fps), fps, config: { damping: 14, stiffness: 220 } });
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <div
        style={{
          position: "absolute",
          top: SHORT_LAYOUT.captionY,
          width: SHORT_LAYOUT.captionWidth,
          direction: "rtl",
          textAlign: "center",
          fontFamily: font,
          fontWeight: 700,
          fontSize: 66,
          lineHeight: 1.25,
          color: COLORS.text,
          transform: `scale(${0.9 + 0.1 * pop})`,
          textShadow: `0 0 18px ${COLORS.shadow}, 0 4px 0 ${COLORS.shadow}`,
          WebkitTextStroke: `10px ${COLORS.shadow}`,
          paintOrder: "stroke fill",
        }}
      >
        {chunk.words.map((word, i) => (
          <span key={i} style={{ color: now >= word.start && now < word.end + 0.08 ? COLORS.accent : COLORS.text }}>
            {word.text}{" "}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** A thin bar along the top edge that fills over the Short. */
export const ShortProgress: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 10, background: COLORS.track }} />
      <div style={{ position: "absolute", top: 0, right: 0, height: 10, width: `${(100 * frame) / Math.max(1, durationInFrames - 1)}%`, background: COLORS.bar }} />
    </AbsoluteFill>
  );
};

/** The hook: big in the middle for the first second, then it rises to the top and stays as the title. */
export const ShortHook: React.FC<{ lines: string[]; font: string; accent?: number }> = ({ lines, font, accent = lines.length - 1 }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 12, stiffness: 160 } });
  const move = interpolate(frame / fps, [HOOK_HOLD, HOOK_HOLD + HOOK_MOVE], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const scale = interpolate(move, [0, 1], [1.12, 1]) * (0.8 + 0.2 * enter);
  const top = interpolate(move, [0, 1], [height * 0.38, SHORT_LAYOUT.titleTop]);
  const scrim = interpolate(move, [0, 1], [0.78, 0]);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: COLORS.card, opacity: scrim }} />
      <div
        style={{
          position: "absolute",
          top,
          left: 40,
          right: 40,
          direction: "rtl",
          textAlign: "center",
          fontFamily: font,
          fontWeight: 700,
          fontSize: 78,
          lineHeight: 1.18,
          color: COLORS.text,
          opacity: enter,
          transform: `scale(${scale})`,
          transformOrigin: "50% 0%",
          textShadow: `0 6px 0 ${COLORS.shadow}`,
        }}
      >
        {lines.map((line, i) => (
          <div key={i} style={{ color: i === accent ? COLORS.accent : COLORS.text }}>
            {line}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** The closing card, from `from` seconds: points down at the player's related-video link. */
export const ShortEndCard: React.FC<{ from: number; lines: string[]; font: string }> = ({ from, lines, font }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = Math.round(from * fps);
  if (frame < start) return null;
  const enter = spring({ frame: frame - start, fps, config: { damping: 13, stiffness: 150 } });
  const bob = Math.sin(((frame - start) / fps) * Math.PI * 2) * 10;
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <AbsoluteFill style={{ background: COLORS.card, opacity: 0.55 * enter }} />
      <div
        style={{
          position: "absolute",
          top: 1180,
          padding: "26px 44px",
          border: `5px solid ${COLORS.text}`,
          borderRadius: 22,
          background: COLORS.card,
          boxShadow: `16px -16px 0 -5px ${COLORS.card}, 16px -16px 0 0 #6B6B6B, 32px -32px 0 -5px ${COLORS.card}, 32px -32px 0 0 #3F3F3F`,
          direction: "rtl",
          textAlign: "center",
          fontFamily: font,
          fontWeight: 700,
          fontSize: 60,
          lineHeight: 1.25,
          color: COLORS.text,
          transform: `translateY(${(1 - enter) * 120}px)`,
          opacity: enter,
        }}
      >
        {lines.map((line, i) => (
          <div key={i} style={{ color: i === 0 ? COLORS.accent : COLORS.text }}>
            {line}
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", top: 1450 + bob, fontSize: 110, color: COLORS.accent, opacity: enter, fontFamily: font }}>↓</div>
    </AbsoluteFill>
  );
};

/** A screenshot or a muted screen recording that slides in like a sheet of paper and stays until `end`. */
export type ShortInset = { src: string; video?: boolean; start: number; end?: number; place: Region; tilt?: number; caption?: string };

const Inset: React.FC<{ inset: ShortInset; font: string }> = ({ inset, font }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 15, stiffness: 120 } });
  const leaveAt = inset.end === undefined ? Infinity : (inset.end - inset.start) * fps;
  const leave = interpolate(frame, [leaveAt, leaveAt + 0.4 * fps], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) });
  const { x, y, w, h } = inset.place;
  const media = { width: "100%", height: "100%", objectFit: "contain" } as const;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        padding: 14,
        boxSizing: "border-box",
        background: "#FFFFFF",
        borderRadius: 10,
        boxShadow: "0 24px 60px rgba(0,0,0,0.6)",
        transform: `translateY(${(1 - enter) * 1400 + leave * 1400}px) rotate(${inset.tilt ?? 0}deg)`,
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ flex: 1, minHeight: 0 }}>{inset.video ? <OffthreadVideo src={staticFile(inset.src)} muted style={media} /> : <Img src={staticFile(inset.src)} style={media} />}</div>
      {inset.caption ? <div style={{ fontFamily: font, fontSize: 30, color: "#333", textAlign: "center" }}>{inset.caption}</div> : null}
    </div>
  );
};

export const ShortInsets: React.FC<{ insets: ShortInset[]; font: string }> = ({ insets, font }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {insets.map((inset, i) => {
        const from = Math.round(inset.start * fps);
        const frames = inset.end === undefined ? undefined : Math.round((inset.end - inset.start + 0.5) * fps);
        return (
          <Sequence key={i} from={from} durationInFrames={frames} layout="none">
            <Inset inset={inset} font={font} />
          </Sequence>
        );
      })}
    </>
  );
};
