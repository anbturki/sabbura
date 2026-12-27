import { getLength } from "@remotion/paths";
import { CENTER, textWidth, write, type FontName, type Ink, type Pen, type Stroke } from "sabbura";
import { FX_STEP_KINDS, REVEALS, type FxPlan, type TimedStroke, type TimedTravel, type TransientStroke } from "./types";

const [COUNT] = FX_STEP_KINDS;
const [DRAW, FADE] = REVEALS;

/**
 * digits: only the characters that changed are rewritten, in fixed slots (the hand corrects the number).
 * redraw: the whole number is rewritten on every tick.
 * fade: each new value cross-fades in whole, with no pen.
 */
export const COUNTER_MODES = ["digits", "redraw", "fade"] as const;
export type CounterMode = (typeof COUNTER_MODES)[number];
export const [DIGITS, REDRAW, CROSSFADE] = COUNTER_MODES;

const DIGIT_CHARS = "0123456789";
const TICK_LIFT = 0.02;
const FADE_IN = 0.15;

export type Pulse = { path: string; color: Ink; seconds: number };

export type CountOptions = Pen & {
  /** Right edge of the number: values are right-aligned so the units digit never moves. */
  x: number;
  baseline: number;
  size: number;
  font?: FontName;
  mode?: CounterMode;
  /** Minimum seconds each value stays before the next. */
  hold?: number;
  /** Pen speed for the first value, and for every later tick. */
  speed?: number;
  tickSpeed?: number;
  /** Strokes written once, right after the first value (a unit like "req/s"). */
  suffix?: Stroke[];
  /** A dot sent along a path on every tick after the first. */
  pulse?: Pulse;
  gap?: number;
};

export type CountStep = CountOptions & { kind: typeof COUNT; values: string[] };

export const count = (values: string[], options: CountOptions): CountStep => ({ kind: COUNT, values, ...options });

/** Groups thousands with commas without depending on the render machine's locale. */
export const thousands = (value: number): string => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Slot widths from the right: every digit gets the mean digit width, so columns line up across values. */
const slotCentres = (value: string, x: number, size: number, font: FontName | undefined) => {
  const widths = DIGIT_CHARS.split("").map((char) => textWidth(char, size, font));
  const digit = widths.reduce((sum, w) => sum + w, 0) / widths.length + size * 0.06;
  const centres: number[] = [];
  let right = x;
  for (const char of [...value].reverse()) {
    const width = DIGIT_CHARS.includes(char) ? digit : Math.max(textWidth(char, size, font), size * 0.15) + size * 0.06;
    centres.push(right - width / 2);
    right -= width;
  }
  return centres;
};

type Slot = { char: string; strokes: TransientStroke[] };

export const planCount = (step: CountStep, startFrame: number, fps: number): FxPlan => {
  const { values, x, baseline, size, font, color, width, mode = DIGITS, hold = 0.35, speed = 800, tickSpeed = 2600, suffix = [], pulse, gap = 0.15 } = step;
  const strokes: TimedStroke[] = [];
  const travels: TimedTravel[] = [];
  const transient: TransientStroke[] = [];
  const live = new Map<number, Slot>();
  let clock = startFrame / fps + gap;

  values.forEach((value, tick) => {
    const tickStart = clock;
    const chars = [...value].reverse();
    const centres = slotCentres(value, x, size, font);
    const stale = [...live.keys()].filter((k) => mode !== DIGITS || chars[k] !== live.get(k)?.char);
    for (const k of stale) {
      for (const stroke of live.get(k)?.strokes ?? []) stroke.out = tickStart * fps;
      live.delete(k);
    }
    const rewrite = chars.map((_, k) => k).filter((k) => !live.has(k)).reverse();
    const pen = tick === 0 ? speed : tickSpeed;
    let cursor = tickStart;
    for (const k of rewrite) {
      const char = chars[k] ?? "";
      const glyph = write(char, { x: centres[k] ?? x, baseline, size, align: CENTER, font, color, width });
      const timed = glyph.map((stroke): TransientStroke => {
        if (mode === CROSSFADE) return { ...stroke, reveal: FADE, start: tickStart * fps, end: (tickStart + FADE_IN) * fps };
        const seconds = stroke.length / pen;
        const placed = { ...stroke, reveal: DRAW, start: cursor * fps, end: (cursor + seconds) * fps };
        cursor += seconds + TICK_LIFT;
        return placed;
      });
      transient.push(...timed);
      live.set(k, { char, strokes: timed });
    }
    if (tick === 0) {
      for (const stroke of suffix) {
        const seconds = stroke.length / speed;
        strokes.push({ ...stroke, start: cursor * fps, end: (cursor + seconds) * fps });
        cursor += seconds + TICK_LIFT;
      }
    }
    if (pulse && tick > 0) {
      const { path, color: dot, seconds } = pulse;
      travels.push({ path, color: dot, length: getLength(path), start: tickStart * fps, end: (tickStart + seconds) * fps });
    }
    clock = Math.max(cursor, tickStart + hold);
  });

  return { strokes, travels, transient, endFrame: Math.ceil(clock * fps) };
};
