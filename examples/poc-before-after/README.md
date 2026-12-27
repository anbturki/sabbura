# poc-before-after

Proof of concept for four board effects on the `sabbura` engine, told as one caching story (composition `PocBeforeAfter`, 1920x1080, 30 fps, 39.8 s).

```bash
bun run typecheck
bunx remotion still src/index.ts PocBeforeAfter out/stills/final.png --frame=-1
bunx remotion render src/index.ts PocBeforeAfter out/poc-before-after.mp4 --concurrency=4
```

Story: question -> App and Database -> slow arrow, slow dot, "800 ms" -> strike it -> dim -> eraser wipes the slow path -> App and Database come back -> cache box, fast dots, "5 ms" -> fill-in-the-blank -> tick and answer under the question.

## Features

| # | Feature | How it looks | File |
|---|---|---|---|
| 1 | Before/after redraw | "before" design is written, "800 ms" struck through in red, the board dims, the slow path is wiped, the shared boxes come back at full ink and the fixed design ("after", green cache, "5 ms") is drawn in the same place | `strike.ts`, `layers.ts` |
| 2 | Question-first hook | "Why is the app slow?" is the first thing written. At the end a green tick lands left of it and the yellow answer is written under it | `question.ts` |
| 3 | Fill-in-the-blank | Sentence with an underline gap sized to the answer, a pause, then the answer in pink on the gap | `blank.ts` |
| 4 | Erase | Layers fade (dim, restore, erase) or get wiped left to right by a soft eraser glow | `layers.ts`, `LayeredBoard.tsx` |

Shared helper: `bounds.ts` (text bounding box from `textWidth`).

## API

```ts
// fx/bounds.ts
type Rect = { x: number; y: number; w: number; h: number };
type TextPlacement = { x: number; baseline: number; size: number; align?: Align; font?: FontName };
textBounds(text: string, at: TextPlacement): Rect
leftEdge(x: number, width: number, align: Align): number

// fx/strike.ts
strikeText(text: string, at: TextPlacement, pen: Pen): Stroke[]
crossOutRect(rect: Rect, pen: Pen, inset = 16): Stroke[]

// fx/question.ts
type Question = TextPlacement & { text: string };
ask(q: Question, pen: Pen): Stroke[]
answer(q: Question, text: string, size: number, pen: Pen, markPen: Pen, drop = 80): { mark: Stroke[]; text: Stroke[] }

// fx/blank.ts
fillBlank({ before, after?, answer }, at: TextPlacement, pen: Pen, answerPen: Pen): { sentence: Stroke[]; answer: Stroke[] }

// fx/layers.ts
EFFECT_KINDS = ["fade", "wipe"] as const
BASE_LAYER = "base"; DIM_LEVEL = 0.22
tag(name: string, strokes: Stroke[]): TaggedStroke[]        // put strokes on a named layer
fade(tags: string[], to: number, seconds = 0.6, gap = 0.15): EffectStep
dim(tags, seconds?, gap?)     // fade to DIM_LEVEL
restore(tags, seconds?, gap?) // fade to 1
erase(tags, seconds?, gap?)   // fade to 0
wipe(tags, seconds = 1, gap = 0.15): EffectStep              // eraser sweep, terminal
type FxStep = Step | EffectStep
fxPlan(steps: FxStep[], fps: number): FxPlan                 // { layers: Layer[]; endFrame }

// fx/LayeredBoard.tsx
<LayeredBoard plan={fxPlan(...)} showNib? />
```

Usage: `draw(tag("slow", arrow(...)), SKETCH)`, then later `dim(["actors", "slow"])`, `wipe(["slow"])`, `restore(["actors"])`. Untagged strokes and every `travel` go on the base layer.

How it works: `fxPlan` times each engine step by calling the engine's own `plan([step])` and shifting it by the running clock, so stroke timing is identical to the engine. Strokes are split into one `Plan` per tag. `LayeredBoard` renders one engine `<Board>` per layer, stacked with `mix-blend-mode: lighten` (the black board of the upper layers becomes a no-op), and drives each layer's `opacity` and a `clip-path: inset()` for the wipe.

## Limitations

- `durationOf` in `layers.ts` repeats the engine's clock formula and its private `PEN_LIFT`. If the engine's timing changes, this drifts. Promoting as engine step kinds removes it.
- One `<Board>` (one SVG) per layer. Fine for 3-5 layers; dozens would cost render time.
- `wipe` is terminal: a later `restore` on a wiped layer does not bring it back. It also sweeps the whole layer's bounding box, so a layer that spans the board wipes over unrelated areas (only that layer's ink is affected, but the eraser glow passes over everything).
- Travels always live on the base layer, so they cannot be dimmed or erased.
- `lighten` blending means overlapping ink of two layers shows the brighter colour, not the later one. Invisible on a dark board with thin strokes; would matter with filled shapes.
- `fillBlank` is single line. The answer sits on the underline, so descenders (`p` in "skip") cross it; reads as handwriting, but a 4-6 px lift could be an option.
- `answer()` assumes the question has room on its left for the tick and room below for the answer line.
