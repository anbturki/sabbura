import React from "react";
import { interpolateColors, random } from "remotion";
import { INK, type Point } from "sabbura";
import { markFrame, type Marks, type Signals } from "./types";

/** Dots flow from sources, wait in a line and are consumed by servers; each stage (from a mark) reshapes the line, the rate and the open servers. */
export type FlowServer = { at: Point; seconds: number };
export type FlowStage = {
  mark: string;
  perSecond: number;
  /** Where the i-th waiting dot sits, counting from the front of the line. */
  line: (index: number) => Point;
  servers: number[];
  /** Waiting dots turn red the longer they wait. */
  stress: boolean;
};
export type FlowConfig = {
  seed: string;
  sources: Point[];
  servers: FlowServer[];
  stages: FlowStage[];
  speed: number;
  radius: number;
};

export const DOT_STATES = ["waiting", "toServer", "serving", "gone"] as const;
type DotState = (typeof DOT_STATES)[number];
const [WAITING, TO_SERVER, SERVING, GONE] = DOT_STATES;

type Dot = { x: number; y: number; red: number; age: number; state: DotState; server: number; served: number };
export type FlowDot = { x: number; y: number; r: number; red: number; alpha: number };
export type FlowSim = { frames: FlowDot[][]; busy: number[][] };

const ARRIVE_SLOWDOWN = 40;
const FADE_IN_FRAMES = 6;
const REDDEN_SECONDS = 2.2;
const CALM_SECONDS = 1.2;
const BUSY_SMOOTHING = 0.1;
const SHRINK = 0.75;

const toward = (dot: Dot, [tx, ty]: Point, maxStep: number) => {
  const dx = tx - dot.x;
  const dy = ty - dot.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01) return 0;
  const step = Math.min(dist, maxStep * Math.min(1, Math.max(0.25, dist / ARRIVE_SLOWDOWN)));
  dot.x += (dx / dist) * step;
  dot.y += (dy / dist) * step;
  return dist - step;
};

export const simulateFlow = (config: FlowConfig, marks: Marks, fps: number, endFrame: number): FlowSim => {
  const stages = config.stages.map((stage) => ({ ...stage, at: markFrame(marks, stage.mark) })).sort((a, b) => a.at - b.at);
  const dots: Dot[] = [];
  const line: Dot[] = [];
  const busy = config.servers.map(() => [] as number[]);
  const level = config.servers.map(() => 0);
  const holder: (Dot | undefined)[] = config.servers.map(() => undefined);
  const frames: FlowDot[][] = [];
  const maxStep = config.speed / fps;
  let stageIndex = -1;
  let nextArrival = Infinity;
  let spawned = 0;

  const interval = (perSecond: number) => (fps / perSecond) * (0.55 + 0.9 * random(`${config.seed}-gap-${spawned}`));

  for (let frame = 0; frame < endFrame; frame++) {
    const upcoming = stages[stageIndex + 1];
    if (upcoming && frame >= upcoming.at) {
      stageIndex++;
      nextArrival = upcoming.perSecond > 0 ? frame : Infinity;
    }
    const stage = stages[stageIndex];

    if (stage && stage.perSecond > 0 && frame >= nextArrival) {
      const pick = Math.floor(random(`${config.seed}-src-${spawned}`) * config.sources.length);
      const [x, y] = config.sources[pick] ?? [0, 0];
      const dot: Dot = { x, y, red: 0, age: 0, state: WAITING, server: -1, served: 0 };
      dots.push(dot);
      line.push(dot);
      nextArrival += interval(stage.perSecond);
      spawned++;
    }

    for (const s of stage?.servers ?? []) {
      const head = line[0];
      if (holder[s] || !head) continue;
      line.shift();
      head.state = TO_SERVER;
      head.server = s;
      holder[s] = head;
    }

    line.forEach((dot, i) => {
      if (stage) toward(dot, stage.line(i), maxStep);
      const reddening = stage?.stress && i > 0;
      dot.red = reddening ? Math.min(1, dot.red + 1 / (REDDEN_SECONDS * fps)) : Math.max(0, dot.red - 1 / (CALM_SECONDS * fps));
    });

    for (const dot of dots) {
      dot.age++;
      const server = config.servers[dot.server];
      if (!server) continue;
      if (dot.state === TO_SERVER && toward(dot, server.at, maxStep) < 1) dot.state = SERVING;
      if (dot.state === SERVING) {
        dot.served += 1 / (server.seconds * fps);
        dot.red = Math.max(0, dot.red - 1 / (CALM_SECONDS * fps));
        if (dot.served >= 1) {
          dot.state = GONE;
          holder[dot.server] = undefined;
        }
      }
    }

    config.servers.forEach((_, s) => {
      level[s] += ((holder[s] ? 1 : 0) - (level[s] ?? 0)) * BUSY_SMOOTHING;
      busy[s]?.push(level[s] ?? 0);
    });

    frames.push(
      dots
        .filter((dot) => dot.state !== GONE)
        .map((dot) => {
          const appear = Math.min(1, dot.age / FADE_IN_FRAMES);
          const fade = dot.state === SERVING ? 1 - dot.served : 1;
          return { x: dot.x, y: dot.y, r: config.radius * appear * (1 - SHRINK * dot.served), red: dot.red, alpha: appear * fade };
        }),
    );
  }
  return { frames, busy };
};

/** `busy:<server index>` signals (0..1), for driving gears and glows from the simulation. */
export const flowSignals = (sim: FlowSim): Signals =>
  Object.fromEntries(sim.busy.map((levels, s) => [`busy:${s}`, (frame: number) => levels[Math.max(0, Math.min(levels.length - 1, frame))] ?? 0]));

export const FlowDots: React.FC<{ sim: FlowSim; frame: number }> = ({ sim, frame }) => (
  <g filter="url(#fx-soft)">
    {(sim.frames[frame] ?? []).map((dot, i) => (
      <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill={interpolateColors(dot.red, [0, 1], [INK.green, INK.red])} opacity={dot.alpha} />
    ))}
  </g>
);
