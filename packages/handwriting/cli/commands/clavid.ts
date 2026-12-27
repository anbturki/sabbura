import { getPointAtLength } from "@remotion/paths";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { BOARD_COLORS } from "../../src/palette";
import { cameraViewAt, type Camera } from "../../src/camera";
import { fullness, presenterPose } from "../../src/Presenter";
import type { Plan, TimedStroke, TimedTravel } from "../../src/schedule";
import { FRAME_SIZES } from "../../src/settings";
import { PEN_SFX, SFX_STYLE, sfxFile, type SfxEvent, type SfxKind } from "../../src/sfx";
import { focusAt, HIGHLIGHT, landing, PAPER_STYLE, paperImageBox, paperSheetBox, type TimedSourcePaper } from "../../src/SourcePapers";
import { INK } from "../../src/stroke";
import { CIRCLE, FULL, type WordTimeline } from "../../src/timeline";
import { transformPath } from "../../src/transform";
import { log, print } from "../output";
import { loadVideo, UserError, type Project, type Video } from "../project";
import { ffprobe } from "../run";
import { shapeVideo } from "../shape";

const PEN_EASING = "easeInOutSine";
const CAMERA_SAMPLE = 2;
const TRAVEL_SAMPLE = 2;
const DOT_RADIUS = 11;
const GRID_STEP = 60;
const GRID_OPACITY = 0.07;
const PLACEHOLDER = { background: "#2A2A2A", figure: "#6E6E6E" } as const;

type VideoExports = {
  PLAN?: Plan;
  TIMELINE?: WordTimeline;
  FRAMES?: number;
  SECTIONS?: string[];
  PAPERS?: TimedSourcePaper[];
  SFX?: SfxEvent[];
  PEN?: number[];
};

/** Names of assets already in the Clavid workspace. */
export type ClavidRecording = { presenter: string; voice: string };

type Keyframe = { frame: number; value: number | { x: number; y: number }; easing?: string };
type Element = {
  id: string;
  primitive: "group" | "shape" | "media" | "text";
  name: string;
  geometry?: "path" | "ellipse" | "box";
  start?: number;
  duration?: number;
  props: Record<string, unknown>;
  keyframes?: Record<string, Keyframe[]>;
  children?: Element[];
};

/**
 * Writes out/clavid/timeline.json: the video as a timeline the Clavid editor can play, change and export. Every pen
 * stroke is a path that draws on, the camera is a group with keyframes, and the presenter has its own track. With holds
 * in the timeline, `recording` must name the files `sabbura presenter-proxy` makes, because Clavid plays media from the start.
 * src/Root.tsx must export PLAN and FRAMES; TIMELINE, SECTIONS (one name per camera stop), PAPERS, SFX and PEN are optional.
 */
export const clavid = async (project: Project, target: Video, recording?: ClavidRecording) => {
  await shapeVideo(project, target);
  const { slug, dir: ROOT } = target;
  const { exports } = await loadVideo(project, target);
  const { PLAN, FRAMES, SECTIONS = [], PAPERS = [], SFX = [], PEN, ...video } = exports as VideoExports;
  if (!PLAN || FRAMES === undefined) throw new UserError(`${slug}/src/Root.tsx must export PLAN and FRAMES`);
  const { settings } = project;
  const FPS = settings.frame.fps;
  const FRAME = FRAME_SIZES[settings.frame.shape];
  const BOARD_COLOR = BOARD_COLORS[settings.board.color];
  const PRESENTER = { ...settings.presenter, ring: 4, fade: 16 };
  const silent: Pick<WordTimeline, "camera"> = { camera: [{ mode: CIRCLE, start: 0, end: FRAMES / FPS }] };
  const TIMELINE = { ...silent, ...video.TIMELINE } as WordTimeline;

  const round = (n: number) => Math.round(n * 100) / 100;
  const frameOf = (n: number) => Math.max(0, Math.round(n));
  const seconds = (n: number) => frameOf(n * FPS);
  const sourceAsset = (src: string) => `${slug}-${basename(src)}`;
  const board = PLAN.board ?? FRAME;

  /** A stroke draws on between its start and end frame, then stays. */
  const strokeElement = (stroke: TimedStroke, id: string): Element => {
    const start = frameOf(stroke.start);
    const length = Math.max(1, frameOf(stroke.end) - start);
    return {
      id,
      primitive: "shape",
      geometry: "path",
      name: "Pen stroke",
      start,
      props: { path: stroke.d, fill: "transparent", stroke: stroke.color, strokeWidth: stroke.width, lineCap: "round", lineJoin: "round" },
      keyframes: { trimEnd: [{ frame: 0, value: 0, easing: PEN_EASING }, { frame: length, value: 1 }] },
    };
  };

  /** An outline-font glyph: its brush strokes become one filled shape fading in over the brush's time. */
  const glyphElement = (strokes: TimedStroke[], fill: string, id: string): Element => {
    const first = strokes[0];
    const last = strokes[strokes.length - 1];
    if (!first || !last) throw new Error("empty glyph");
    const start = frameOf(first.start);
    const length = Math.max(1, frameOf(last.end) - start);
    return {
      id,
      primitive: "shape",
      geometry: "path",
      name: "Arabic letter",
      start,
      props: { path: fill, fill: first.color, strokeWidth: 0 },
      keyframes: { opacity: [{ frame: 0, value: 0, easing: PEN_EASING }, { frame: length, value: 1 }] },
    };
  };

  const travelElement = (travel: TimedTravel, id: string): Element => {
    const start = frameOf(travel.start);
    const length = Math.max(1, frameOf(travel.end) - start);
    const at = (f: number) => {
      const t = Math.min(1, f / length);
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      return getPointAtLength(travel.path, travel.length * eased) ?? { x: 0, y: 0 };
    };
    const frames = [...Array.from({ length: Math.floor(length / TRAVEL_SAMPLE) + 1 }, (_, i) => i * TRAVEL_SAMPLE), length];
    const unique = [...new Set(frames)];
    const fadeIn = Math.max(1, Math.round(length * 0.08));
    return {
      id,
      primitive: "shape",
      geometry: "ellipse",
      name: "Moving dot",
      start,
      duration: length + 1,
      props: { width: DOT_RADIUS * 2, height: DOT_RADIUS * 2, fill: travel.color, shadows: [{ x: 0, y: 0, blur: 8, color: travel.color }] },
      keyframes: {
        x: unique.map((f) => ({ frame: f, value: round(at(f).x - DOT_RADIUS) })),
        y: unique.map((f) => ({ frame: f, value: round(at(f).y - DOT_RADIUS) })),
        opacity: [
          { frame: 0, value: 0 },
          { frame: fadeIn, value: 1 },
          { frame: Math.max(fadeIn + 1, length - fadeIn), value: 1 },
          { frame: length, value: 0 },
        ],
      },
    };
  };

  /** Strokes in plan order, an outline glyph's consecutive brush strokes merged into one element. */
  const inkElements = (strokes: TimedStroke[], prefix: string): Element[] => {
    const elements: Element[] = [];
    let glyph: TimedStroke[] = [];
    const flush = () => {
      const fill = glyph[0]?.fill;
      if (fill !== undefined) elements.push(glyphElement(glyph, fill, `${prefix}-g${elements.length}`));
      glyph = [];
    };
    for (const stroke of strokes) {
      if (stroke.fill !== undefined) {
        if (glyph[0]?.fill !== stroke.fill) flush();
        glyph.push(stroke);
        continue;
      }
      flush();
      elements.push(strokeElement(stroke, `${prefix}-s${elements.length}`));
    }
    flush();
    return elements;
  };

  const moveStarts = (PLAN.camera ?? []).map((move) => move.start);
  const sectionOf = (frame: number) => Math.min(Math.max(0, SECTIONS.length - 1), moveStarts.filter((start) => start <= frame).length);
  const sectionCount = Math.max(1, SECTIONS.length);
  const sections = Array.from({ length: sectionCount }, (_, i) => ({
    name: SECTIONS[i] ?? "Board",
    strokes: PLAN.strokes.filter((s) => sectionOf(s.start) === i || sectionCount === 1),
    travels: PLAN.travels.filter((t) => sectionOf(t.start) === i || sectionCount === 1),
  }));

  const gridPath = () => {
    const vertical = Array.from({ length: Math.floor(board.w / GRID_STEP) + 1 }, (_, i) => `M ${i * GRID_STEP} 0 V ${board.h}`);
    const horizontal = Array.from({ length: Math.floor(board.h / GRID_STEP) + 1 }, (_, i) => `M 0 ${i * GRID_STEP} H ${board.w}`);
    return [...vertical, ...horizontal].join(" ");
  };

  /** Only a canvas video draws the grid, as its Remotion Board does. */
  const gridElement = (): Element => ({
    id: "grid",
    primitive: "shape",
    geometry: "path",
    name: "Grid",
    props: { path: gridPath(), fill: "transparent", stroke: INK.white, strokeWidth: 1, opacity: GRID_OPACITY },
  });

  const cameraKeyframes = () => {
    if (!PLAN.initial) return undefined;
    const initial = PLAN.initial;
    const frames = new Set<number>([0]);
    for (const move of PLAN.camera ?? []) {
      for (let f = Math.floor(move.start); f <= Math.ceil(move.end); f += CAMERA_SAMPLE) frames.add(f);
      frames.add(Math.floor(move.start));
      frames.add(Math.ceil(move.end));
    }
    const sorted = [...frames].sort((a, b) => a - b);
    const cameras = sorted.map((f) => ({ f, c: cameraViewAt(PLAN.camera ?? [], initial, f, FRAME) }));
    const position = (c: Camera) => ({ x: round(FRAME.w / 2 - c.x * c.zoom), y: round(FRAME.h / 2 - c.y * c.zoom) });
    return {
      x: cameras.map(({ f, c }) => ({ frame: f, value: position(c).x, easing: "linear" })),
      y: cameras.map(({ f, c }) => ({ frame: f, value: position(c).y, easing: "linear" })),
      scale: cameras.map(({ f, c }) => ({ frame: f, value: { x: round(c.zoom * 1e4) / 1e4, y: round(c.zoom * 1e4) / 1e4 }, easing: "linear" })),
    };
  };

  const FOCUS_SAMPLE = 2;
  const focusFrames = Array.from({ length: Math.ceil(FRAMES / FOCUS_SAMPLE) + 1 }, (_, i) => Math.min(FRAMES - 1, i * FOCUS_SAMPLE));
  const focusByFrame = focusFrames.map((f) => focusAt(PLAN, PAPERS, f, FPS, FRAME));
  const backdropByFrame = focusByFrame.map((focus) => Math.max(0, ...focus));

  /** Keyframes for a sampled value, kept only where it changes, so long steady stretches cost two keys. */
  const sampledKeys = (values: number[], offset = 0): Keyframe[] => {
    const keys: Keyframe[] = [];
    values.forEach((value, i) => {
      const frame = (focusFrames[i] ?? 0) - offset;
      if (frame < 0) return;
      const before = values[i - 1];
      const after = values[i + 1];
      if (keys.length === 0 || value !== before || value !== after) keys.push({ frame, value, easing: "linear" });
    });
    return keys;
  };

  /** Blur and dim while a paper is in focus, matching backdropFilter() in the Remotion version. */
  const blurKeys = (amounts: number[], offset = 0) =>
    PAPERS.length === 0
      ? undefined
      : {
          blur: sampledKeys(amounts.map((a) => round(PAPER_STYLE.blur * a)), offset),
          brightness: sampledKeys(amounts.map((a) => round(1 - PAPER_STYLE.dim * a)), offset),
        };

  const fit = (d: string, scale: number) => transformPath(d, scale, 0, 0);

  /** A paper's marks as paths in the image box's pixels, each drawing on over its stroke's time. */
  const paperMarkElements = (paper: TimedSourcePaper, scale: number, prefix: string): Element[] =>
    paper.strokes.flatMap((strokes, m) =>
      strokes.map((stroke, i) => {
        const start = seconds(stroke.start);
        const length = Math.max(1, seconds(stroke.end) - seconds(stroke.start));
        const highlight = paper.marks[m]?.kind === HIGHLIGHT;
        return {
          id: `${prefix}-m${m}-${i}`,
          primitive: "shape" as const,
          geometry: "path" as const,
          name: highlight ? "Highlighter" : "Red pen",
          start,
          props: {
            path: fit(stroke.d, scale),
            fill: "transparent",
            stroke: stroke.color,
            strokeWidth: round(stroke.width * scale),
            strokeOpacity: highlight ? PAPER_STYLE.highlighterOpacity : 1,
            lineCap: highlight ? "butt" : "round",
            lineJoin: "round",
            blendMode: highlight ? "multiply" : "normal",
          },
          keyframes: { trimEnd: [{ frame: 0, value: 0, easing: "easeInOutSine" }, { frame: length, value: 1 }] },
        };
      }),
    );

  const LAND_SAMPLE = 2;

  /**
   * A sheet pinned on the canvas: it lands on its word, settles, and blurs while another paper is in focus. The group
   * spans the whole video, invisible until it lands, so the studio has loaded its picture before it is seen.
   */
  const paperElement = (paper: TimedSourcePaper, p: number): Element => {
    const sheet = paperSheetBox(paper);
    const image = paperImageBox(paper);
    const scale = image.w / paper.size.w;
    const landFrames = seconds(PAPER_STYLE.landSeconds);
    const lands = seconds(paper.lands);
    const poses = Array.from({ length: Math.floor(landFrames / LAND_SAMPLE) + 2 }, (_, i) => Math.min(landFrames, i * LAND_SAMPLE)).map((f) => ({
      f: lands + f,
      pose: landing(paper, paper.lands + f / FPS),
    }));
    const pose = (pick: (p: ReturnType<typeof landing>) => number) => poses.map(({ f, pose: at }) => ({ frame: f, value: round(pick(at) * 1000) / 1000, easing: "linear" }));
    const others = focusByFrame.map((focus) => Math.max(0, ...focus.filter((_, j) => j !== p)));
    const pad = PAPER_STYLE.sheetPad;
    return {
      id: `paper-${p}`,
      primitive: "group",
      name: `Paper: ${paper.caption}`,
      props: { x: round(sheet.x), y: round(sheet.y), width: round(sheet.w), height: round(sheet.h) },
      keyframes: {
        opacity: [{ frame: 0, value: 0, easing: "stepEnd" }, ...pose((at) => at.opacity)],
        rotation: pose((at) => at.tilt),
        scale: poses.map(({ f, pose: at }) => ({ frame: f, value: { x: round(at.scale * 1000) / 1000, y: round(at.scale * 1000) / 1000 }, easing: "linear" })),
        ...blurKeys(others),
      },
      children: [
        {
          id: `paper-${p}-sheet`,
          primitive: "shape",
          geometry: "box",
          name: "Sheet",
          props: { x: 0, y: 0, width: round(sheet.w), height: round(sheet.h), fill: PAPER_STYLE.sheetColor, cornerRadius: PAPER_STYLE.sheetRadius, shadows: [{ x: 0, y: 10, blur: 30, color: "#000000" }] },
        },
        {
          id: `paper-${p}-page`,
          primitive: "group",
          name: "Screenshot",
          props: { x: pad, y: pad, width: round(image.w), height: round(image.h) },
          children: [
            { id: `paper-${p}-image`, primitive: "media", name: "Picture", props: { x: 0, y: 0, width: round(image.w), height: round(image.h), asset: sourceAsset(paper.src), fit: "fill" } },
            ...paperMarkElements(paper, scale, `paper-${p}`),
          ],
        },
        {
          id: `paper-${p}-caption`,
          primitive: "text",
          name: "Source caption",
          props: {
            x: 0,
            y: round(sheet.h + PAPER_STYLE.captionGap),
            width: round(sheet.w),
            height: round(PAPER_STYLE.captionSize * 1.6),
            text: paper.caption,
            fontSize: PAPER_STYLE.captionSize,
            fontWeight: 400,
            color: INK.gray,
            align: "start",
            verticalAlign: "flex-start",
            wrap: "nowrap",
          },
        },
      ],
    };
  };

  const camera: Element = {
    id: "camera",
    primitive: "group",
    name: "Board",
    props: { x: 0, y: 0, width: board.w, height: board.h, anchor: { x: 0, y: 0 } },
    keyframes: cameraKeyframes(),
    children: [
      {
        id: "ink",
        primitive: "group",
        name: "Handwriting",
        props: { x: 0, y: 0, width: board.w, height: board.h },
        keyframes: blurKeys(backdropByFrame),
        children: [
          ...(PLAN.board === undefined ? [] : [gridElement()]),
          ...sections.map((section, i) => ({
            id: `beat-${i + 1}`,
            primitive: "group" as const,
            name: section.name,
            props: { x: 0, y: 0, width: board.w, height: board.h },
            children: [...inkElements(section.strokes, `b${i + 1}`), ...section.travels.map((t, j) => travelElement(t, `b${i + 1}-dot${j}`))],
          })),
        ],
      },
      ...PAPERS.map(paperElement),
    ],
  };

  /** Presenter placeholder: a circle bottom right, crossfading to a full-screen card during full camera segments. */
  const presenterOpacity = (full: boolean): Keyframe[] => {
    const keys: Keyframe[] = [];
    for (const segment of TIMELINE.camera) {
      const on = (segment.mode === FULL) === full ? 1 : 0;
      const at = frameOf(segment.start * FPS);
      keys.push({ frame: Math.max(0, at - PRESENTER.fade / 2), value: keys.length === 0 ? on : (keys[keys.length - 1]?.value ?? on) }, { frame: at + PRESENTER.fade / 2, value: on });
    }
    return keys.filter((k, i) => i === 0 || k.frame > (keys[i - 1]?.frame ?? -1));
  };

  const figure = (x: number, y: number, size: number, prefix: string): Element[] => [
    { id: `${prefix}-head`, primitive: "shape", geometry: "ellipse", name: "Head", props: { x: x + size * 0.36, y: y + size * 0.18, width: size * 0.28, height: size * 0.28, fill: PLACEHOLDER.figure } },
    {
      id: `${prefix}-body`,
      primitive: "shape",
      geometry: "path",
      name: "Shoulders",
      props: { x, y, width: size, height: size, path: `M ${size * 0.15} ${size} Q ${size * 0.17} ${size * 0.55} ${size * 0.5} ${size * 0.55} Q ${size * 0.83} ${size * 0.55} ${size * 0.85} ${size} Z`, fill: PLACEHOLDER.figure },
    },
  ];

  const { diameter, margin, ring } = PRESENTER;
  const circleX = FRAME.w - margin - diameter;
  const circleY = FRAME.h - margin - diameter;
  const presenter: Element[] = [
    {
      id: "presenter-circle",
      primitive: "group",
      name: "Presenter (circle)",
      props: { x: circleX, y: circleY, width: diameter, height: diameter, cornerRadius: diameter / 2, clip: "hidden", fill: PLACEHOLDER.background, stroke: INK.white, strokeWidth: ring },
      keyframes: { opacity: presenterOpacity(false) },
      children: figure(diameter * 0.1, diameter * 0.12, diameter * 0.8, "circle"),
    },
    {
      id: "presenter-full",
      primitive: "group",
      name: "Presenter (full screen)",
      props: { x: 0, y: 0, width: FRAME.w, height: FRAME.h, fill: PLACEHOLDER.background },
      keyframes: { opacity: presenterOpacity(true) },
      children: figure(FRAME.w / 2 - 400, FRAME.h - 800, 800, "full"),
    },
  ];

  const PRESENTER_ASSET = "presenter";
  const VOICE_ASSET = "voice";
  const POSE_SAMPLE = 2;
  const ASPECT = 16 / 9;

  /** Frames where the recording's box changes: every POSE_SAMPLE frames across each camera change, plus both ends. */
  const poseFrames = () => {
    const frames = new Set<number>([0, FRAMES - 1]);
    for (const segment of TIMELINE.camera.slice(1)) {
      const at = segment.start * FPS;
      for (let f = Math.floor(at - FPS / 2); f <= Math.ceil(at + FPS / 2); f += POSE_SAMPLE) frames.add(Math.max(0, f));
    }
    return [...frames].sort((a, b) => a - b);
  };

  /** The recording as the Remotion Presenter shows it: the same crop, easing between circle and full screen. */
  const recordingElements = (): Element[] => {
    const poses = poseFrames().map((f) => ({ f, t: fullness(TIMELINE, f / FPS) }));
    const keys = (pick: (pose: ReturnType<typeof presenterPose>, t: number) => number) =>
      poses.map(({ f, t }) => ({ frame: f, value: round(pick(presenterPose(FRAME.w, FRAME.h, ASPECT, t, settings.presenter), t)), easing: "linear" }));
    return [
      {
        id: "presenter-recording",
        primitive: "group",
        name: "Presenter",
        props: { clip: "hidden", fill: INK.gray, stroke: INK.white },
        keyframes: {
          x: keys((p) => p.box.x),
          y: keys((p) => p.box.y),
          width: keys((p) => p.box.w),
          height: keys((p) => p.box.h),
          cornerRadius: keys((_, t) => (diameter / 2) * (1 - t)),
          strokeWidth: keys((_, t) => ring * (1 - t)),
        },
        children: [
          {
            id: "presenter-video",
            primitive: "media",
            name: "Recording",
            props: { asset: PRESENTER_ASSET, fit: "cover" },
            keyframes: { x: keys((p) => p.video.x), y: keys((p) => p.video.y), width: keys((p) => p.video.w), height: keys((p) => p.video.h) },
          },
        ],
      },
    ];
  };

  const recorded = recording !== undefined;
  const presenterTrack = recorded
    ? { id: "presenter", clips: [{ id: "presenter", kind: "composition", label: "Presenter", start: 0, duration: FRAMES, elements: recordingElements() }] }
    : { id: "presenter", clips: [{ id: "presenter", kind: "composition", label: "Presenter placeholder", start: 0, duration: FRAMES, elements: presenter }] };
  const voiceTrack = { id: "voice", clips: [{ id: "voice", kind: "audio", label: "Voice", asset: VOICE_ASSET, start: 0, duration: FRAMES }] };
  const sfxAsset = (kind: SfxKind | typeof PEN_SFX) => `${slug}-${sfxFile(kind).replace("/", "-")}`;
  const sourceAssets = Object.fromEntries([...new Set(PAPERS.map((paper) => paper.src))].map((src) => [sourceAsset(src), { src: sourceAsset(src) }]));

  type AudioClip = { id: string; kind: "audio"; label: string; asset: string; start: number; duration: number; volume: number; trimStart?: number; fadeIn?: number; fadeOut?: number };

  /** Clips into as few tracks as keep each track free of overlaps. */
  const lanes = (clips: AudioClip[]): AudioClip[][] => {
    const tracks: AudioClip[][] = [];
    for (const clip of [...clips].sort((a, b) => a.start - b.start)) {
      const free = tracks.find((track) => {
        const last = track[track.length - 1];
        return !last || last.start + last.duration <= clip.start;
      });
      if (free) free.push(clip);
      else tracks.push([clip]);
    }
    return tracks;
  };

  const effectClips: AudioClip[] = SFX.map((event, i) => ({
    id: `sfx-${i}`,
    kind: "audio",
    label: `Sound: ${event.kind}`,
    asset: sfxAsset(event.kind),
    start: seconds(event.start),
    duration: Math.max(1, seconds(event.seconds + SFX_STYLE.tail)),
    volume: SFX_STYLE.volume[event.kind],
    fadeOut: SFX_STYLE.fade,
  }));

  const PEN_MERGE_FRAMES = 4;
  const PEN_FADE = 0.05;
  const penFile = join(ROOT, "public", sfxFile(PEN_SFX));
  const penLoopSeconds = existsSync(penFile) ? Number(await ffprobe(project, target, ["-show_entries", "format=duration", "-of", "csv=p=0", penFile])) : 0;

  /** The pen scratch as one clip per stretch of drawing (strokes closer than PEN_MERGE_FRAMES merged), cycling through the loop. */
  const penClips = (): AudioClip[] => {
    const spans: { start: number; end: number }[] = [];
    for (const stroke of [...PLAN.strokes].sort((a, b) => a.start - b.start)) {
      const start = frameOf(stroke.start);
      const end = Math.max(start + 1, frameOf(stroke.end));
      const last = spans[spans.length - 1];
      if (last && start - last.end <= PEN_MERGE_FRAMES) last.end = Math.max(last.end, end);
      else spans.push({ start, end });
    }
    const loopFrames = seconds(penLoopSeconds);
    let cursor = 0;
    return spans.flatMap((span, i) => {
      const pieces: AudioClip[] = [];
      for (let at = span.start; at < span.end; ) {
        const room = loopFrames - cursor;
        const duration = Math.min(span.end - at, room);
        pieces.push({ id: `pen-${i}-${pieces.length}`, kind: "audio", label: "Pen scratch", asset: sfxAsset(PEN_SFX), start: at, duration, volume: SFX_STYLE.penVolume, trimStart: round(cursor / FPS), fadeIn: PEN_FADE, fadeOut: PEN_FADE });
        at += duration;
        cursor = (cursor + duration) % loopFrames;
      }
      return pieces;
    });
  };

  if (PEN && penLoopSeconds <= 0) log.warn(`There is no ${penFile}, so the pen makes no sound`);
  const pen = PEN && penLoopSeconds > 0 ? penClips() : [];
  const soundTracks = [
    ...lanes(effectClips).map((clips, i) => ({ id: `effects-${i + 1}`, clips })),
    ...(pen.length > 0 ? [{ id: "pen", clips: pen }] : []),
  ];
  const soundAssets = Object.fromEntries(
    [...new Set([...effectClips, ...pen].map((clip) => clip.asset))].map((asset) => [asset, { src: asset }]),
  );
  const recordingAssets = recorded ? { [PRESENTER_ASSET]: { src: recording?.presenter }, [VOICE_ASSET]: { src: recording?.voice } } : {};
  const assets = { ...recordingAssets, ...sourceAssets, ...soundAssets };

  const timeline = {
    version: 1,
    width: FRAME.w,
    height: FRAME.h,
    fps: FPS,
    durationInFrames: FRAMES,
    background: BOARD_COLOR,
    assets,
    tracks: [
      { id: "board", clips: [{ id: "board", kind: "composition", label: "Handwritten board", start: 0, duration: FRAMES, elements: [camera] }] },
      presenterTrack,
      ...(recorded ? [voiceTrack] : []),
      ...soundTracks,
    ],
  };

  const out = join(ROOT, "out", "clavid");
  await mkdir(out, { recursive: true });
  const file = join(out, "timeline.json");
  const text = JSON.stringify(timeline);
  await writeFile(file, text);
  const count = (elements: Element[]): number => elements.reduce((sum, e) => sum + 1 + count(e.children ?? []), 0);
  for (const src of new Set(PAPERS.map((paper) => paper.src))) print(`upload public/${src} as ${sourceAsset(src)}`);
  for (const asset of Object.keys(soundAssets)) print(`upload public/${asset.slice(slug.length + 1).replace("sfx-", "sfx/")} as ${asset}`);
  print(`${count([camera, ...presenterTrack.clips.flatMap((clip) => clip.elements)])} elements, ${(text.length / 1e6).toFixed(1)} MB -> ${file}`);
};
