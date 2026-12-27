import { pause, PEN_LIFT, STEP_KINDS, type Cue, type Step } from "./schedule";
import type { Stroke } from "./stroke";
import { cameraAt, FULL, wordStart, type CameraMode, type WordRef, type WordTimeline } from "./timeline";

const [DRAW, TRAVEL, PAUSE, FOCUS, TOGETHER, MARK] = STEP_KINDS;

/** Reveals land slightly before the word. */
const DEFAULT_LEAD = 0.1;
const DEFAULT_MAX_SPEED_UP = 2.5;
const LATE_TOLERANCE = 0.2;
/** Longest stretch, in seconds, between two cued drawings before viewers' attention drifts (YouTube Studio advice, 2026-10-20). */
export const QUIET_GAP = 15;

const strokeSeconds = (strokes: Stroke[], speed: number, lift: number) =>
  strokes.reduce((sum, stroke) => sum + stroke.length / speed + lift, 0);

const gapOf = (step: Step): number => {
  switch (step.kind) {
    case DRAW:
    case TRAVEL:
    case FOCUS:
      return step.gap ?? 0;
    case PAUSE:
    case TOGETHER:
    case MARK:
      return 0;
  }
};

/** How long `plan()` will spend on a step, gap included; `zoom` is the camera's, since pen speeds are on screen. */
export const stepSeconds = (step: Step, zoom = 1): number => {
  switch (step.kind) {
    case DRAW:
      return gapOf(step) + strokeSeconds(step.strokes, step.speed / zoom, step.lift ?? PEN_LIFT);
    case TRAVEL:
      return gapOf(step) + step.seconds;
    case PAUSE:
      return step.seconds;
    case FOCUS:
      return gapOf(step) + step.seconds;
    case TOGETHER:
      return Math.max(0, ...step.steps.map((child) => stepSeconds(child, zoom)));
    case MARK:
      return 0;
  }
};

export type CueReport = {
  word: string;
  spokenAt: number;
  startsAt: number;
  lateBy: number;
  camera: CameraMode;
  speedUp: number;
};

export type Synced = { steps: Step[]; report: CueReport[]; seconds: number };

export type SyncOptions = {
  /** Seconds a cued step starts before its word. */
  lead?: number;
  /** Speed each cue's run of steps up so it ends before the next cue, by at most this factor. 1 turns fitting off. */
  maxSpeedUp?: number;
  /** The camera zoom the ink is drawn at (a following camera's), so timings match `plan()`'s screen-speed pen. */
  zoom?: number;
};

const refText = (ref: WordRef) => (typeof ref === "string" ? ref : ref.words);

const faster = (step: Step, factor: number): Step => {
  switch (step.kind) {
    case DRAW:
      return { ...step, speed: step.speed * factor, gap: gapOf(step) / factor, lift: (step.lift ?? PEN_LIFT) / factor };
    case TRAVEL:
      return { ...step, seconds: step.seconds / factor, gap: gapOf(step) / factor };
    case PAUSE:
      return { ...step, seconds: step.seconds / factor };
    case FOCUS:
      return step;
    case TOGETHER:
      return { ...step, steps: step.steps.map((child) => faster(child, factor)) };
    case MARK:
      return step;
  }
};

const earliest = (a: number | undefined, b: number | undefined) => {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return Math.min(a, b);
};

/** Ink drawn while the presenter fills the screen is never seen, so a run must end before then. */
const nextFullScreen = (timeline: WordTimeline, after: number) =>
  timeline.camera.find((segment) => segment.mode === FULL && segment.start > after)?.start;

type Run = { steps: Step[]; at?: { word: string; spokenAt: number; lead?: number }; deadline?: number };

const cueOf = (step: Step): Cue => {
  switch (step.kind) {
    case PAUSE:
    case MARK:
      return {};
    case DRAW:
    case TRAVEL:
    case FOCUS:
    case TOGETHER:
      return { at: step.at, until: step.until, lead: step.lead };
  }
};

/** Splits the script at each cued step and resolves every cue to its spoken time, in reading order. */
const runsOf = (script: Step[], timeline: WordTimeline): Run[] => {
  const runs: Run[] = [{ steps: [] }];
  let lastWord = 0;
  for (const step of script) {
    const { at, until, lead } = cueOf(step);
    if (at === undefined) {
      runs[runs.length - 1]?.steps.push(step);
      continue;
    }
    const spokenAt = wordStart(timeline, at, lastWord);
    lastWord = spokenAt;
    const deadline = until === undefined ? undefined : wordStart(timeline, until, spokenAt);
    runs.push({ steps: [step], at: { word: refText(at), spokenAt, lead }, deadline });
  }
  return runs;
};

/** A run that is already behind (no room left) catches up at full speed instead of drifting later. */
const speedUpFor = (ink: number, room: number, overruns: boolean, maxSpeedUp: number) => {
  if (!overruns) return 1;
  if (room <= 0) return maxSpeedUp;
  return Math.min(ink / room, maxSpeedUp);
};

/**
 * Times a script to a narration: each step with an `at` cue waits for its word, and each run of
 * steps (a cued step plus the un-cued ones after it) speeds up, within `maxSpeedUp`, to finish
 * before the next cue, its `until` word, or the next full-screen presenter segment. Camera moves keep their pace;
 * the ink around them absorbs the speed-up.
 * Without a timeline the cues are ignored, so the same script paces itself for reading.
 */
export const sync = (script: Step[], timeline?: WordTimeline, options: SyncOptions = {}): Synced => {
  const { lead = DEFAULT_LEAD, maxSpeedUp = DEFAULT_MAX_SPEED_UP, zoom = 1 } = options;
  if (!timeline) return { steps: script, report: [], seconds: script.reduce((sum, step) => sum + stepSeconds(step, zoom), 0) };
  const runs = runsOf(script, timeline);
  const steps: Step[] = [];
  const report: CueReport[] = [];
  let clock = 0;
  runs.forEach((run, i) => {
    const firstGap = run.steps[0] ? gapOf(run.steps[0]) : 0;
    if (run.at) {
      const wait = run.at.spokenAt - (run.at.lead ?? lead) - clock - firstGap;
      if (wait > 0) {
        steps.push(pause(wait));
        clock += wait;
      }
    }
    const next = runs[i + 1];
    const nextGap = next?.steps[0] ? gapOf(next.steps[0]) : 0;
    const cueDeadline = run.deadline ?? (next?.at ? next.at.spokenAt - (next.at.lead ?? lead) - nextGap : undefined);
    const deadline = earliest(cueDeadline, nextFullScreen(timeline, clock));
    const natural = run.steps.reduce((sum, step) => sum + stepSeconds(step, zoom), 0);
    const camera = run.steps.reduce((sum, step) => sum + (step.kind === FOCUS ? stepSeconds(step, zoom) : 0), 0);
    const available = deadline === undefined ? natural : deadline - clock;
    const room = available - camera;
    const speedUp = speedUpFor(natural - camera, room, natural > available, maxSpeedUp);
    const fitted = run.steps.map((step) => faster(step, speedUp));
    if (run.at) {
      const startsAt = clock + (fitted[0] ? gapOf(fitted[0]) : 0);
      report.push({
        word: run.at.word,
        spokenAt: run.at.spokenAt,
        startsAt,
        lateBy: Math.max(0, startsAt - run.at.spokenAt + (run.at.lead ?? lead) - lead),
        camera: cameraAt(timeline, startsAt),
        speedUp,
      });
    }
    steps.push(...fitted);
    clock += fitted.reduce((sum, step) => sum + stepSeconds(step, zoom), 0);
  });
  return { steps, report, seconds: clock };
};

export const lateCues = (report: CueReport[]) => report.filter((entry) => entry.lateBy > LATE_TOLERANCE);

/** Runs of more than `maxGap` seconds where no cued step starts: the board sits still while the voice goes on. */
export const quietStretches = (report: CueReport[], seconds: number, maxGap = QUIET_GAP) => {
  const starts = [0, ...report.map((entry) => entry.startsAt), seconds];
  return starts.slice(1).flatMap((end, i) => {
    const from = starts[i] ?? 0;
    return end - from > maxGap ? [{ from, to: end, seconds: end - from }] : [];
  });
};
