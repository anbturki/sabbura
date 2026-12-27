/** The shape of timeline.json, seconds throughout. */
export const CAMERA_MODES = ["circle", "full"] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];
export const [CIRCLE, FULL] = CAMERA_MODES;

export type Word = { scene: number; phrase: number; text: string; start: number; end: number };
export type Phrase = { scene: number; index: number; text: string; camera: CameraMode; start: number; end: number };
export type SceneSpan = { id: number; start: number; end: number };
export type CameraSegment = { mode: CameraMode; start: number; end: number };
export type Clip = { index: number; at: number; from: number; frames: number };

export type WordTimeline = {
  duration: number;
  fps: number;
  voStart: number;
  scenes: SceneSpan[];
  phrases: Phrase[];
  words: Word[];
  clips: Clip[];
  camera: CameraSegment[];
};

/** A spoken word to cue on. A string may hold several words, matched as consecutive spoken words. */
export type WordRef = string | { words: string; nth: number };

/** Letters and digits of any script, so Arabic words match too; tatweel is dropped so "الـ" matches "ال". */
const bare = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}']|\u0640/gu, "");

const matchesAt = (words: Word[], index: number, wanted: string[]) =>
  wanted.every((part, offset) => {
    const word = words[index + offset];
    return word !== undefined && bare(word.text).startsWith(part);
  });

const occurrences = (timeline: WordTimeline, text: string): Word[] => {
  const wanted = text.split(/\s+/).map(bare).filter((part) => part.length > 0);
  if (wanted.length === 0) throw new Error(`empty cue "${text}"`);
  return timeline.words.filter((_, i) => matchesAt(timeline.words, i, wanted));
};

/**
 * Start time of a spoken word. A plain string takes the first occurrence at or after `from`,
 * so a script that cues in reading order never needs an index.
 */
export const wordStart = (timeline: WordTimeline, ref: WordRef, from = 0): number => {
  const text = typeof ref === "string" ? ref : ref.words;
  const all = occurrences(timeline, text);
  const hit = typeof ref === "string" ? all.find((word) => word.start >= from) : all[ref.nth];
  if (!hit) throw new Error(`cue "${text}" is not spoken${typeof ref === "string" ? ` after ${from.toFixed(2)} s` : ` ${ref.nth + 1} times`}`);
  return hit.start;
};

export const phraseAt = (timeline: WordTimeline, seconds: number): Phrase | undefined =>
  timeline.phrases.find((phrase) => seconds >= phrase.start && seconds < phrase.end);

export const wordAt = (timeline: WordTimeline, seconds: number): Word | undefined =>
  timeline.words.find((word) => seconds >= word.start && seconds < word.end);

export const cameraAt = (timeline: WordTimeline, seconds: number): CameraMode =>
  timeline.camera.find((segment) => seconds >= segment.start && seconds < segment.end)?.mode ?? CIRCLE;

export type RawTimeline = Omit<WordTimeline, "phrases" | "camera"> & {
  phrases: (Omit<Phrase, "camera"> & { camera: string })[];
  camera: (Omit<CameraSegment, "mode"> & { mode: string })[];
};

const cameraMode = (value: string): CameraMode => {
  const mode = CAMERA_MODES.find((known) => known === value);
  if (!mode) throw new Error(`unknown camera mode "${value}"`);
  return mode;
};

/** Narrows a timeline.json import, whose camera modes TypeScript reads as plain strings. */
export const loadTimeline = (raw: RawTimeline): WordTimeline => ({
  ...raw,
  phrases: raw.phrases.map((phrase) => ({ ...phrase, camera: cameraMode(phrase.camera) })),
  camera: raw.camera.map((segment) => ({ ...segment, mode: cameraMode(segment.mode) })),
});

/** Camera segments from phrase modes; each change lands halfway through the silence before its phrase. */
export const cameraFromPhrases = (phrases: Phrase[], duration: number): CameraSegment[] =>
  phrases.reduce<CameraSegment[]>((segments, phrase, i) => {
    const last = segments[segments.length - 1];
    if (last && last.mode === phrase.camera) return segments;
    const previousEnd = phrases[i - 1]?.end ?? 0;
    const start = i === 0 ? 0 : (previousEnd + phrase.start) / 2;
    if (last) last.end = start;
    return [...segments, { mode: phrase.camera, start, end: duration }];
  }, []);

/** A silent beat after a spoken word: the recording freezes and everything after it moves later. */
export type Hold = { after: WordRef; seconds: number };

const wordEnd = (timeline: WordTimeline, ref: WordRef, from: number): number => {
  const start = wordStart(timeline, ref, from);
  const word = timeline.words.find((w) => w.start === start);
  if (!word) throw new Error(`cue "${typeof ref === "string" ? ref : ref.words}" has no end`);
  return word.end;
};

const insertHold = (timeline: WordTimeline, at: number, seconds: number): WordTimeline => {
  const later = (t: number) => (t >= at ? t + seconds : t);
  const span = <T extends { start: number; end: number }>(item: T): T => ({ ...item, start: later(item.start), end: item.end > at ? item.end + seconds : item.end });
  const atFrame = Math.round(at * timeline.fps);
  const holdFrames = Math.round(seconds * timeline.fps);
  const clips = timeline.clips.flatMap((clip): Clip[] => {
    const end = clip.at + clip.frames;
    if (end <= atFrame) return [clip];
    if (clip.at >= atFrame) return [{ ...clip, at: clip.at + holdFrames }];
    const head = atFrame - clip.at;
    return [
      { ...clip, frames: head },
      { ...clip, at: atFrame + holdFrames, from: clip.from + head, frames: clip.frames - head },
    ];
  });
  return {
    ...timeline,
    duration: timeline.duration + seconds,
    scenes: timeline.scenes.map(span),
    phrases: timeline.phrases.map(span),
    words: timeline.words.map(span),
    camera: timeline.camera.map(span),
    clips: clips.map((clip, index) => ({ ...clip, index })),
  };
};

/** The timeline for another frame rate: its clips are counted in frames, everything else is in seconds. */
export const atFps = (timeline: WordTimeline, fps: number): WordTimeline => {
  const ratio = fps / timeline.fps;
  const clips = timeline.clips.map((clip) => ({
    ...clip,
    at: Math.round(clip.at * ratio),
    from: Math.round(clip.from * ratio),
    frames: Math.floor(clip.frames * ratio),
  }));
  return { ...timeline, fps, clips };
};

/** Inserts each hold after its word, in spoken order, so the papers on screen get time to be read. */
export const withHolds = (timeline: WordTimeline, holds: Hold[]): WordTimeline => {
  let from = 0;
  return holds.reduce((held, hold) => {
    const at = wordEnd(held, hold.after, from);
    from = at + hold.seconds;
    return insertHold(held, at, hold.seconds);
  }, timeline);
};

/** The part of a timeline between two times, shifted to start at 0: a Short cut from a longer take. */
export const sliceTimeline = (timeline: WordTimeline, start: number, end: number): WordTimeline => {
  const inside = <T extends { start: number; end: number }>(items: T[]) =>
    items.filter((item) => item.start >= start && item.end <= end).map((item) => ({ ...item, start: item.start - start, end: item.end - start }));
  const duration = end - start;
  return {
    ...timeline,
    duration,
    voStart: 0,
    scenes: [{ id: 0, start: 0, end: duration }],
    phrases: inside(timeline.phrases),
    words: inside(timeline.words),
    clips: [],
    camera: [{ mode: CIRCLE, start: 0, end: duration }],
  };
};
