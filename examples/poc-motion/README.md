# Queues absorb spikes (poc-motion)

Proof of concept for motion on the handwritten board: a message queue soaking up a traffic spike. Dots flow and pile up, a queue gets drawn, workers get added, and the drawn elements keep moving after the pen leaves them.

```bash
bun run typecheck
bunx remotion still src/index.ts PocMotion out/stills/final.png --frame=-1
bunx remotion render src/index.ts PocMotion out/poc-motion.mp4 --concurrency=4
./scripts/pen-sound.sh [seconds=60]          # regenerates public/pen-scratch.wav
```

Output: `out/poc-motion.mp4`, 1920x1080, 30 fps, 47.0 s, h264 + aac 48 kHz.

Everything new is in `src/fx/`. It imports the engine (`sabbura`) and keeps its types (`Stroke`, `Step`, `Plan`, `INK`). `src/board.ts` is the video.

## Features

| # | Feature | File | How it looks |
|---|---|---|---|
| 1 | Flow simulation | `fx/flow.tsx` | Green dots leave the three producers. With one worker they pile up in a clump at its input and turn red the longer they wait. Once the queue is drawn, the same dots slide into its slots, front of the line at the right, and calm back to green. When two more workers arrive, the queue drains. Each served dot shrinks into the worker's gear. |
| 2 | Living strokes | `fx/living.tsx` | Dashed arrows draw themselves with the pen, then the dashes keep flowing toward the head (34 px/s). The worker box glows and swells a little while that worker is busy. The blue gear turns only while its worker is busy, with speed eased in and out. The green status dot flashes once every 1.4 s. |
| 3 | Sticky note | `fx/note.tsx` | A yellow note pops in on a spring (scale overshoots about 10%, tilt swings from +8 and settles at -4 degrees), with a darker adhesive band and a folded corner. Then its two lines are written on it in dark marker, tilted with the paper. |
| 4 | Highlight, emphasis, dim | `fx/highlight.tsx` | Everything outside the queue area dims to about 28% (soft edge, 0.45 s fade in and out). A wide translucent yellow band swipes across the word "queue". A loop around the queue and an underline under the takeaway fade out 1.2 s and 1 s after they are drawn. The first arrow and the "traffic spike" and "overloaded!" labels fade when the fix starts. |
| 5 | Pen sound | `fx/sound.tsx`, `scripts/pen-sound.sh` | A procedural scratch: seeded pink noise band-passed to 900-5200 Hz, two tremolos for grain, a quiet brown-noise body, loudness-normalised. It plays only while a stroke is drawing, and gets louder with nib speed. It is silent during pauses and pen lifts (measured: `-inf` RMS in pauses, about -32 dB RMS while writing). |

Supporting files: `fx/types.ts` (types and kind constants), `fx/plan.ts` (`fxPlan`, the extended scheduler), `fx/ink.tsx` (the pen reveal, the speed derivative, the shared filters), `fx/FxBoard.tsx` (the layer stack and the one nib).

## API

```ts
// types.ts
STROKE_FX_KINDS = ["march", "breathe", "spin", "blink", "marker"] as const
type Drive = { signal: string } | { from: string; until?: string }   // a named 0..1 signal, or a window between two marks
type Fade = { after: number } | { at: string }                         // seconds after drawn, or at a mark
type FxStroke = Stroke & { fx?: StrokeFx; fade?: Fade }                // every Stroke is already an FxStroke
type Signals = Record<string, (frame: number) => number>

// plan.ts
FX_STEP_KINDS = ["mark", "note", "dim"] as const
type FxStep = Step | MarkStep | NoteStep | DimStep
mark(name): FxStep                          // zero-length step that records the current frame
dimOn(focus: Rect, gap = 0.2): FxStep       // dims everything outside focus until dimOff()
dimOff(gap = 0.2): FxStep
fxPlan(steps: FxStep[], fps): FxPlan        // { base: Plan, fx, notes, dims, marks, pen, endFrame }

// living.tsx
march(strokes, { dash?, gap?, speed? }): FxStroke[]
marchingArrow(points, pen, headSize = 22, options?): FxStroke[]      // dashed flowing body, solid head
breathe(strokes, drive: Drive, period = 1.6): FxStroke[]
gear(cx, cy, r, pen, drive?: Drive, teeth = 8, turnsPerSecond = 0.35): FxStroke[]
statusDot(cx, cy, pen, period = 1.4): FxStroke[]

// note.tsx
note({ cx, cy, w, h, rotate, lines, size }, speed, gap?): FxStep
PAPER = { yellow, fold, band, ink }        // paper colours, kept apart from the board's INK

// highlight.tsx
highlighter(span: TextSpan, color = INK.yellow, opacity = 0.5): FxStroke[]   // span = the same options passed to write()
spanOf(span): { x1, x2 }
fadeOut(strokes: FxStroke[], fade: Fade): FxStroke[]

// flow.tsx
simulateFlow(config: FlowConfig, marks, fps, endFrame): FlowSim       // runs once at module load, frame by frame, seeded
flowSignals(sim): Signals                   // "busy:0", "busy:1", ... for gears and glows
<FlowDots sim frame />
// FlowConfig = { seed, sources: Point[], servers: { at, seconds }[], stages: FlowStage[], speed, radius }
// FlowStage  = { mark, perSecond, line: (i) => Point, servers: number[], stress }

// sound.tsx
penEnvelope(pen: TimedStroke[], fps, endFrame): number[]
<PenSound envelope file="pen-scratch.wav" gain? />   // remotion Html5Audio with a per-frame volume

// FxBoard.tsx
<FxBoard plan={fxPlan(...)} signals? overlay?={(frame) => ReactNode} />
```

Usage in `board.ts` and `Root.tsx`: `draw(breathe(box(...), { signal: "busy:0" }), SKETCH)`, `draw(fadeOut(loop(...), { after: 1.2 }), SKETCH)`, `note({...}, WRITE)`, `mark("queue")`. Then `PLAN = fxPlan(BOARD_SCRIPT, FPS)`, `SIM = simulateFlow(FLOW, PLAN.marks, ...)`, and `<FxBoard plan={PLAN} signals={flowSignals(SIM)} overlay={...} />`.

## Limitations

- `fxPlan` duplicates the engine's `plan()` loop and `PEN_LIFT`, because `plan()` cannot be extended from outside. Promotion (step 2) removes the duplicate.
- Living strokes render above all plain strokes, because they sit in a second SVG layer. It does not show here, but a plain stroke drawn later over a living one would end up under it. `mix-blend-mode: screen` on the highlighter had no visible effect, probably because of the same layer split, so the highlighter is plain translucent yellow. It reads as olive over black, and the text under it stays readable.
- `Spinning` adds up the drive frame by frame from the moment the stroke is drawn, which costs O(frames) per gear per frame. That is fine at this length (about 1400 frames, 3 gears) but should be cached for long videos.
- The flow sim runs at module load in every render tab. It is deterministic (seeded `random()`, fixed step), but it costs about 1400 x dots work each time a tab boots.
- In the flow, dots fly in straight lines to their target, so they do not follow curved arrows. A line longer than the drawn slots spills left past the queue. The rates in `board.ts` are tuned to keep it within 12.
- The dim focus is one rectangle. Its feathered edge shows faint banding when you look closely.
- The pen sound is one noise bed whose volume follows speed. Strokes do not change its pitch or timbre, and there is no attack at the start of a stroke. The volume comes from a `volume` callback that is sampled per frame, so the envelope moves in 33 ms steps.
- Length is 47 s, slightly over the 30-45 s target. Small labels are written at 1.5x `PEN_SPEED.write` to get there.
