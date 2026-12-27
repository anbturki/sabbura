import React from "react";
import { AbsoluteFill, Easing, Freeze, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { cameraViewAt, clampToBoard, FRAME, regionCamera, visibleRegion, type Camera, type Region, type Size } from "./camera";
import type { Plan } from "./schedule";
import { line, loop } from "./shapes";
import { INK } from "./stroke";
import { wordStart, type WordRef, type WordTimeline } from "./timeline";

/** How a quoted line is marked on a paper: a highlighter swipe, a pen strike-through, or a pen loop around it. */
export const SOURCE_MARKS = ["highlight", "strike", "loop"] as const;
export type SourceMarkKind = (typeof SOURCE_MARKS)[number];
export const [HIGHLIGHT, STRIKE, LOOP] = SOURCE_MARKS;

export type SourceMark = {
  kind: SourceMarkKind;
  /** Line boxes in the image's own pixels, marked one after another. */
  lines: Region[];
  /** Spoken word that starts the mark. */
  at: WordRef;
};

/** A screenshot printed on a sheet and pinned on the canvas, where it stays once it has landed. */
export type SourcePaper = {
  /** A file in public/: an image, or a screen recording when `video` is set. */
  src: string;
  /** A recording plays once from the landing, muted, then holds its last frame. */
  video?: { seconds: number };
  /** Share of the frame the sheet fills when the camera centres it, when it should read larger than `PAPER_STYLE.viewShare`. */
  viewShare?: { w: number; h: number };
  /** The image's pixel size, so marks land on the lines they quote. */
  size: Size;
  /** Where it is from, written under the sheet ("arxiv.org/abs/2203.02155"). */
  caption: string;
  /** Centre of the image on the canvas, and its width there, in canvas pixels. */
  place: { x: number; y: number; width: number };
  /** Degrees, clockwise: a sheet laid down by hand is never quite straight. */
  tilt?: number;
  /** Spoken word on which the sheet lands. */
  at: WordRef;
  marks: SourceMark[];
};

/** Shared with the Clavid export so the Clavid copy looks and moves the same way. */
export const PAPER_STYLE = {
  sheetPad: 26,
  sheetColor: "#FBFAF6",
  sheetRadius: 6,
  captionGap: 18,
  captionSize: 22,
  landSeconds: 0.5,
  landScale: 1.1,
  landTilt: 4,
  /** Largest share of the frame a paper fills when the camera centres it. */
  viewShare: { w: 0.8, h: 0.74 },
  /** Background blur (screen px) and brightness drop while a paper is in focus. */
  blur: 9,
  dim: 0.45,
  highlighter: "#FFE04A",
  highlighterOpacity: 0.95,
  pen: "#D7263D",
  penWidth: 6,
  /** Image pixels per second for each mark kind, and the pause between two strokes of one mark. */
  speed: { [HIGHLIGHT]: 1100, [STRIKE]: 1500, [LOOP]: 1800 },
  lift: 0.08,
} as const;
const S = PAPER_STYLE;

export type TimedMarkStroke = { d: string; length: number; width: number; color: string; multiply: boolean; start: number; end: number };
export type TimedSourcePaper = SourcePaper & { lands: number; strokes: TimedMarkStroke[][] };

/** The image's box on the canvas. */
export const paperImageBox = (paper: SourcePaper): Region => {
  const w = paper.place.width;
  const h = (w * paper.size.h) / paper.size.w;
  return { x: paper.place.x - w / 2, y: paper.place.y - h / 2, w, h };
};

/** The sheet under the image. */
export const paperSheetBox = (paper: SourcePaper): Region => {
  const image = paperImageBox(paper);
  return { x: image.x - S.sheetPad, y: image.y - S.sheetPad, w: image.w + S.sheetPad * 2, h: image.h + S.sheetPad * 2 };
};

/** The region the camera frames to read a paper: the sheet centred, at most `viewShare` of the frame. */
export const paperView = (paper: SourcePaper, frame: Size = FRAME): Region => {
  const sheet = paperSheetBox(paper);
  const share = paper.viewShare ?? S.viewShare;
  const w = Math.max(sheet.w / share.w, (sheet.h / share.h) * (frame.w / frame.h));
  const h = (w * frame.h) / frame.w;
  return { x: paper.place.x - w / 2, y: paper.place.y - h / 2, w, h };
};

type MarkPath = { d: string; length: number; width: number; color: string; multiply: boolean };

const union = (lines: Region[]): Region => {
  const x1 = Math.min(...lines.map((l) => l.x));
  const y1 = Math.min(...lines.map((l) => l.y));
  const x2 = Math.max(...lines.map((l) => l.x + l.w));
  const y2 = Math.max(...lines.map((l) => l.y + l.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
};

const penPath = (strokes: { d: string; length: number }[], width: number): MarkPath[] =>
  strokes.map(({ d, length }) => ({ d, length, width, color: S.pen, multiply: false }));

/** The strokes a hand makes for one mark, in image pixels and drawing order. */
const markPaths = (mark: SourceMark): MarkPath[] => {
  const pen = { color: INK.red, width: S.penWidth };
  switch (mark.kind) {
    case HIGHLIGHT:
      return mark.lines.map((l) => {
        const d = `M ${l.x} ${l.y + l.h / 2 + 1} L ${l.x + l.w} ${l.y + l.h / 2 - 1}`;
        return { d, length: l.w, width: l.h, color: S.highlighter, multiply: true };
      });
    case STRIKE:
      return mark.lines.flatMap((l) => {
        const cy = l.y + l.h / 2;
        return penPath([...line([l.x - 6, cy + 3], [l.x + l.w + 6, cy - 2], pen), ...line([l.x + l.w + 2, cy + 4], [l.x - 2, cy + 1], pen)], S.penWidth);
      });
    case LOOP: {
      const box = union(mark.lines);
      return penPath(loop(box.x + box.w / 2, box.y + box.h / 2, box.w / 2 + 22, box.h / 2 + 16, pen), S.penWidth);
    }
  }
};

const timeMark = (mark: SourceMark, start: number): TimedMarkStroke[] => {
  let clock = start;
  return markPaths(mark).map((path) => {
    const seconds = path.length / S.speed[mark.kind];
    const timed = { ...path, start: clock, end: clock + seconds };
    clock += seconds + S.lift;
    return timed;
  });
};

/**
 * Resolves each paper's landing and mark words to seconds; a plain string cue means its next occurrence.
 * A mark waits for the paper to settle and for the mark before it, as one hand would.
 */
export const timeSourcePapers = (papers: SourcePaper[], timeline: WordTimeline): TimedSourcePaper[] =>
  papers.map((paper) => {
    const lands = wordStart(timeline, paper.at);
    let free = lands + S.landSeconds;
    const strokes = paper.marks.map((mark) => {
      const timed = timeMark(mark, Math.max(free, wordStart(timeline, mark.at, lands)));
      free = (timed[timed.length - 1]?.end ?? free) + S.lift;
      return timed;
    });
    return { ...paper, lands, strokes };
  });

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** 0..1: how squarely the camera frames this paper (1 when it sits on the paper's view, 0 half a view away or zoomed out). */
export const paperFocus = (camera: Camera, paper: SourcePaper, board: Size, frame: Size = FRAME): number => {
  const target = clampToBoard(regionCamera(paperView(paper, frame), frame), board, frame);
  const reach = frame.w / target.zoom / 2;
  const near = 1 - clamp01(Math.hypot(camera.x - target.x, camera.y - target.y) / reach);
  const zoomed = clamp01((camera.zoom / target.zoom - 0.6) / 0.3);
  return smooth(near) * smooth(zoomed);
};

/** The paper in focus, as 0..1, at a frame; behind it everything else blurs and dims by this much. */
export const focusAt = (plan: Plan, papers: TimedSourcePaper[], frame: number, fps: number, size: Size = FRAME): number[] => {
  if (!plan.initial || !plan.board) return papers.map(() => 0);
  const camera = cameraViewAt(plan.camera ?? [], plan.initial, frame, size);
  return papers.map((paper) => (frame / fps >= paper.lands ? paperFocus(camera, paper, plan.board ?? size, size) : 0));
};

export const backdropFilter = (amount: number) => (amount > 0.001 ? `blur(${(S.blur * amount).toFixed(2)}px) brightness(${(1 - S.dim * amount).toFixed(3)})` : undefined);

/** Blurs and dims its children while any paper is in focus: the board, the presenter. */
export const Backdrop: React.FC<{ plan: Plan; papers: TimedSourcePaper[]; children: React.ReactNode }> = ({ plan, papers, children }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const amount = Math.max(0, ...focusAt(plan, papers, frame, fps, { w: width, h: height }));
  return <AbsoluteFill style={{ filter: backdropFilter(amount) }}>{children}</AbsoluteFill>;
};

/** 0..1 landing progress and the sheet's pose while it settles. */
export const landing = (paper: TimedSourcePaper, seconds: number) => {
  const t = interpolate(seconds, [paper.lands, paper.lands + S.landSeconds], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return { opacity: clamp01(t * 2.5), scale: S.landScale + (1 - S.landScale) * t, tilt: (paper.tilt ?? 0) + S.landTilt * (1 - t), lift: 1 - t };
};

const MarkInk: React.FC<{ stroke: TimedMarkStroke; seconds: number }> = ({ stroke, seconds }) => {
  if (seconds < stroke.start) return null;
  const t = interpolate(seconds, [stroke.start, Math.max(stroke.end, stroke.start + 0.01)], [0, 1], { extrapolateRight: "clamp", easing: Easing.inOut(Easing.sin) });
  return (
    <path
      d={stroke.d}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap={stroke.multiply ? "butt" : "round"}
      strokeLinejoin="round"
      strokeDasharray={`${stroke.length} ${stroke.length + 2}`}
      strokeDashoffset={stroke.length * (1 - t)}
      opacity={stroke.multiply ? S.highlighterOpacity : 1}
      style={stroke.multiply ? { mixBlendMode: "multiply" } : undefined}
    />
  );
};

const MEDIA_STYLE: React.CSSProperties = { display: "block", width: "100%", height: "100%" };

/** The recording plays as a clip (so the preview player can stream it) and holds its last frame after it ends. */
const PaperMedia: React.FC<{ paper: TimedSourcePaper; seconds: number }> = ({ paper, seconds }) => {
  const { fps } = useVideoConfig();
  if (!paper.video) return <Img src={staticFile(paper.src)} style={MEDIA_STYLE} />;
  const from = Math.round(paper.lands * fps);
  const frames = Math.floor(paper.video.seconds * fps);
  if (seconds * fps < from + frames) {
    return (
      <Sequence from={from} durationInFrames={frames} layout="none">
        <OffthreadVideo src={staticFile(paper.src)} muted style={MEDIA_STYLE} />
      </Sequence>
    );
  }
  return (
    <Freeze frame={frames - 1}>
      <OffthreadVideo src={staticFile(paper.src)} muted style={MEDIA_STYLE} />
    </Freeze>
  );
};

const Paper: React.FC<{ paper: TimedSourcePaper; camera: Camera; seconds: number; blur: number }> = ({ paper, camera, seconds, blur }) => {
  const { width, height } = useVideoConfig();
  if (seconds < paper.lands) return null;
  const view = visibleRegion(camera, { w: width, h: height });
  const z = camera.zoom;
  const sheet = paperSheetBox(paper);
  const pose = landing(paper, seconds);
  const shadow = `0 ${(10 + 30 * pose.lift) * z}px ${(30 + 50 * pose.lift) * z}px rgba(0, 0, 0, ${0.55 - 0.2 * pose.lift})`;
  return (
    <div
      style={{
        position: "absolute",
        left: (sheet.x - view.x) * z,
        top: (sheet.y - view.y) * z,
        width: sheet.w * z,
        height: sheet.h * z,
        opacity: pose.opacity,
        transform: `rotate(${pose.tilt}deg) scale(${pose.scale})`,
        filter: backdropFilter(blur),
      }}
    >
      <div style={{ position: "absolute", inset: 0, background: S.sheetColor, borderRadius: S.sheetRadius * z, boxShadow: shadow }} />
      <div style={{ position: "absolute", left: S.sheetPad * z, top: S.sheetPad * z, width: (sheet.w - S.sheetPad * 2) * z, height: (sheet.h - S.sheetPad * 2) * z, isolation: "isolate" }}>
        <PaperMedia paper={paper} seconds={seconds} />
        <svg viewBox={`0 0 ${paper.size.w} ${paper.size.h}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
          {paper.strokes.flat().map((stroke, i) => (
            <MarkInk key={i} stroke={stroke} seconds={seconds} />
          ))}
        </svg>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: (sheet.h + S.captionGap) * z,
          color: INK.gray,
          fontFamily: "sans-serif",
          fontSize: S.captionSize * z,
          letterSpacing: 0.5 * z,
          whiteSpace: "nowrap",
        }}
      >
        {paper.caption}
      </div>
    </div>
  );
};

/** Source papers pinned on the canvas: each lands on its word and stays, seen through the board's camera. */
export const SourcePapers: React.FC<{ plan: Plan; papers: TimedSourcePaper[] }> = ({ plan, papers }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  if (!plan.initial) throw new Error("SourcePapers needs a canvas plan: plan(steps, fps, { board, start })");
  const size = { w: width, h: height };
  const camera = cameraViewAt(plan.camera ?? [], plan.initial, frame, size);
  const focus = focusAt(plan, papers, frame, fps, size);
  return (
    <AbsoluteFill>
      {papers.map((paper, i) => (
        <Paper key={paper.src} paper={paper} camera={camera} seconds={frame / fps} blur={Math.max(0, ...focus.filter((_, j) => j !== i))} />
      ))}
    </AbsoluteFill>
  );
};
