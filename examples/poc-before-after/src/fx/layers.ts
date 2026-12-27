import { getBoundingBox } from "@remotion/paths";
import { plan, STEP_KINDS, stepSeconds, type Plan, type Step, type Stroke } from "sabbura";

const [DRAW] = STEP_KINDS;

export const EFFECT_KINDS = ["fade", "wipe"] as const;
export type EffectKind = (typeof EFFECT_KINDS)[number];
const [FADE, WIPE] = EFFECT_KINDS;

/** Strokes with no tag, and every travel, live on this layer. */
export const BASE_LAYER = "base";

/** How faint a dimmed layer gets: still readable as "the old version", clearly not the subject. */
export const DIM_LEVEL = 0.22;

export type TaggedStroke = Stroke & { tag: string };

export type EffectStep = { kind: EffectKind; tags: string[]; to: number; seconds: number; gap: number };
export type FxStep = Step | EffectStep;

export type Effect = { kind: EffectKind; to: number; start: number; end: number };
export type Bounds = { x1: number; y1: number; x2: number; y2: number };
export type Layer = { tag: string; plan: Plan; effects: Effect[]; bounds: Bounds };
export type FxPlan = { layers: Layer[]; endFrame: number };

/** Puts strokes on a named layer, so later steps can dim, restore or erase them together. */
export const tag = (name: string, strokes: Stroke[]): TaggedStroke[] => strokes.map((stroke) => ({ ...stroke, tag: name }));

export const fade = (tags: string[], to: number, seconds = 0.6, gap = 0.15): EffectStep => ({ kind: FADE, tags, to, seconds, gap });
export const dim = (tags: string[], seconds = 0.6, gap = 0.15) => fade(tags, DIM_LEVEL, seconds, gap);
export const restore = (tags: string[], seconds = 0.6, gap = 0.15) => fade(tags, 1, seconds, gap);
export const erase = (tags: string[], seconds = 0.6, gap = 0.15) => fade(tags, 0, seconds, gap);
/** An eraser sweeps left to right across the layers' strokes. Terminal: a wiped layer stays gone. */
export const wipe = (tags: string[], seconds = 1, gap = 0.15): EffectStep => ({ kind: WIPE, tags, to: 0, seconds, gap });

const isEffect = (step: FxStep): step is EffectStep => step.kind === FADE || step.kind === WIPE;
const tagOf = (stroke: Stroke): string => ("tag" in stroke && typeof stroke.tag === "string" ? stroke.tag : BASE_LAYER);

/** Seconds a base step takes, matching the engine's own clock in `plan()`. */
const durationOf = stepSeconds;

const EMPTY_BOUNDS: Bounds = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };

const grow = (b: Bounds, d: string): Bounds => {
  const box = getBoundingBox(d);
  return { x1: Math.min(b.x1, box.x1), y1: Math.min(b.y1, box.y1), x2: Math.max(b.x2, box.x2), y2: Math.max(b.y2, box.y2) };
};

type Building = { tag: string; plan: Plan; effects: Effect[] };

/**
 * Times engine steps with the engine's own `plan()`, one step at a time, and splits the
 * strokes into layers by tag so effect steps can change a layer's opacity over time.
 */
export const fxPlan = (steps: FxStep[], fps: number): FxPlan => {
  const layers = new Map<string, Building>();
  const layer = (name: string): Building => {
    const found = layers.get(name);
    if (found) return found;
    const created: Building = { tag: name, plan: { strokes: [], travels: [], endFrame: 0 }, effects: [] };
    layers.set(name, created);
    return created;
  };
  layer(BASE_LAYER);
  let clock = 0;
  for (const step of steps) {
    if (isEffect(step)) {
      const start = (clock + step.gap) * fps;
      const end = start + step.seconds * fps;
      for (const name of step.tags) layer(name).effects.push({ kind: step.kind, to: step.to, start, end });
      clock += step.gap + step.seconds;
      continue;
    }
    const offset = clock * fps;
    const timed = plan([step], fps);
    timed.strokes.forEach((stroke, i) => {
      const source = step.kind === DRAW ? step.strokes[i] : undefined;
      const target = layer(source ? tagOf(source) : BASE_LAYER);
      target.plan.strokes.push({ ...stroke, start: stroke.start + offset, end: stroke.end + offset });
    });
    for (const t of timed.travels) layer(BASE_LAYER).plan.travels.push({ ...t, start: t.start + offset, end: t.end + offset });
    clock += durationOf(step);
  }
  const endFrame = Math.ceil(clock * fps);
  return {
    endFrame,
    layers: [...layers.values()].map((l) => ({
      ...l,
      plan: { ...l.plan, endFrame },
      bounds: l.plan.strokes.reduce((b, s) => grow(b, s.d), EMPTY_BOUNDS),
    })),
  };
};
