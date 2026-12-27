# Hand, Eraser, Split

Monolith vs Microservices, 39.5 s, 1920x1080. It proves three engine features: a drawn hand that holds the pen, an eraser wipe, and a split screen with two pens drawing at once.

```bash
bun run typecheck
bunx remotion still src/index.ts PocHandEraserSplit out/stills/final.png --frame=-1
bunx remotion render src/index.ts PocHandEraserSplit out/poc-hand-eraser-split.mp4 --concurrency=4
```

`src/board.ts` is the video script. Each feature has its own file under `src/fx/`. Everything else comes from `sabbura`.

## Features

| Feature | What you see | File |
|---|---|---|
| Hand | A flat, stylised right hand in a navy sleeve holds a marker whose tip and band take the colour of the current ink. The tip sits exactly on the ink tip while a stroke draws. Between strokes the hand lifts (moves up and right by a few px and scales up 6%) and eases to the next stroke's start, so it never jumps. If the pen is idle for more than 1.2 s it slides off the board along the forearm and comes back before the next stroke. The angle comes from an elbow below and to the right of the tip, clamped to 36-64 degrees, so the hand stands more upright on the left of the board and leans more at the bottom. | `src/fx/hand.tsx` |
| Eraser | A blue felt board eraser zigzags across an area and tilts a little as it moves. Ink under its path disappears as it passes (an SVG mask stroke follows the eraser). Wiped ink stays as a faint, blurred ghost (10% opacity, 9 px blur). Ink drawn after the sweep starts is never erased, so the verdict can be written where the notes were. | `src/fx/erase.tsx` |
| Split | A divider runs down x=960. "Monolith" and "Microservices" draw at the same time, each with its own hand and timeline. Then one eraser clears the notes on both sides and the bottom of the divider, and the verdict (a pink arrow crossing the divider plus two lines) is written across the full width. | `src/fx/split.ts`, `src/fx/plan.ts` |

## API

```ts
// kinds.ts
export const FX_STEP_KINDS = ["erase", "parallel"] as const;

// erase.tsx
erase(path: string, seconds = 2, size: EraserSize = ERASER, gap = 0.2): EraseStep
wipePath(area: Area, size = ERASER, overlap = 0.8): string   // zigzag rows covering area
ERASER: EraserSize                                            // { w: 170, h: 70 }

// split.ts
type LaneStep = Step | EraseStep
parallel(...lanes: LaneStep[][]): ParallelStep
split(left: LaneStep[], right: LaneStep[]): ParallelStep
divider(top: number, bottom: number, pen: Pen, x = SPLIT_X): Stroke[]

// plan.ts
type FxStep = LaneStep | ParallelStep
type LaneStroke = TimedStroke & { lane: number }
type FxPlan = Omit<Plan, "strokes"> & { strokes: LaneStroke[]; erases: TimedErase[]; lanes: number }
planFx(steps: FxStep[], fps: number): FxPlan

// hand.tsx
handPose(strokes: LaneStroke[], frame: number, fps: number): HandPose | null
<Hand pose={HandPose} />  <Hands plan={FxPlan} frame fps />

// board.tsx
const PEN_STYLES = ["hand", "nib", "none"] as const
<FxBoard plan={FxPlan} pen?: PenStyle />   // default "hand"; "nib" is the engine's glowing dot
```

### How parallel lanes merge into one Plan

- `planFx` walks the top-level steps. Runs of engine steps (`draw`, `travel`, `pause`) go through the engine's own `plan()`, and the result is shifted to where the run starts, so timing stays identical to the engine.
- An `erase` ends the current run and takes `gap + seconds` on its lane's clock.
- A `parallel` step starts every lane at the same frame. Each lane is planned on its own (runs plus erases) and gets its index as the lane id. The script resumes when the longest lane ends.
- Lane 0 is also the main pen. Steps before and after a split belong to lane 0, so the left hand goes straight from the title into the left board and from there into the verdict without a jump.
- Strokes from every lane are merged into one list sorted by start time. The hand layer splits them back by `lane`. Lanes cannot nest: the `LaneStep` type excludes `ParallelStep`.
- `FxPlan` is structurally a `Plan`, so the stock `<Board>` can still render it (without erases or hands).

### How masking works

Each sweep `k` creates a mask (white board, black swath that grows with the eraser) and an inverse mask for the smudge. Strokes are grouped into epochs by how many sweeps had started when the stroke started. Sweep k wraps epochs 0..k, built inside out, so later ink is never wiped by an earlier sweep.

## Limitations

- The hand is one fixed artwork: right-handed, one sleeve, one skin tone, no left-hand mirror. In a split, the left lane's forearm crosses the lower part of the left board (it stays left of the divider at the clamped angles, but would not if a left-lane stroke sat right next to the divider at the bottom).
- Inside a word the pen lift is 0.05 s (1.5 frames), so the hand moves between letters almost instantly. That matches real writing, but there is no extra "between words" pause.
- No hand holds the eraser. The eraser floats on its own while the pen hand is off the board.
- The swath is a round-capped stroke as tall as the eraser. Corners of the wiped area are rounded, and a long sweep is quick (about 3,000 px/s for the band in this video).
- The smudge redraws the wiped strokes. A board with hundreds of wiped strokes doubles their render cost while sweeps are on screen. Each sweep adds two full-frame masks.
- Lanes start together and the script waits for the longest one. There is no "sync point in the middle" and lanes cannot nest.
- The hand stays above everything, including packets and the eraser.
